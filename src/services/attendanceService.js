import { supabase } from './supabaseClient.js';
import { db } from './db.js';
import { normalizeDateStr, getMonthBoundsDateStr } from '../utils/helperPayrollMath.js';
import { validatePayload, attendancePayloadSchema } from '../schemas/index.js';

const ATTENDANCE_SYNC_TTL_MS = 60 * 1000;
const recentAttendanceSyncMap = new Map();

/**
 * Pure helper: compute worked hours between 'HH:MM' strings (e.g., '09:00' -> '18:00' = 9.0).
 * Handles overnight shifts (e.g., '22:00' -> '02:00' = 4.0) and returns 0 when incomplete.
 */
export function computeWorkHours(clockIn = '', clockOut = '') {
  const m1 = /^(\d{1,2}):(\d{2})$/.exec(String(clockIn || '').trim());
  const m2 = /^(\d{1,2}):(\d{2})$/.exec(String(clockOut || '').trim());
  if (!m1 || !m2) return 0;
  const startMin = Number(m1[1]) * 60 + Number(m1[2]);
  let endMin = Number(m2[1]) * 60 + Number(m2[2]);
  if (endMin < startMin) endMin += 24 * 60;
  const diffHours = (endMin - startMin) / 60;
  return Math.round(diffHours * 100) / 100;
}

export function getCurrentTimeHHMM() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function getTodayDateStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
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

function isMissingAttendanceTableError(err) {
  if (!err) return false;
  const msg = `${err.message || ''} ${err.details || ''} ${err.hint || ''}`.toLowerCase();
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    msg.includes('staff_attendance') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function sortAttendanceDesc(rows = []) {
  return [...rows].sort((a, b) =>
    String(b?.work_date || '').localeCompare(String(a?.work_date || ''))
  );
}

export async function loadAttendanceLocalFirst(
  onUpdate,
  { staffId = '', workDate = '', yearMonth = '', force = false } = {}
) {
  let cached = [];
  try {
    if (db?.staff_attendance) {
      cached = sortAttendanceDesc(await db.staff_attendance.toArray());
    }
  } catch {
    // Ignore IDB errors
  }

  if (typeof onUpdate === 'function') {
    onUpdate(cached);
  }

  const cleanStaffId = String(staffId || '').trim();
  const cleanWorkDate = normalizeDateStr(workDate);
  const cleanYearMonth =
    !cleanWorkDate && /^\d{4}-\d{2}$/.test(String(yearMonth || '').trim())
      ? String(yearMonth).trim()
      : '';
  const scopeKey = `${cleanStaffId || 'all'}:${cleanWorkDate || cleanYearMonth || 'all'}`;

  if (!force) {
    const lastMemorySync = recentAttendanceSyncMap.get(scopeKey) || 0;
    if (Date.now() - lastMemorySync < ATTENDANCE_SYNC_TTL_MS) {
      return cached;
    }
  }

  const metaKey = `attendance_delta_${scopeKey}`;
  let lastSyncAt = '';
  if (!force && db?.sync_meta) {
    try {
      const meta = await db.sync_meta.get(metaKey);
      if (meta?.value) lastSyncAt = String(meta.value);
    } catch {
      // Ignore IDB meta read errors
    }
  }

  try {
    let query = supabase
      .from('staff_attendance')
      .select(
        'id,staff_id,staff_name_snapshot,work_date,clock_in,clock_out,work_hours,status,note,payroll_entry_id,created_at,updated_at'
      )
      .order('work_date', { ascending: false });

    if (cleanStaffId) {
      query = query.eq('staff_id', cleanStaffId);
    }
    let monthBounds = null;
    if (cleanWorkDate) {
      query = query.eq('work_date', cleanWorkDate);
    } else if (cleanYearMonth) {
      monthBounds = getMonthBoundsDateStr(cleanYearMonth);
      query = query.gte('work_date', monthBounds.startDate).lte('work_date', monthBounds.endDate);
    }

    const isDeltaSync = !force && Boolean(lastSyncAt);
    if (isDeltaSync) {
      query = query.gt('updated_at', lastSyncAt);
    }

    const { data, error } = await query.limit(2000);

    if (error) {
      if (!isMissingAttendanceTableError(error)) {
        console.warn('Attendance sync warning:', error);
      }
      return cached;
    }

    const rows = Array.isArray(data) ? data : [];

    let newestUpdatedAt = lastSyncAt || '';
    let newestMs = newestUpdatedAt ? Date.parse(newestUpdatedAt) || 0 : 0;
    for (const r of rows) {
      const ts = r?.updated_at || r?.created_at || '';
      if (!ts) continue;
      const ms = Date.parse(ts);
      if (!Number.isNaN(ms) && (ms > newestMs || (ms === newestMs && ts > newestUpdatedAt))) {
        newestMs = ms;
        newestUpdatedAt = ts;
      }
    }
    if (!newestUpdatedAt) {
      newestUpdatedAt = new Date().toISOString();
    }

    if (db?.staff_attendance) {
      if (isDeltaSync) {
        if (rows.length > 0) {
          await db.staff_attendance.bulkPut(rows).catch(() => {});
        }
      } else {
        const fetchedIds = new Set(rows.map((r) => r.id));
        const matchesScope = (r) => {
          if (!r) return false;
          if (cleanStaffId && String(r.staff_id || '') !== cleanStaffId) return false;
          if (cleanWorkDate && normalizeDateStr(r.work_date) !== cleanWorkDate) return false;
          if (!cleanWorkDate && monthBounds) {
            const d = normalizeDateStr(r.work_date);
            if (!d || d < monthBounds.startDate || d > monthBounds.endDate) return false;
          }
          return true;
        };

        await db
          .transaction('rw', db.staff_attendance, async () => {
            const existingInScope = await db.staff_attendance.filter(matchesScope).toArray();
            const staleIds = existingInScope
              .map((r) => r.id)
              .filter((id) => !fetchedIds.has(id));
            if (staleIds.length > 0) {
              await db.staff_attendance.bulkDelete(staleIds);
            }
            if (rows.length > 0) {
              await db.staff_attendance.bulkPut(rows);
            }
          })
          .catch(() => {});
      }
    }

    if (db?.sync_meta) {
      await db.sync_meta.put({ key: metaKey, value: newestUpdatedAt }).catch(() => {});
    }

    recentAttendanceSyncMap.set(scopeKey, Date.now());

    let allLocal = rows;
    if (db?.staff_attendance) {
      try {
        allLocal = sortAttendanceDesc(await db.staff_attendance.toArray());
      } catch {
        allLocal = sortAttendanceDesc(rows);
      }
    }

    if (typeof onUpdate === 'function') onUpdate(allLocal);
    return allLocal;
  } catch (err) {
    if (!isMissingAttendanceTableError(err)) {
      console.warn('Attendance load warning:', err);
    }
    return cached;
  }
}

export async function upsertAttendanceRecord(rawInput) {
  const day = normalizeDateStr(rawInput?.workDate) || getTodayDateStr();
  const validated = validatePayload(
    attendancePayloadSchema,
    { ...rawInput, workDate: day },
    'บันทึกเวลาเข้า-ออกงาน'
  );
  const {
    id = null,
    staffId: sid,
    staffName,
    clockIn,
    clockOut,
    status,
    note,
    payrollEntryId = null
  } = validated;

  const cleanIn = String(clockIn || '').trim() || null;
  const cleanOut = String(clockOut || '').trim() || null;
  const workHours = computeWorkHours(cleanIn, cleanOut);
  const nowIso = new Date().toISOString();

  const row = {
    id: id || makeUuid(),
    staff_id: sid,
    staff_name_snapshot: staffName,
    work_date: day,
    clock_in: cleanIn,
    clock_out: cleanOut,
    work_hours: workHours,
    status: status || 'present',
    note: String(note || '').trim(),
    payroll_entry_id: payrollEntryId || null,
    updated_at: nowIso
  };

  const { data, error } = await supabase
    .from('staff_attendance')
    .upsert([row], { onConflict: 'staff_id,work_date' })
    .select()
    .single();

  if (error) {
    if (isMissingAttendanceTableError(error)) {
      throw new Error('ระบบฐานข้อมูลลงเวลาเข้า-ออกงานยังไม่พร้อมใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
    }
    throw error;
  }

  const saved = data || row;
  if (db?.staff_attendance) {
    await db.staff_attendance.put(saved).catch(() => {});
  }
  recentAttendanceSyncMap.clear();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('f2u_attendance_updated', { detail: saved }));
  }
  import('./workAssignmentService.js')
    .then((m) => m.autoMatchDailyWageTasksForAttendance?.(saved))
    .catch(() => {});
  return saved;
}

export async function deleteAttendanceRecord(recordId) {
  if (!recordId) return;
  const { error } = await supabase.from('staff_attendance').delete().eq('id', recordId);
  if (error) throw error;
  if (db?.staff_attendance) {
    await db.staff_attendance.delete(recordId).catch(() => {});
  }
  recentAttendanceSyncMap.clear();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('f2u_attendance_updated'));
  }
}
