import { supabase } from './supabaseClient.js';
import { db } from './db.js';
import { normalizeDateStr, getMonthBoundsDateStr } from '../utils/helperPayrollMath.js';
import {
  validatePayload,
  dailyWagePayloadSchema,
  advancePayloadSchema,
  voucherSettlementPayloadSchema
} from '../schemas/index.js';

export {
  isWageExpenseCategory,
  normalizeDateStr,
  getMonthBoundsDateStr,
  mergeProjectWageItems,
  mergeWorkAssignmentWageItems,
  detectSameDayWageOverlap,
  computeHelperStatement,
  sumDailyWagesInRange,
  generateNextVoucherNo,
  buildHelperLineSummaryText
} from '../utils/helperPayrollMath.js';

export const WORK_WAGE_COLUMNS =
  'id,task_code,project_id,title,assignee_staff_id,assigned_date,quantity,unit_label,unit_rate,total_amount,effective_amount,status,payout_status,settlement_id,paid_at,payout_slip_url,reviewed_at,updated_at,is_voided,projects(id,name)';

const PERSONAL_PAYROLL_CACHE_TTL_MS = 60_000;
const recentPersonalPayrollCache = new Map();
const recentProjectWagesCache = new Map();
const recentWorkWagesCache = new Map();

if (typeof window !== 'undefined') {
  window.addEventListener('f2u_helper_payroll_updated', () => {
    recentPersonalPayrollCache.clear();
    recentProjectWagesCache.clear();
    recentWorkWagesCache.clear();
  });
  window.addEventListener('f2u_work_hub_updated', () => {
    recentPersonalPayrollCache.clear();
    recentWorkWagesCache.clear();
  });
}

async function invalidatePayrollSyncCache(staffId = '', entryDates = []) {
  recentPersonalPayrollCache.clear();
  recentProjectWagesCache.clear();
  recentWorkWagesCache.clear();
  if (!db?.sync_meta) return;
  try {
    const sid = String(staffId || '').trim();
    if (sid && Array.isArray(entryDates) && entryDates.length > 0) {
      const months = Array.from(
        new Set(
          entryDates
            .map((d) => normalizeDateStr(d).slice(0, 7))
            .filter((ym) => /^\d{4}-\d{2}$/.test(ym))
        )
      );
      if (months.length > 0) {
        await Promise.all(
          months.map((ym) => db.sync_meta.delete(`payroll_delta_${sid}_${ym}`).catch(() => {}))
        );
        return;
      }
    }
    const prefix = sid ? `payroll_delta_${sid}_` : 'payroll_delta_';
    await db.sync_meta.where('key').startsWith(prefix).delete().catch(() => {});
  } catch {
    // Ignore IDB sync_meta cleanup errors
  }
}

function makeUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function isMissingPayrollSchemaError(err) {
  if (!err) return false;
  const msg = `${err.message || ''} ${err.details || ''} ${err.hint || ''}`.toLowerCase();
  return (
    err.code === '42P01' ||
    err.code === '42703' ||
    err.code === 'PGRST205' ||
    err.code === 'PGRST204' ||
    msg.includes('employee_payroll') ||
    msg.includes('helper_ledger') ||
    msg.includes('helper_staff_id') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function isMissingWorkAssignmentsSchemaError(err) {
  if (!err) return false;
  const msg = `${err.message || ''} ${err.details || ''} ${err.hint || ''}`.toLowerCase();
  return (
    err.code === '42P01' ||
    err.code === '42703' ||
    err.code === 'PGRST205' ||
    err.code === 'PGRST204' ||
    err.code === 'PGRST202' ||
    err.code === '42883' ||
    msg.includes('work_assignments') ||
    msg.includes('work_assignment_logs') ||
    msg.includes('get_my_work_assignment_wages') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache') ||
    msg.includes('could not find')
  );
}

export async function loadHelperPayrollBundleLocalFirst(onUpdate) {
  let cachedLedger = [];
  let cachedProjectWages = [];
  let cachedWorkWages = [];
  try {
    if (db?.employee_payroll) {
      cachedLedger = await db.employee_payroll.toArray();
    }
    if (db?.project_expenses) {
      const allLocalEx = await db.project_expenses.toArray();
      cachedProjectWages = allLocalEx.filter(
        (ex) => !ex.is_voided && String(ex.helper_staff_id || ex.helperStaffId || '').trim()
      );
    }
    if (db?.work_assignments) {
      const allLocalWorks = await db.work_assignments.toArray();
      cachedWorkWages = allLocalWorks.filter(
        (w) =>
          !w.is_voided &&
          (w.status === 'waiting_payout' || w.status === 'paid') &&
          String(w.assignee_staff_id || w.staffId || '').trim()
      );
    }
  } catch {
    // Ignore IDB read errors
  }

  if (
    typeof onUpdate === 'function' &&
    (cachedLedger.length > 0 || cachedProjectWages.length > 0 || cachedWorkWages.length > 0)
  ) {
    onUpdate({
      ledgerEntries: cachedLedger,
      remoteProjectWages: cachedProjectWages,
      remoteWorkWages: cachedWorkWages
    });
  }

  try {
    let ledgerRes = await supabase
      .from('employee_payroll')
      .select('id,staff_id,staff_name_snapshot,entry_type,entry_date,amount,note,payout_status,settlement_id,voucher_no,slip_url,created_at,updated_at')
      .order('entry_date', { ascending: false })
      .limit(2000);

    // Graceful fallback if voucher_no/slip_url columns aren't migrated yet
    if (ledgerRes.error && (ledgerRes.error.code === '42703' || ledgerRes.error.code === 'PGRST204')) {
      ledgerRes = await supabase
        .from('employee_payroll')
        .select('id,staff_id,staff_name_snapshot,entry_type,entry_date,amount,note,payout_status,settlement_id,created_at,updated_at')
        .order('entry_date', { ascending: false })
        .limit(2000);
    }

    const projWageRes = await supabase
      .from('project_expenses')
      .select('id,project_id,category,detail,quantity,unit_price,price,item_date,is_voided,helper_staff_id,payout_status,settlement_id,projects(id,name,customer_name,project_datetime,raw_delivery_start,payment_date)')
      .not('helper_staff_id', 'is', null)
      .eq('is_voided', false)
      .limit(3000);

    let workWageRes = { data: null, error: null };
    try {
      workWageRes = await supabase
        .from('work_assignments')
        .select(WORK_WAGE_COLUMNS)
        .in('status', ['waiting_payout', 'paid'])
        .eq('is_voided', false)
        .order('assigned_date', { ascending: false })
        .limit(3000);
    } catch (workErr) {
      workWageRes = { data: null, error: workErr };
    }

    const nextLedger = !ledgerRes.error && Array.isArray(ledgerRes.data)
      ? ledgerRes.data
      : cachedLedger;

    const nextProjectWages = !projWageRes.error && Array.isArray(projWageRes.data)
      ? projWageRes.data
      : cachedProjectWages;

    const nextWorkWages = !workWageRes.error && Array.isArray(workWageRes.data)
      ? workWageRes.data
      : cachedWorkWages;

    if (!ledgerRes.error && Array.isArray(ledgerRes.data) && db?.employee_payroll) {
      await db.transaction('rw', db.employee_payroll, async () => {
        await db.employee_payroll.clear();
        if (ledgerRes.data.length > 0) {
          await db.employee_payroll.bulkPut(ledgerRes.data);
        }
      }).catch(() => {});
    }

    const payload = {
      ledgerEntries: nextLedger,
      remoteProjectWages: nextProjectWages,
      remoteWorkWages: nextWorkWages
    };
    if (typeof onUpdate === 'function') onUpdate(payload);
    return payload;
  } catch (err) {
    if (!isMissingPayrollSchemaError(err)) {
      console.warn('Helper payroll sync warning:', err);
    }
    return {
      ledgerEntries: cachedLedger,
      remoteProjectWages: cachedProjectWages,
      remoteWorkWages: cachedWorkWages
    };
  }
}

/**
 * Self-service loader for the logged-in employee's Home dashboard.
 * Active-Month-Scoped Delta Sync (`updated_at > lastSyncAt` via `db.sync_meta`),
 * strictly fetching ONLY records belonging to `staffId` within the active month.
 */
export async function loadMyOwnPayrollBundleLocalFirst(
  staffId,
  onUpdate,
  { yearMonth = '', force = false } = {}
) {
  const sid = String(staffId || '').trim();
  if (!sid) {
    const empty = { ledgerEntries: [], remoteProjectWages: [], remoteWorkWages: [] };
    if (typeof onUpdate === 'function') onUpdate(empty);
    return empty;
  }

  let cachedLedger = [];
  let cachedProjectWages = [];
  let cachedWorkWages = [];
  try {
    if (db?.employee_payroll) {
      cachedLedger = await db.employee_payroll.where('staff_id').equals(sid).toArray();
    }
    if (db?.project_expenses) {
      const localEx = await db.project_expenses.toArray();
      cachedProjectWages = localEx.filter(
        (ex) => !ex.is_voided && String(ex.helper_staff_id || ex.helperStaffId || '').trim() === sid
      );
    }
    if (db?.work_assignments) {
      const localWorks = await db.work_assignments.toArray();
      cachedWorkWages = localWorks.filter(
        (w) =>
          !w.is_voided &&
          (w.status === 'waiting_payout' || w.status === 'paid') &&
          String(w.assignee_staff_id || w.staffId || '').trim() === sid
      );
    }
  } catch {
    // Ignore IDB read errors
  }

  const localPayload = {
    ledgerEntries: cachedLedger,
    remoteProjectWages: cachedProjectWages,
    remoteWorkWages: cachedWorkWages
  };
  const emittedLocal =
    cachedLedger.length > 0 || cachedProjectWages.length > 0 || cachedWorkWages.length > 0;
  if (typeof onUpdate === 'function' && emittedLocal) {
    onUpdate(localPayload);
  }

  const normalizedYm = /^\d{4}-\d{2}$/.test(String(yearMonth || '').trim())
    ? String(yearMonth).trim()
    : '';

  // Strict No-Month Guard: without a valid YYYY-MM (and not forced), serve local IndexedDB only
  if (!normalizedYm && !force) {
    if (typeof onUpdate === 'function' && !emittedLocal) {
      onUpdate(localPayload);
    }
    return localPayload;
  }

  const activeYm = normalizedYm || new Date().toISOString().slice(0, 7);
  const { startDate, endDate } = getMonthBoundsDateStr(activeYm);
  const scopeKey = `${sid}:${activeYm}`;
  const metaKey = `payroll_delta_${sid}_${activeYm}`;

  if (force) {
    recentPersonalPayrollCache.delete(scopeKey);
    recentProjectWagesCache.delete(sid);
    recentWorkWagesCache.delete(scopeKey);
  }

  const memCached = !force ? recentPersonalPayrollCache.get(scopeKey) : null;
  if (memCached && Date.now() - memCached.fetchedAt < PERSONAL_PAYROLL_CACHE_TTL_MS) {
    if (typeof onUpdate === 'function') onUpdate(memCached.payload);
    return memCached.payload;
  }

  try {
    const lastSyncRow = await db?.sync_meta?.get?.(metaKey).catch(() => null);
    const lastSyncAt = !force && lastSyncRow?.value ? String(lastSyncRow.value) : null;

    let ledgerQuery = supabase
      .from('employee_payroll')
      .select('id,staff_id,staff_name_snapshot,entry_type,entry_date,amount,note,payout_status,settlement_id,voucher_no,slip_url,created_at,updated_at')
      .eq('staff_id', sid)
      .gte('entry_date', startDate)
      .lte('entry_date', endDate)
      .order('entry_date', { ascending: false })
      .limit(1000);
    if (lastSyncAt) {
      ledgerQuery = ledgerQuery.gt('updated_at', lastSyncAt);
    }
    let ledgerRes = await ledgerQuery;

    if (ledgerRes.error && (ledgerRes.error.code === '42703' || ledgerRes.error.code === 'PGRST204')) {
      let fallbackQuery = supabase
        .from('employee_payroll')
        .select('id,staff_id,staff_name_snapshot,entry_type,entry_date,amount,note,payout_status,settlement_id,created_at,updated_at')
        .eq('staff_id', sid)
        .gte('entry_date', startDate)
        .lte('entry_date', endDate)
        .order('entry_date', { ascending: false })
        .limit(1000);
      if (lastSyncAt) {
        fallbackQuery = fallbackQuery.gt('updated_at', lastSyncAt);
      }
      ledgerRes = await fallbackQuery;
    }

    const ledgerFetched = !ledgerRes.error && Array.isArray(ledgerRes.data);
    if (ledgerFetched) {
      const fetchedRows = ledgerRes.data;
      if (db?.employee_payroll) {
        if (force || !lastSyncAt) {
          // Full month reconcile: remove stale rows for this staff in [startDate, endDate] and put fresh rows
          await db.transaction('rw', db.employee_payroll, async () => {
            await db.employee_payroll
              .where('staff_id')
              .equals(sid)
              .filter((row) => {
                const d = normalizeDateStr(row?.entry_date);
                return Boolean(d && d >= startDate && d <= endDate);
              })
              .delete();
            if (fetchedRows.length > 0) {
              await db.employee_payroll.bulkPut(fetchedRows);
            }
          }).catch(() => {});
        } else if (fetchedRows.length > 0) {
          // Delta sync: upsert only changed rows, keeping all other cached rows intact
          await db.employee_payroll.bulkPut(fetchedRows).catch(() => {});
        }
      }

      let maxUpdatedAt = lastSyncAt || '';
      for (const r of fetchedRows) {
        const ts = String(r?.updated_at || r?.created_at || '');
        if (ts && ts > maxUpdatedAt) maxUpdatedAt = ts;
      }
      const nextSyncCursor = maxUpdatedAt || new Date().toISOString();
      if (db?.sync_meta) {
        await db.sync_meta.put({ key: metaKey, value: nextSyncCursor }).catch(() => {});
      }
    }

    let remoteProjectWages = cachedProjectWages;
    let projectWagesFetched = false;
    const projCached = !force ? recentProjectWagesCache.get(sid) : null;
    if (projCached && Date.now() - projCached.fetchedAt < PERSONAL_PAYROLL_CACHE_TTL_MS) {
      remoteProjectWages = projCached.data;
    } else {
      const rpcRes = await supabase.rpc('get_my_project_wages');
      if (!rpcRes.error && Array.isArray(rpcRes.data)) {
        projectWagesFetched = true;
        remoteProjectWages = rpcRes.data.map((r) => ({
          id: r.id,
          project_id: r.project_id,
          category: r.category || 'ค่าจ้าง',
          detail: r.detail || '',
          quantity: Number(r.quantity) || 1,
          unit_price: Number(r.unit_price) || 0,
          price: Number(r.price) || 0,
          item_date: r.item_date || (r.project_date ? String(r.project_date).slice(0, 10) : ''),
          is_voided: false,
          helper_staff_id: r.helper_staff_id || sid,
          payout_status: r.payout_status || 'unpaid',
          settlement_id: r.settlement_id || null,
          projects: {
            id: r.project_id,
            name: r.project_name || '',
            raw_delivery_start: r.project_date || ''
          }
        }));
      } else {
        // Fallback to direct select for Admin/Finance accounts before RPC is installed
        const directRes = await supabase
          .from('project_expenses')
          .select('id,project_id,category,detail,quantity,unit_price,price,item_date,is_voided,helper_staff_id,payout_status,settlement_id,projects(id,name,customer_name,project_datetime,raw_delivery_start,payment_date)')
          .eq('helper_staff_id', sid)
          .eq('is_voided', false)
          .limit(1000);
        if (!directRes.error && Array.isArray(directRes.data)) {
          projectWagesFetched = true;
          remoteProjectWages = directRes.data;
        }
      }

      if (projectWagesFetched) {
        recentProjectWagesCache.set(sid, { fetchedAt: Date.now(), data: remoteProjectWages });
        if (db?.project_expenses && remoteProjectWages.length > 0) {
          const normalizedExpenses = remoteProjectWages
            .filter((r) => r && r.id)
            .map((r) => ({
              id: r.id,
              project_id: r.project_id || r.projects?.id || '',
              category: r.category || 'ค่าจ้าง',
              detail: r.detail || '',
              quantity: Number(r.quantity) || 1,
              unit_price: Number(r.unit_price) || 0,
              price: Number(r.price) || 0,
              item_date: r.item_date || '',
              is_voided: Boolean(r.is_voided),
              helper_staff_id: r.helper_staff_id || sid,
              payout_status: r.payout_status || 'unpaid',
              settlement_id: r.settlement_id || null,
              sort_order: r.sort_order ?? 0,
              ...(r.projects ? { projects: r.projects } : {})
            }));
          if (normalizedExpenses.length > 0) {
            await db.project_expenses.bulkPut(normalizedExpenses).catch(() => {});
          }
        }
      }
    }

    let remoteWorkWages = cachedWorkWages;
    let workWagesFetched = false;
    const workCached = !force ? recentWorkWagesCache.get(scopeKey) : null;
    if (workCached && Date.now() - workCached.fetchedAt < PERSONAL_PAYROLL_CACHE_TTL_MS) {
      remoteWorkWages = workCached.data;
    } else {
      try {
        const workRpcRes = await supabase.rpc('get_my_work_assignment_wages', {
          p_year_month: activeYm
        });
        if (!workRpcRes.error && Array.isArray(workRpcRes.data)) {
          workWagesFetched = true;
          remoteWorkWages = workRpcRes.data.map((r) => ({
            ...r,
            assignee_staff_id: r.assignee_staff_id || r.staffId || sid
          }));
          recentWorkWagesCache.set(scopeKey, { fetchedAt: Date.now(), data: remoteWorkWages });
        }
      } catch (workErr) {
        if (!isMissingWorkAssignmentsSchemaError(workErr)) {
          console.warn('Personal work assignment wages sync warning:', workErr);
        }
      }
    }

    // Re-read all cached rows for sid so onUpdate receives the full merged dataset (including prior months for carry-over)
    let nextLedger = cachedLedger;
    if (db?.employee_payroll) {
      try {
        nextLedger = await db.employee_payroll.where('staff_id').equals(sid).toArray();
      } catch {
        // Fallback to previously read cachedLedger
      }
    } else if (ledgerFetched) {
      const merged = new Map(cachedLedger.map((r) => [String(r.id), r]));
      for (const r of ledgerRes.data) merged.set(String(r.id), r);
      nextLedger = Array.from(merged.values());
    }

    const payload = { ledgerEntries: nextLedger, remoteProjectWages, remoteWorkWages };
    if (ledgerFetched || projectWagesFetched || workWagesFetched) {
      recentPersonalPayrollCache.set(scopeKey, { fetchedAt: Date.now(), payload });
    }
    if (typeof onUpdate === 'function') onUpdate(payload);
    return payload;
  } catch (err) {
    if (!isMissingPayrollSchemaError(err)) {
      console.warn('Personal payroll sync warning:', err);
    }
    return localPayload;
  }
}

export async function addHelperDailyWages(rawInput) {
  const uniqueDates = Array.from(new Set((rawInput?.dates || []).map(normalizeDateStr).filter(Boolean))).sort();
  const validated = validatePayload(
    dailyWagePayloadSchema,
    { ...rawInput, dates: uniqueDates },
    'ค่าจ้างรายวัน'
  );
  const { staffId: sid, staffName, amountPerDay: amt, note, paidImmediately } = validated;

  const nowIso = new Date().toISOString();
  const rows = validated.dates.map((d) => ({
    id: makeUuid(),
    staff_id: sid,
    staff_name_snapshot: staffName,
    entry_type: 'DAILY_WAGE',
    entry_date: d,
    amount: amt,
    note: String(note || '').trim(),
    payout_status: paidImmediately ? 'paid' : 'unpaid',
    settlement_id: null,
    created_at: nowIso,
    updated_at: nowIso
  }));

  const { error } = await supabase.from('employee_payroll').insert(rows);
  if (error) {
    if (isMissingPayrollSchemaError(error)) {
      throw new Error('ระบบฐานข้อมูลค่าจ้างยังไม่พร้อมใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
    }
    throw error;
  }

  if (db?.employee_payroll) {
    await db.employee_payroll.bulkPut(rows).catch(() => {});
  }
  await invalidatePayrollSyncCache(sid, validated.dates);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('f2u_helper_payroll_updated'));
  }
  return rows;
}

export async function addHelperAdvance(rawInput) {
  const day = normalizeDateStr(rawInput?.dateStr) || new Date().toISOString().slice(0, 10);
  const validated = validatePayload(
    advancePayloadSchema,
    { ...rawInput, dateStr: day },
    'เบิกล่วงหน้า'
  );
  const { staffId: sid, staffName, amount: amt, note, voucherNo, slipUrl } = validated;

  const nowIso = new Date().toISOString();
  const row = {
    id: makeUuid(),
    staff_id: sid,
    staff_name_snapshot: staffName,
    entry_type: 'ADVANCE',
    entry_date: day,
    amount: amt,
    note: String(note || '').trim() || 'เบิกล่วงหน้า / จ่ายระหว่างงวด',
    payout_status: 'applied',
    settlement_id: null,
    ...(voucherNo ? { voucher_no: String(voucherNo).trim() } : {}),
    ...(slipUrl ? { slip_url: String(slipUrl).trim() } : {}),
    created_at: nowIso,
    updated_at: nowIso
  };

  let { error } = await supabase.from('employee_payroll').insert([row]);
  if (error && (error.code === '42703' || error.code === 'PGRST204')) {
    const { voucher_no: _v, slip_url: _s, ...legacyRow } = row;
    ({ error } = await supabase.from('employee_payroll').insert([legacyRow]));
  }
  if (error) {
    if (isMissingPayrollSchemaError(error)) {
      throw new Error('ระบบฐานข้อมูลค่าจ้างยังไม่พร้อมใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
    }
    throw error;
  }

  if (db?.employee_payroll) {
    await db.employee_payroll.put(row).catch(() => {});
  }
  await invalidatePayrollSyncCache(sid, [day]);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('f2u_helper_payroll_updated'));
  }
  return row;
}

export async function toggleDailyWagePaidStatus(entryId, nextPaid) {
  const nextStatus = nextPaid ? 'paid' : 'unpaid';
  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from('employee_payroll')
    .update({ payout_status: nextStatus, settlement_id: null, updated_at: nowIso })
    .eq('id', entryId);
  if (error) throw error;

  let existingRow = null;
  if (db?.employee_payroll) {
    existingRow = await db.employee_payroll.get(entryId).catch(() => null);
    await db.employee_payroll
      .update(entryId, { payout_status: nextStatus, settlement_id: null, updated_at: nowIso })
      .catch(() => {});
  }
  await invalidatePayrollSyncCache(
    existingRow?.staff_id || '',
    existingRow?.entry_date ? [existingRow.entry_date] : []
  );
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('f2u_helper_payroll_updated'));
  }
  return nextStatus;
}

export async function toggleProjectWagePaidStatus(expenseId, nextPaid) {
  const nextStatus = nextPaid ? 'paid' : 'unpaid';
  const { error } = await supabase
    .from('project_expenses')
    .update({ payout_status: nextStatus, settlement_id: null })
    .eq('id', expenseId);
  if (error) {
    if (isMissingPayrollSchemaError(error)) {
      throw new Error('ระบบฐานข้อมูลค่าจ้างยังไม่พร้อมใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
    }
    throw error;
  }

  if (db?.project_expenses) {
    await db.project_expenses
      .update(expenseId, { payout_status: nextStatus, settlement_id: null })
      .catch(() => {});
  }
  recentPersonalPayrollCache.clear();
  recentProjectWagesCache.clear();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('f2u_helper_payroll_updated', {
        detail: { updatedExpenseId: expenseId, payoutStatus: nextStatus }
      })
    );
  }
  return nextStatus;
}

export async function toggleWorkAssignmentPaidStatus(assignmentId, nextPaid) {
  const nextStatus = nextPaid ? 'paid' : 'waiting_payout';
  const nextPayoutStatus = nextPaid ? 'paid' : 'ready';
  const nowIso = new Date().toISOString();
  const updatePayload = {
    status: nextStatus,
    payout_status: nextPayoutStatus,
    settlement_id: null,
    paid_at: nextPaid ? nowIso : null,
    updated_at: nowIso
  };

  const { error } = await supabase
    .from('work_assignments')
    .update(updatePayload)
    .eq('id', assignmentId);
  if (error) {
    if (isMissingWorkAssignmentsSchemaError(error)) {
      throw new Error('ระบบฐานข้อมูลค่าจ้างรายชิ้นงานยังไม่พร้อมใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
    }
    throw error;
  }

  if (db?.work_assignments) {
    await db.work_assignments.update(assignmentId, updatePayload).catch(() => {});
  }
  recentPersonalPayrollCache.clear();
  recentProjectWagesCache.clear();
  recentWorkWagesCache.clear();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('f2u_helper_payroll_updated', {
        detail: { updatedWorkAssignmentId: assignmentId, payoutStatus: nextPaid ? 'paid' : 'unpaid' }
      })
    );
    window.dispatchEvent(new CustomEvent('f2u_work_hub_updated'));
  }
  return nextPaid ? 'paid' : 'unpaid';
}

export async function deleteHelperLedgerEntry(entry) {
  if (!entry?.id) return;
  const entryId = String(entry.id);
  const isSettlement = entry.kind === 'SETTLEMENT' || entry.entry_type === 'SETTLEMENT';

  if (isSettlement) {
    const revertWorkAssignments = async () => {
      try {
        await supabase
          .from('work_assignments')
          .update({
            status: 'waiting_payout',
            payout_status: 'ready',
            settlement_id: null,
            paid_at: null
          })
          .eq('settlement_id', entryId);
      } catch {
        // Gracefully ignore if work_assignments table does not exist yet
      }
    };

    await Promise.all([
      supabase
        .from('employee_payroll')
        .update({ payout_status: 'unpaid', settlement_id: null })
        .eq('settlement_id', entryId),
      supabase
        .from('project_expenses')
        .update({ payout_status: 'unpaid', settlement_id: null })
        .eq('settlement_id', entryId),
      revertWorkAssignments()
    ]);

    if (db?.work_assignments) {
      try {
        const affectedWorks = await db.work_assignments
          .filter((row) => String(row?.settlement_id || '') === entryId)
          .toArray();
        await Promise.all(
          affectedWorks.map((row) =>
            db.work_assignments
              .update(row.id, {
                status: 'waiting_payout',
                payout_status: 'ready',
                settlement_id: null,
                paid_at: null
              })
              .catch(() => {})
          )
        );
      } catch {
        // Ignore IDB update errors
      }
    }
  }

  const { error } = await supabase.from('employee_payroll').delete().eq('id', entryId);
  if (error) throw error;

  if (db?.employee_payroll) {
    await db.employee_payroll.delete(entryId).catch(() => {});
  }
  const entrySid = String(entry.staff_id || entry.staffId || '').trim();
  const entryDate = entry.entry_date || entry.date || '';
  await invalidatePayrollSyncCache(entrySid, !isSettlement && entryDate ? [entryDate] : []);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('f2u_helper_payroll_updated'));
    if (isSettlement) {
      window.dispatchEvent(new CustomEvent('f2u_work_hub_updated'));
    }
  }
}

export async function settleHelperBalance(rawInput) {
  const day = normalizeDateStr(rawInput?.settlementDate) || new Date().toISOString().slice(0, 10);
  const validated = validatePayload(
    voucherSettlementPayloadSchema,
    {
      ...rawInput,
      settlementDate: day,
      voucherNo: String(rawInput?.voucherNo || '').trim() || `PAY-${day.slice(2, 4)}${day.slice(5, 7)}-001`
    },
    'ใบสำคัญจ่ายค่าจ้าง'
  );
  const {
    staffId: sid,
    staffName,
    amountToSettle: amt,
    note,
    voucherNo,
    slipUrl,
    settleableWorkItems
  } = validated;

  const settlementId = makeUuid();
  const nowIso = new Date().toISOString();
  const settlementRow = {
    id: settlementId,
    staff_id: sid,
    staff_name_snapshot: staffName,
    entry_type: 'SETTLEMENT',
    entry_date: day,
    amount: amt,
    note: String(note || '').trim() || 'โอนเคลียร์ยอดค่าจ้างสุทธิ',
    payout_status: 'applied',
    settlement_id: null,
    ...(voucherNo ? { voucher_no: String(voucherNo).trim() } : {}),
    ...(slipUrl ? { slip_url: String(slipUrl).trim() } : {}),
    created_at: nowIso,
    updated_at: nowIso
  };

  let { error: insertErr } = await supabase.from('employee_payroll').insert([settlementRow]);
  if (insertErr && (insertErr.code === '42703' || insertErr.code === 'PGRST204')) {
    const { voucher_no: _v, slip_url: _s, ...legacyRow } = settlementRow;
    ({ error: insertErr } = await supabase.from('employee_payroll').insert([legacyRow]));
  }
  if (insertErr) {
    if (isMissingPayrollSchemaError(insertErr)) {
      throw new Error('ระบบฐานข้อมูลค่าจ้างยังไม่พร้อมใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
    }
    throw insertErr;
  }

  const dailyIds = (settleableWorkItems || [])
    .filter((i) => i.kind === 'DAILY_WAGE')
    .map((i) => i.id);
  const projectExpenseIds = (settleableWorkItems || [])
    .filter((i) => i.kind === 'PROJECT_WAGE')
    .map((i) => i.id);
  const workAssignmentIds = (settleableWorkItems || [])
    .filter((i) => i.kind === 'WORK_ASSIGNMENT')
    .map((i) => i.id);

  const settleWorkAssignments = async () => {
    if (workAssignmentIds.length === 0) return;
    const workUpdatePayload = {
      status: 'paid',
      payout_status: 'paid',
      settlement_id: settlementId,
      paid_at: nowIso,
      payout_slip_url: slipUrl || null,
      updated_at: nowIso
    };
    try {
      await supabase
        .from('work_assignments')
        .update(workUpdatePayload)
        .in('id', workAssignmentIds);
    } catch {
      // Gracefully ignore if work_assignments table is not yet migrated
    }

    try {
      const logRows = workAssignmentIds.map((assignmentId) => ({
        id: makeUuid(),
        assignment_id: assignmentId,
        action: 'paid',
        from_status: 'waiting_payout',
        to_status: 'paid',
        note: voucherNo || note || 'โอนเคลียร์ยอดค่าจ้างสุทธิ',
        created_at: nowIso
      }));
      await supabase.from('work_assignment_logs').insert(logRows);
    } catch {
      // Best-effort audit log insert
    }

    if (db?.work_assignments) {
      await Promise.all(
        workAssignmentIds.map((wid) =>
          db.work_assignments.update(wid, workUpdatePayload).catch(() => {})
        )
      );
    }
  };

  await Promise.all([
    dailyIds.length > 0
      ? supabase
          .from('employee_payroll')
          .update({ payout_status: 'paid', settlement_id: settlementId, updated_at: nowIso })
          .in('id', dailyIds)
      : Promise.resolve(),
    projectExpenseIds.length > 0
      ? supabase
          .from('project_expenses')
          .update({ payout_status: 'paid', settlement_id: settlementId })
          .in('id', projectExpenseIds)
      : Promise.resolve(),
    settleWorkAssignments()
  ]);

  if (db?.employee_payroll) {
    await db.employee_payroll.put(settlementRow).catch(() => {});
  }
  await invalidatePayrollSyncCache(sid);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('f2u_helper_payroll_updated'));
    if (workAssignmentIds.length > 0) {
      window.dispatchEvent(new CustomEvent('f2u_work_hub_updated'));
    }
  }

  if (workAssignmentIds.length > 0) {
    void (async () => {
      try {
        if (typeof fetch !== 'function') return;
        const sessionRes = await supabase?.auth?.getSession?.();
        const accessToken = sessionRes?.data?.session?.access_token;
        if (!accessToken) return;
        await fetch('/api/notifications/dispatch', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`
          },
          body: JSON.stringify({
            eventType: 'paid',
            assignmentIds: workAssignmentIds,
            voucherNo,
            amount: amt,
            recipientStaffId: sid
          })
        });
      } catch {
        // Best-effort non-blocking notification dispatch
      }
    })();
  }

  return settlementRow;
}

export function subscribeToRealtimePayrollAndAttendance() {
  if (!supabase || typeof supabase.channel !== 'function') {
    return () => {};
  }

  let payrollTimer = null;
  let attendanceTimer = null;
  let pendingPayrollCount = 0;
  let pendingSingleExpenseDetail = null;

  const schedulePayrollRefresh = (expenseDetail = null) => {
    pendingPayrollCount += 1;
    pendingSingleExpenseDetail = pendingPayrollCount === 1 ? expenseDetail : null;
    if (payrollTimer) clearTimeout(payrollTimer);
    payrollTimer = setTimeout(() => {
      const detail = pendingPayrollCount === 1 ? pendingSingleExpenseDetail : null;
      payrollTimer = null;
      pendingPayrollCount = 0;
      pendingSingleExpenseDetail = null;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          detail
            ? new CustomEvent('f2u_helper_payroll_updated', { detail })
            : new CustomEvent('f2u_helper_payroll_updated')
        );
      }
    }, 250);
  };

  const scheduleAttendanceRefresh = () => {
    if (attendanceTimer) clearTimeout(attendanceTimer);
    attendanceTimer = setTimeout(() => {
      attendanceTimer = null;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('f2u_attendance_updated'));
      }
    }, 250);
  };

  const clearAttendanceDeltaMeta = async () => {
    if (!db?.sync_meta) return;
    await db.sync_meta.where('key').startsWith('attendance_delta_').delete().catch(() => {});
  };

  const channel = supabase
    .channel('realtime-payroll-attendance-channel')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'employee_payroll' },
      async (payload) => {
        try {
          if ((payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') && payload.new?.id) {
            if (db?.employee_payroll) {
              await db.employee_payroll.put(payload.new).catch(() => {});
            }
            await invalidatePayrollSyncCache(payload.new.staff_id, [payload.new.entry_date]);
            schedulePayrollRefresh();
          } else if (payload.eventType === 'DELETE' && payload.old?.id) {
            if (db?.employee_payroll) {
              await db.employee_payroll.delete(payload.old.id).catch(() => {});
            }
            await invalidatePayrollSyncCache(
              payload.old.staff_id || '',
              payload.old.entry_date ? [payload.old.entry_date] : []
            );
            schedulePayrollRefresh();
          }
        } catch {
          // Ignore realtime handler errors
        }
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'project_expenses' },
      async (payload) => {
        try {
          const isHelperExpense = Boolean(
            payload.new?.helper_staff_id || payload.old?.helper_staff_id
          );

          if (payload.eventType === 'DELETE') {
            const oldId = payload.old?.id;
            if (!oldId) return;
            let shouldReact = isHelperExpense;
            if (!shouldReact && db?.project_expenses) {
              const existing = await db.project_expenses.get(oldId).catch(() => null);
              shouldReact = Boolean(existing?.helper_staff_id);
            }
            if (!shouldReact) return;
            if (db?.project_expenses) {
              await db.project_expenses.delete(oldId).catch(() => {});
            }
            recentPersonalPayrollCache.clear();
            recentProjectWagesCache.clear();
            schedulePayrollRefresh();
            return;
          }

          if (!isHelperExpense || !payload.new?.id) return;

          if (db?.project_expenses) {
            await db.project_expenses.put(payload.new).catch(() => {});
          }
          recentPersonalPayrollCache.clear();
          recentProjectWagesCache.clear();

          const payoutChanged =
            payload.eventType === 'UPDATE' &&
            payload.new.payout_status !== undefined &&
            (payload.old?.payout_status === undefined ||
              payload.new.payout_status !== payload.old.payout_status);

          schedulePayrollRefresh(
            payoutChanged
              ? {
                  expenseId: payload.new.id,
                  payoutStatus: payload.new.payout_status === 'paid' ? 'paid' : 'unpaid'
                }
              : null
          );
        } catch {
          // Ignore realtime handler errors
        }
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'staff_attendance' },
      async (payload) => {
        try {
          if ((payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') && payload.new?.id) {
            if (db?.staff_attendance) {
              await db.staff_attendance.put(payload.new).catch(() => {});
            }
            await clearAttendanceDeltaMeta();
            scheduleAttendanceRefresh();
          } else if (payload.eventType === 'DELETE' && payload.old?.id) {
            if (db?.staff_attendance) {
              await db.staff_attendance.delete(payload.old.id).catch(() => {});
            }
            await clearAttendanceDeltaMeta();
            scheduleAttendanceRefresh();
          }
        } catch {
          // Ignore realtime handler errors
        }
      }
    )
    .subscribe();

  return () => {
    if (payrollTimer) clearTimeout(payrollTimer);
    if (attendanceTimer) clearTimeout(attendanceTimer);
    payrollTimer = null;
    attendanceTimer = null;
    supabase.removeChannel(channel);
  };
}
