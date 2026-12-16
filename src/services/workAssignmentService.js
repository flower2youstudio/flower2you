import { supabase } from './supabaseClient.js';
import { db } from './db.js';
import {
  workAssignmentFormSchema,
  lineBotFormSchema,
  discordWebhookFormSchema
} from '../schemas/workHubSchema.js';
import {
  getScopedPeriodBounds,
  generateTaskCode
} from '../utils/workHubMath.js';
import { getTutorialById, applyTutorialRealtimePayload } from './tutorialService.js';
import { applyProductRealtimePayload } from './productService.js';
import {
  broadcastWorkHubSync,
  subscribeWorkHubBroadcast,
  isUuidLike
} from '../utils/workHubBroadcast.js';
import { sanitizeUserError } from '../utils/sanitizeUserError.js';

export const WORK_ASSIGNMENT_LIST_COLUMNS =
  'id,task_code,project_id,tutorial_id,title,assignee_staff_id,assigned_date,deadline_at,quantity,unit_label,unit_rate,total_amount,effective_amount,status,payout_status,settlement_id,paid_at,is_voided,created_by,reviewed_by,reviewed_at,created_at,updated_at';

export const WORK_ASSIGNMENT_DETAIL_COLUMNS =
  'id,task_code,project_id,tutorial_id,title,description,steps_snapshot,media_snapshot,assignee_staff_id,assigned_date,deadline_at,quantity,unit_label,unit_rate,total_amount,effective_amount,status,payout_status,settlement_id,paid_at,payout_slip_url,rejection_reason,rejected_by_staff_id,revision_note,revision_images,submission_note,submission_images,is_voided,created_by,reviewed_by,reviewed_at,created_at,updated_at';

export const WORK_ASSIGNMENT_LOG_COLUMNS =
  'id,assignment_id,actor_staff_id,actor_source,action,from_status,to_status,note,meta,created_at';

const LINE_BOT_COLUMNS =
  'id,name,line_official_id,qr_image_url,qr_drive_file_id,channel_access_token,channel_secret,routing_mode,linked_staff_id,push_events,monthly_push_count,monthly_push_month,monthly_push_limit,is_active,created_at,updated_at';

const STAFF_LINE_BINDING_COLUMNS =
  'id,staff_id,bot_id,line_user_id,line_display_name,link_code,link_code_expires_at,linked_at,is_active';

const DISCORD_WEBHOOK_COLUMNS =
  'id,name,webhook_url,events,is_active,created_at,updated_at';

const EMPTY_BADGE_COUNTS = {
  unread_count: 0,
  open_pool_count: 0,
  pending_review_count: 0,
  rejected_count: 0,
  revision_count: 0,
  new_assigned_count: 0
};

const ACTION_TO_NOTIFICATION_EVENT = {
  accept: 'accepted',
  reject: 'rejected',
  submit_review: 'submitted',
  request_revision: 'revision_requested',
  approve: 'waiting_payout',
  mark_paid: 'paid',
  reassign: 'new_assigned',
  reopen: 'new_open',
  cancel: 'cancelled'
};

const WORK_SYNC_TTL_MS = 30 * 1000;
const recentWorkScopeSyncMap = new Map();
const recentProjectWorkSyncMap = new Map();

function isMissingResourceError(err) {
  if (!err) return false;
  const msg = `${err.message || ''} ${err.details || ''} ${err.hint || ''}`.toLowerCase();
  return (
    err.code === '42P01' ||
    err.code === '42883' ||
    err.code === 'PGRST202' ||
    err.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache') ||
    msg.includes('could not find the function')
  );
}

function formatZodIssues(error, fallback) {
  const issues = error?.issues || error?.errors || [];
  if (!Array.isArray(issues) || issues.length === 0) return fallback;
  return issues.map((issue) => issue.message).filter(Boolean).join(', ');
}

function normalizeYmd(value) {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value || '').trim());
  return match ? match[1] : '';
}

function sortWorkAssignments(rows = []) {
  return [...rows].sort((a, b) => {
    const dateCmp = normalizeYmd(a?.assigned_date).localeCompare(normalizeYmd(b?.assigned_date));
    if (dateCmp !== 0) return dateCmp;

    const aDeadline = a?.deadline_at ? Date.parse(a.deadline_at) : Number.POSITIVE_INFINITY;
    const bDeadline = b?.deadline_at ? Date.parse(b.deadline_at) : Number.POSITIVE_INFINITY;
    const safeA = Number.isNaN(aDeadline) ? Number.POSITIVE_INFINITY : aDeadline;
    const safeB = Number.isNaN(bDeadline) ? Number.POSITIVE_INFINITY : bDeadline;
    if (safeA !== safeB) return safeA - safeB;

    return String(b?.created_at || '').localeCompare(String(a?.created_at || ''));
  });
}

function dispatchWorkHubUpdated(detail = {}) {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('f2u_work_hub_updated', { detail }));
  }
}

function dispatchPayrollUpdated(detail = {}) {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('f2u_helper_payroll_updated', { detail }));
  }
}

function mergeWorkAssignmentRow(prev, next) {
  return {
    ...(prev || {}),
    ...next,
    steps_snapshot:
      Array.isArray(next?.steps_snapshot) && next.steps_snapshot.length > 0
        ? next.steps_snapshot
        : prev?.steps_snapshot || next?.steps_snapshot || [],
    media_snapshot:
      Array.isArray(next?.media_snapshot) && next.media_snapshot.length > 0
        ? next.media_snapshot
        : prev?.media_snapshot || next?.media_snapshot || []
  };
}

function generateLinkCode(length = 6) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i += 1) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
  }
  for (let i = 0; i < length; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

async function getAccessToken() {
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || '';
  } catch {
    return '';
  }
}

/**
 * Local-first scoped loader for work assignments.
 * Strictly requires 'day' | 'week' | 'month' scope via getScopedPeriodBounds.
 */
export async function loadWorkAssignmentsScopedLocalFirst(
  { scope = 'month', anchorDate, force = false, cacheOnly = false } = {},
  onUpdate
) {
  const bounds = getScopedPeriodBounds(scope, anchorDate);
  const scopeKey = `${bounds.scope}:${bounds.startDate}:${bounds.endDate}`;

  let cached = [];
  try {
    if (db?.work_assignments) {
      const localRows = await db.work_assignments
        .where('assigned_date')
        .between(bounds.startDate, bounds.endDate, true, true)
        .filter((row) => !row?.is_voided)
        .toArray();
      cached = sortWorkAssignments(localRows);
    }
  } catch {
    cached = [];
  }

  if (typeof onUpdate === 'function') {
    onUpdate(cached);
  }

  if (cacheOnly) {
    return cached;
  }

  if (!force) {
    const lastSync = recentWorkScopeSyncMap.get(scopeKey) || 0;
    if (Date.now() - lastSync < WORK_SYNC_TTL_MS && cached.length > 0) {
      return cached;
    }
  }

  try {
    const { data, error } = await supabase.rpc('get_my_work_assignments_scoped', {
      p_scope: bounds.scope,
      p_anchor_date: bounds.anchorDate
    });

    if (error) {
      if (!isMissingResourceError(error)) {
        console.warn('[workAssignmentService] scoped sync warning:', error);
      }
      return cached;
    }

    const incoming = Array.isArray(data) ? data : [];
    const mergedRows = [];

    if (db?.work_assignments) {
      const existingById = new Map();
      try {
        const existingInScope = await db.work_assignments
          .where('assigned_date')
          .between(bounds.startDate, bounds.endDate, true, true)
          .toArray();
        for (const row of existingInScope) {
          existingById.set(row.id, row);
        }
      } catch {
        // Ignore read error
      }

      const fetchedIds = new Set();
      for (const row of incoming) {
        if (!row?.id) continue;
        fetchedIds.add(row.id);
        mergedRows.push(mergeWorkAssignmentRow(existingById.get(row.id), row));
      }

      await db
        .transaction('rw', db.work_assignments, async () => {
          const staleIds = [];
          for (const [id] of existingById.entries()) {
            if (!fetchedIds.has(id)) staleIds.push(id);
          }
          if (staleIds.length > 0) {
            await db.work_assignments.bulkDelete(staleIds);
          }
          if (mergedRows.length > 0) {
            await db.work_assignments.bulkPut(mergedRows);
          }
        })
        .catch(() => {});
    } else {
      mergedRows.push(...incoming);
    }

    recentWorkScopeSyncMap.set(scopeKey, Date.now());
    const sorted = sortWorkAssignments(mergedRows);
    if (typeof onUpdate === 'function') {
      onUpdate(sorted);
    }
    return sorted;
  } catch (err) {
    if (!isMissingResourceError(err)) {
      console.warn('[workAssignmentService] scoped load error:', err);
    }
    return cached;
  }
}

/**
 * Just-In-Time detail loader for a single assignment, its audit logs, and linked tutorial.
 */
export async function loadWorkAssignmentDetail(id, { onCached } = {}) {
  const cleanId = String(id || '').trim();
  if (!isUuidLike(cleanId)) {
    throw new Error('ไม่พบรหัสงานที่ถูกต้อง');
  }

  let cachedRow = null;
  try {
    if (db?.work_assignments) {
      cachedRow = (await db.work_assignments.get(cleanId)) || null;
    }
  } catch {
    cachedRow = null;
  }

  if (cachedRow && typeof onCached === 'function') {
    onCached(cachedRow);
  }

  try {
    const [taskRes, logsRes] = await Promise.all([
      supabase
        .from('work_assignments')
        .select(WORK_ASSIGNMENT_DETAIL_COLUMNS)
        .eq('id', cleanId)
        .maybeSingle(),
      supabase
        .from('work_assignment_logs')
        .select(WORK_ASSIGNMENT_LOG_COLUMNS)
        .eq('assignment_id', cleanId)
        .order('created_at', { ascending: false })
        .limit(100)
    ]);

    if (taskRes.error) {
      if (isMissingResourceError(taskRes.error)) {
        return { assignment: cachedRow, logs: [], tutorial: null };
      }
      throw new Error(sanitizeUserError(taskRes.error, 'ไม่สามารถโหลดรายละเอียดงานได้'));
    }

    const remoteRow = taskRes.data;
    const assignment = remoteRow ? { ...(cachedRow || {}), ...remoteRow } : cachedRow;
    const logs = !logsRes.error && Array.isArray(logsRes.data) ? logsRes.data : [];

    if (assignment && db?.work_assignments) {
      await db.work_assignments.put(assignment).catch(() => {});
    }

    const tutorial = assignment?.tutorial_id
      ? await getTutorialById(assignment.tutorial_id)
      : null;

    return { assignment, logs, tutorial };
  } catch (err) {
    if (cachedRow && isMissingResourceError(err)) {
      return { assignment: cachedRow, logs: [], tutorial: null };
    }
    throw new Error(sanitizeUserError(err, 'ไม่สามารถโหลดรายละเอียดงานได้'));
  }
}

/**
 * Loads active (non-voided) work assignments linked to a single project (Local-First).
 */
export async function loadProjectWorkAssignments(
  projectId,
  onUpdate = null,
  { force = false, cacheOnly = false } = {}
) {
  const cleanProjectId = String(projectId || '').trim();
  if (!cleanProjectId) {
    if (typeof onUpdate === 'function') onUpdate([]);
    return [];
  }

  let cached = [];
  try {
    if (db?.work_assignments) {
      const localRows = await db.work_assignments
        .where('project_id')
        .equals(cleanProjectId)
        .filter((row) => !row?.is_voided)
        .toArray();
      cached = sortWorkAssignments(localRows);
    }
  } catch {
    cached = [];
  }

  if (typeof onUpdate === 'function') {
    onUpdate(cached);
  }

  if (cacheOnly) {
    return cached;
  }

  if (!force) {
    const lastSync = recentProjectWorkSyncMap.get(cleanProjectId) || 0;
    if (Date.now() - lastSync < WORK_SYNC_TTL_MS && cached.length > 0) {
      return cached;
    }
  }

  try {
    const { data, error } = await supabase
      .from('work_assignments')
      .select(WORK_ASSIGNMENT_LIST_COLUMNS)
      .eq('project_id', cleanProjectId)
      .eq('is_voided', false)
      .order('assigned_date', { ascending: true })
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      if (!isMissingResourceError(error)) {
        console.warn('[workAssignmentService] loadProjectWorkAssignments warning:', error);
      }
      return cached;
    }

    const incoming = Array.isArray(data) ? data : [];
    const mergedRows = [];

    if (db?.work_assignments) {
      const existingById = new Map();
      try {
        const existingForProject = await db.work_assignments
          .where('project_id')
          .equals(cleanProjectId)
          .toArray();
        for (const row of existingForProject) {
          existingById.set(row.id, row);
        }
      } catch {
        // Ignore read error
      }

      const fetchedIds = new Set();
      for (const row of incoming) {
        if (!row?.id) continue;
        fetchedIds.add(row.id);
        mergedRows.push(mergeWorkAssignmentRow(existingById.get(row.id), row));
      }

      await db
        .transaction('rw', db.work_assignments, async () => {
          const staleIds = [];
          for (const [id] of existingById.entries()) {
            if (!fetchedIds.has(id)) staleIds.push(id);
          }
          if (staleIds.length > 0) {
            await db.work_assignments.bulkDelete(staleIds);
          }
          if (mergedRows.length > 0) {
            await db.work_assignments.bulkPut(mergedRows);
          }
        })
        .catch(() => {});
    } else {
      mergedRows.push(...incoming);
    }

    recentProjectWorkSyncMap.set(cleanProjectId, Date.now());
    const sorted = sortWorkAssignments(mergedRows);
    if (typeof onUpdate === 'function') {
      onUpdate(sorted);
    }
    return sorted;
  } catch (err) {
    if (!isMissingResourceError(err)) {
      console.warn('[workAssignmentService] loadProjectWorkAssignments error:', err);
    }
    return cached;
  }
}

/**
 * Creates a new work assignment, caches it locally, dispatches UI events,
 * and triggers non-blocking LINE/Discord notification dispatch.
 */
export async function createWorkAssignment(input) {
  const parsed = workAssignmentFormSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(formatZodIssues(parsed.error, 'ข้อมูลใบมอบหมายงานไม่ถูกต้อง'));
  }

  const valid = parsed.data;
  const totalAmount = Math.round(Number(valid.quantity) * Number(valid.unit_rate) * 100) / 100;
  const status = valid.assignee_staff_id ? 'assigned' : 'open';

  let stepsSnapshot = Array.isArray(input?.steps_snapshot) ? input.steps_snapshot : [];
  let mediaSnapshot = Array.isArray(input?.media_snapshot) ? input.media_snapshot : [];

  if (valid.tutorial_id && stepsSnapshot.length === 0 && mediaSnapshot.length === 0) {
    const linkedTutorial = await getTutorialById(valid.tutorial_id);
    if (linkedTutorial) {
      stepsSnapshot = Array.isArray(linkedTutorial.steps) ? linkedTutorial.steps : [];
      mediaSnapshot = Array.isArray(linkedTutorial.media_items) ? linkedTutorial.media_items : [];
    }
  }

  let taskCode = String(input?.task_code || '').trim();
  if (!taskCode) {
    let existingCodes = [];
    try {
      if (db?.work_assignments) {
        const rows = await db.work_assignments.toArray();
        existingCodes = rows.map((r) => r?.task_code).filter(Boolean);
      }
    } catch {
      existingCodes = [];
    }
    taskCode = generateTaskCode(existingCodes, valid.assigned_date);
  }

  const record = {
    task_code: taskCode,
    project_id: valid.project_id,
    tutorial_id: valid.tutorial_id || null,
    title: valid.title,
    description: valid.description,
    steps_snapshot: stepsSnapshot,
    media_snapshot: mediaSnapshot,
    assignee_staff_id: valid.assignee_staff_id || null,
    assigned_date: valid.assigned_date,
    deadline_at: valid.deadline_at || null,
    quantity: valid.quantity,
    unit_label: valid.unit_label,
    unit_rate: valid.unit_rate,
    total_amount: totalAmount,
    status
  };

  if (input?.created_by) {
    record.created_by = String(input.created_by).trim();
  }

  try {
    const { data, error } = await supabase
      .from('work_assignments')
      .insert(record)
      .select(WORK_ASSIGNMENT_DETAIL_COLUMNS)
      .single();

    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถสร้างใบมอบหมายงานได้ กรุณาลองใหม่'));
    }

    if (data && db?.work_assignments) {
      await db.work_assignments.put(data).catch(() => {});
    }

    const projectId = data?.project_id || record.project_id || null;
    if (projectId) {
      recentProjectWorkSyncMap.set(projectId, Date.now());
    }
    dispatchWorkHubUpdated({ action: 'create', id: data?.id, projectId, localOnly: true });
    broadcastWorkHubSync('work_assignments', {
      action: 'create',
      id: data?.id,
      projectId,
      localOnly: true
    });
    dispatchPayrollUpdated({ source: 'work_assignment', action: 'create', id: data?.id });

    // Non-blocking notification dispatch
    dispatchWorkNotification({
      eventType: data?.assignee_staff_id ? 'new_assigned' : 'new_open',
      assignmentId: data?.id,
      projectId: data?.project_id,
      assigneeStaffId: data?.assignee_staff_id || null
    }).catch(() => {});

    return data;
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถสร้างใบมอบหมายงานได้ กรุณาลองใหม่'));
  }
}

/**
 * Updates editable fields on an existing work assignment.
 */
export async function updateWorkAssignment(id, patch = {}) {
  const cleanId = String(id || '').trim();
  if (!cleanId) {
    throw new Error('ไม่พบรหัสงานที่ต้องการแก้ไข');
  }

  const updatePayload = {
    updated_at: new Date().toISOString()
  };

  const allowedSimpleFields = [
    'project_id',
    'tutorial_id',
    'title',
    'description',
    'steps_snapshot',
    'media_snapshot',
    'assignee_staff_id',
    'assigned_date',
    'deadline_at',
    'unit_label',
    'task_code',
    'is_voided'
  ];

  for (const field of allowedSimpleFields) {
    if (Object.prototype.hasOwnProperty.call(patch, field)) {
      updatePayload[field] = patch[field];
    }
  }

  const hasQty = Object.prototype.hasOwnProperty.call(patch, 'quantity');
  const hasRate = Object.prototype.hasOwnProperty.call(patch, 'unit_rate');

  if (hasQty) {
    const qty = Number(patch.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error('จำนวนชิ้นงานต้องมากกว่า 0');
    }
    updatePayload.quantity = qty;
  }

  if (hasRate) {
    const rate = Number(patch.unit_rate);
    if (!Number.isFinite(rate) || rate < 0) {
      throw new Error('ค่าตอบแทนต่อหน่วยต้องไม่ติดลบ');
    }
    updatePayload.unit_rate = rate;
  }

  if (hasQty || hasRate) {
    let existing = null;
    try {
      if (db?.work_assignments) {
        existing = await db.work_assignments.get(cleanId);
      }
    } catch {
      existing = null;
    }
    const finalQty = hasQty ? updatePayload.quantity : Number(existing?.quantity || 1);
    const finalRate = hasRate ? updatePayload.unit_rate : Number(existing?.unit_rate || 0);
    updatePayload.total_amount = Math.round(finalQty * finalRate * 100) / 100;
  }

  try {
    const { data, error } = await supabase
      .from('work_assignments')
      .update(updatePayload)
      .eq('id', cleanId)
      .select(WORK_ASSIGNMENT_DETAIL_COLUMNS)
      .single();

    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถบันทึกการแก้ไขงานได้ กรุณาลองใหม่'));
    }

    let prev = null;
    if (db?.work_assignments) {
      prev = await db.work_assignments.get(cleanId).catch(() => null);
      if (data) {
        await db.work_assignments.put(mergeWorkAssignmentRow(prev, data)).catch(() => {});
      }
    }

    const projectId = data?.project_id || prev?.project_id || null;
    if (projectId) {
      recentProjectWorkSyncMap.set(projectId, Date.now());
    }
    if (prev?.project_id && prev.project_id !== projectId) {
      recentProjectWorkSyncMap.set(prev.project_id, Date.now());
    }
    dispatchWorkHubUpdated({ action: 'update', id: cleanId, projectId, localOnly: true });
    broadcastWorkHubSync('work_assignments', {
      action: 'update',
      id: cleanId,
      projectId,
      localOnly: true
    });
    dispatchPayrollUpdated({ source: 'work_assignment', action: 'update', id: cleanId });
    return data;
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถบันทึกการแก้ไขงานได้ กรุณาลองใหม่'));
  }
}

/**
 * Deletes a work assignment from Supabase & Dexie and refreshes financial/payroll views.
 */
export async function deleteWorkAssignment(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) {
    throw new Error('ไม่พบรหัสงานที่ต้องการลบ');
  }

  try {
    const prev = db?.work_assignments
      ? await db.work_assignments.get(cleanId).catch(() => null)
      : null;
    const projectId = prev?.project_id || null;

    const { error } = await supabase.from('work_assignments').delete().eq('id', cleanId);
    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถลบงานได้ กรุณาลองใหม่อีกครั้ง'));
    }

    if (db?.work_assignments) {
      await db.work_assignments.delete(cleanId).catch(() => {});
    }

    if (projectId) {
      recentProjectWorkSyncMap.set(projectId, Date.now());
    }
    dispatchWorkHubUpdated({ action: 'delete', id: cleanId, projectId, localOnly: true });
    broadcastWorkHubSync('work_assignments', {
      action: 'delete',
      id: cleanId,
      projectId,
      localOnly: true
    });
    dispatchPayrollUpdated({ source: 'work_assignment', action: 'delete', id: cleanId });
    return { ok: true, id: cleanId };
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถลบงานได้ กรุณาลองใหม่อีกครั้ง'));
  }
}

/**
 * Atomically claims an open-pool work assignment via Postgres RPC `claim_work_assignment`.
 */
export async function claimWorkAssignment(assignmentId) {
  const cleanId = String(assignmentId || '').trim();
  if (!cleanId) {
    throw new Error('ไม่พบรหัสงานที่ต้องการกดรับ');
  }

  try {
    const { data, error } = await supabase.rpc('claim_work_assignment', {
      p_assignment_id: cleanId,
      p_source: 'web'
    });

    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถกดรับงานนี้ได้ กรุณาลองใหม่'));
    }

    if (data?.ok) {
      let projectId = data?.project_id || null;
      if (db?.work_assignments) {
        const prev = await db.work_assignments.get(cleanId).catch(() => null);
        projectId = data?.project_id || prev?.project_id || null;
        if (prev) {
          await db.work_assignments
            .put({ ...prev, status: data.status || 'in_progress', updated_at: new Date().toISOString() })
            .catch(() => {});
        }
      }
      if (projectId) {
        recentProjectWorkSyncMap.set(projectId, Date.now());
      }
      dispatchWorkHubUpdated({ action: 'claim', id: cleanId, projectId, localOnly: true });
      broadcastWorkHubSync('work_assignments', {
        action: 'claim',
        id: cleanId,
        projectId,
        localOnly: true
      });

      dispatchWorkNotification({
        eventType: 'claimed',
        assignmentId: cleanId
      }).catch(() => {});
    }

    return data;
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถกดรับงานนี้ได้ กรุณาลองใหม่'));
  }
}

/**
 * Executes a state machine transition via Postgres RPC `transition_work_assignment`.
 */
export async function transitionWorkAssignment({
  assignmentId,
  action,
  note = '',
  images = [],
  newAssignee = null
}) {
  const cleanId = String(assignmentId || '').trim();
  const cleanAction = String(action || '').trim().toLowerCase();
  if (!cleanId || !cleanAction) {
    throw new Error('ข้อมูลคำสั่งเปลี่ยนสถานะงานไม่ครบถ้วน');
  }

  try {
    const { data, error } = await supabase.rpc('transition_work_assignment', {
      p_assignment_id: cleanId,
      p_action: cleanAction,
      p_note: String(note || ''),
      p_images: Array.isArray(images) ? images : [],
      p_new_assignee: newAssignee ? String(newAssignee).trim() : null,
      p_source: 'web'
    });

    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถอัปเดตสถานะงานได้ กรุณาลองใหม่'));
    }

    let projectId = data?.project_id || null;
    if (db?.work_assignments) {
      const prev = await db.work_assignments.get(cleanId).catch(() => null);
      projectId = data?.project_id || prev?.project_id || null;
      if (prev && data?.to_status) {
        await db.work_assignments
          .put({
            ...prev,
            status: data.to_status,
            effective_amount: data.effective_amount ?? prev.effective_amount,
            payout_status: data.payout_status ?? prev.payout_status,
            assignee_staff_id:
              cleanAction === 'reassign'
                ? newAssignee
                : cleanAction === 'reopen'
                  ? null
                  : prev.assignee_staff_id,
            updated_at: new Date().toISOString()
          })
          .catch(() => {});
      }
    }

    if (projectId) {
      recentProjectWorkSyncMap.set(projectId, Date.now());
    }
    dispatchWorkHubUpdated({
      action: cleanAction,
      id: cleanId,
      projectId,
      toStatus: data?.to_status,
      localOnly: true
    });
    broadcastWorkHubSync('work_assignments', {
      action: cleanAction,
      id: cleanId,
      projectId,
      toStatus: data?.to_status,
      localOnly: true
    });
    dispatchPayrollUpdated({ source: 'work_assignment', action: cleanAction, id: cleanId });

    const eventType = ACTION_TO_NOTIFICATION_EVENT[cleanAction];
    if (eventType) {
      dispatchWorkNotification({
        eventType,
        assignmentId: cleanId,
        note: String(note || ''),
        newAssignee: newAssignee || null
      }).catch(() => {});
    }

    return data;
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถอัปเดตสถานะงานได้ กรุณาลองใหม่'));
  }
}

/**
 * Fetches unread / actionable badge counters via `get_work_unread_badge_count`.
 * Always resolves safely to zero counters if RPC is unavailable.
 */
export async function getWorkUnreadBadgeCount() {
  try {
    const { data, error } = await supabase.rpc('get_work_unread_badge_count');
    if (error || !data || typeof data !== 'object') {
      return { ...EMPTY_BADGE_COUNTS };
    }
    return {
      unread_count: Number(data.unread_count || 0),
      open_pool_count: Number(data.open_pool_count || 0),
      pending_review_count: Number(data.pending_review_count || 0),
      rejected_count: Number(data.rejected_count || 0),
      revision_count: Number(data.revision_count || 0),
      new_assigned_count: Number(data.new_assigned_count || 0)
    };
  } catch {
    return { ...EMPTY_BADGE_COUNTS };
  }
}

/**
 * Marks an assignment as read on the server & updates local Dexie read receipt.
 */
export async function markWorkAssignmentRead(assignmentId, staffId = '') {
  const cleanId = String(assignmentId || '').trim();
  if (!cleanId) return;

  try {
    const { error } = await supabase.rpc('mark_work_assignment_read', {
      p_assignment_id: cleanId
    });
    if (error && !isMissingResourceError(error)) {
      console.warn('[workAssignmentService] markWorkAssignmentRead warning:', error);
    }

    const nowIso = new Date().toISOString();
    let seenAt = nowIso;

    if (db?.work_assignments) {
      const prev = await db.work_assignments.get(cleanId).catch(() => null);
      if (prev) {
        seenAt = prev.updated_at || nowIso;
        await db.work_assignments.put({ ...prev, is_unread: false }).catch(() => {});
      }
    }

    if (db?.work_assignment_reads && staffId) {
      await db.work_assignment_reads
        .put({
          staff_id: String(staffId).trim(),
          assignment_id: cleanId,
          last_seen_updated_at: seenAt
        })
        .catch(() => {});
    }

    dispatchWorkHubUpdated({ action: 'read', id: cleanId });
  } catch (err) {
    if (!isMissingResourceError(err)) {
      console.warn('[workAssignmentService] markWorkAssignmentRead error:', err);
    }
  }
}

/**
 * Non-blocking notification trigger to `/api/notifications/dispatch`.
 * Swallows network/HTTP failures with console.warn so UX is never interrupted.
 */
export async function dispatchWorkNotification(payload) {
  try {
    const token = await getAccessToken();
    const headers = { 'Content-Type': 'application/json' };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch('/api/notifications/dispatch', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload || {})
    });

    if (!response.ok) {
      console.warn('[workAssignmentService] notification dispatch status:', response.status);
      return null;
    }
    return await response.json().catch(() => ({ ok: true }));
  } catch (err) {
    console.warn('[workAssignmentService] notification dispatch skipped:', err?.message || err);
    return null;
  }
}

/**
 * Subscribes to live Supabase Realtime updates for work_assignments, tutorials,
 * products, and work_assignment_reads, plus cross-tab BroadcastChannel sync (0 bytes egress).
 */
export function subscribeWorkHubRealtime(onChange) {
  let debounceTimer = null;

  const scheduleOnChange = (payload) => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      if (typeof onChange === 'function') {
        try {
          onChange(payload);
        } catch (err) {
          console.warn('[workAssignmentService] realtime callback error:', err);
        }
      }
    }, 300);
  };

  const handleWorkAssignmentRealtime = async (payload) => {
    try {
      const eventType = payload?.eventType;
      if ((eventType === 'INSERT' || eventType === 'UPDATE') && payload?.new?.id) {
        const incoming = payload.new;
        let projectId = incoming.project_id || null;
        if (db?.work_assignments) {
          const prev = await db.work_assignments.get(incoming.id).catch(() => null);
          projectId = incoming.project_id || prev?.project_id || null;
          await db.work_assignments.put(mergeWorkAssignmentRow(prev, incoming)).catch(() => {});
        }
        if (projectId) {
          recentProjectWorkSyncMap.set(projectId, Date.now());
        }
        dispatchWorkHubUpdated({
          source: 'realtime',
          localOnly: true,
          table: 'work_assignments',
          action: eventType,
          id: incoming.id,
          projectId
        });
        dispatchPayrollUpdated({
          source: 'work_assignment_realtime',
          action: eventType,
          id: incoming.id
        });
        broadcastWorkHubSync('work_assignments', {
          action: eventType,
          id: incoming.id,
          projectId,
          localOnly: true
        });
        scheduleOnChange(payload);
        return;
      }

      if (eventType === 'DELETE' && payload?.old?.id) {
        const deletedId = payload.old.id;
        let projectId = payload.old.project_id || null;
        if (db?.work_assignments) {
          const prev = await db.work_assignments.get(deletedId).catch(() => null);
          projectId = projectId || prev?.project_id || null;
          await db.work_assignments.delete(deletedId).catch(() => {});
        }
        if (projectId) {
          recentProjectWorkSyncMap.set(projectId, Date.now());
        }
        dispatchWorkHubUpdated({
          source: 'realtime',
          localOnly: true,
          table: 'work_assignments',
          action: 'DELETE',
          id: deletedId,
          projectId
        });
        dispatchPayrollUpdated({
          source: 'work_assignment_realtime',
          action: 'DELETE',
          id: deletedId
        });
        broadcastWorkHubSync('work_assignments', {
          action: 'DELETE',
          id: deletedId,
          projectId,
          localOnly: true
        });
        scheduleOnChange(payload);
      }
    } catch (err) {
      console.warn('[workAssignmentService] realtime work_assignments error:', err);
    }
  };

  const handleTutorialRealtime = async (payload) => {
    try {
      await applyTutorialRealtimePayload(payload);
      scheduleOnChange(payload);
    } catch (err) {
      console.warn('[workAssignmentService] realtime tutorials error:', err);
    }
  };

  const handleProductRealtime = async (payload) => {
    try {
      await applyProductRealtimePayload(payload);
    } catch (err) {
      console.warn('[workAssignmentService] realtime products error:', err);
    }
  };

  const handleReadReceiptRealtime = (payload) => {
    scheduleOnChange(payload);
  };

  let channel = null;
  if (supabase && typeof supabase.channel === 'function') {
    try {
      channel = supabase
        .channel('realtime-work-hub-channel')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'work_assignments' },
          handleWorkAssignmentRealtime
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'tutorials' },
          handleTutorialRealtime
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'products' },
          handleProductRealtime
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'work_assignment_reads' },
          handleReadReceiptRealtime
        )
        .subscribe();
    } catch (err) {
      console.warn('[workAssignmentService] realtime subscribe warning:', err);
      channel = null;
    }
  }

  const unsubscribeBroadcast = subscribeWorkHubBroadcast((msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.channel === 'products') {
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(
          new CustomEvent('f2u_products_updated', {
            detail: { ...msg, localOnly: true, source: 'broadcast_channel' }
          })
        );
      }
      return;
    }
    if (msg.channel === 'tutorials') {
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(
          new CustomEvent('f2u_tutorials_updated', {
            detail: { ...msg, localOnly: true, source: 'broadcast_channel' }
          })
        );
      }
      return;
    }
    if (msg.channel === 'work_assignments') {
      dispatchWorkHubUpdated({ ...msg, localOnly: true, source: 'broadcast_channel' });
      scheduleOnChange({ source: 'broadcast_channel', table: 'work_assignments', ...msg });
    }
  });

  return () => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (typeof unsubscribeBroadcast === 'function') {
      try {
        unsubscribeBroadcast();
      } catch {
        // Ignore cleanup errors
      }
    }
    if (channel && supabase) {
      try {
        if (typeof supabase.removeChannel === 'function') {
          supabase.removeChannel(channel);
        } else if (typeof channel.unsubscribe === 'function') {
          channel.unsubscribe();
        }
      } catch {
        // Ignore cleanup errors
      }
    }
  };
}

// =============================================================================
// ADMIN-ONLY NOTIFICATION SETTINGS (STRICTLY REMOTE — ZERO CLIENT CACHING)
// =============================================================================

export async function fetchLineBots() {
  try {
    const { data, error } = await supabase
      .from('line_bots')
      .select(LINE_BOT_COLUMNS)
      .order('created_at', { ascending: false });

    if (error) {
      if (isMissingResourceError(error)) return [];
      throw new Error(sanitizeUserError(error, 'ไม่สามารถโหลดรายการ LINE Bot ได้'));
    }
    return Array.isArray(data) ? data : [];
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถโหลดรายการ LINE Bot ได้'));
  }
}

export async function saveLineBot(payload) {
  const parsed = lineBotFormSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error(formatZodIssues(parsed.error, 'ข้อมูลการตั้งค่า LINE Bot ไม่ถูกต้อง'));
  }

  const valid = parsed.data;
  const record = {
    name: valid.name,
    line_official_id: valid.line_official_id,
    qr_image_url: valid.qr_image_url,
    qr_drive_file_id: valid.qr_drive_file_id,
    channel_access_token: valid.channel_access_token,
    channel_secret: valid.channel_secret,
    routing_mode: valid.routing_mode,
    linked_staff_id: valid.linked_staff_id || null,
    monthly_push_limit: valid.monthly_push_limit,
    is_active: valid.is_active,
    updated_at: new Date().toISOString()
  };

  if (valid.push_events) {
    record.push_events = valid.push_events;
  }

  try {
    const query = payload?.id
      ? supabase
          .from('line_bots')
          .update(record)
          .eq('id', String(payload.id).trim())
          .select(LINE_BOT_COLUMNS)
          .single()
      : supabase.from('line_bots').insert(record).select(LINE_BOT_COLUMNS).single();

    const { data, error } = await query;
    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถบันทึกการตั้งค่า LINE Bot ได้'));
    }
    return data;
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถบันทึกการตั้งค่า LINE Bot ได้'));
  }
}

export async function deleteLineBot(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('ไม่พบรหัส LINE Bot ที่ต้องการลบ');

  try {
    const { error } = await supabase.from('line_bots').delete().eq('id', cleanId);
    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถลบ LINE Bot ได้'));
    }
    return { ok: true, id: cleanId };
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถลบ LINE Bot ได้'));
  }
}

export async function fetchStaffLineBindings(botId = null) {
  try {
    let query = supabase
      .from('staff_line_bindings')
      .select(STAFF_LINE_BINDING_COLUMNS)
      .order('linked_at', { ascending: false, nullsFirst: false });

    if (botId) {
      query = query.eq('bot_id', String(botId).trim());
    }

    const { data, error } = await query;
    if (error) {
      if (isMissingResourceError(error)) return [];
      throw new Error(sanitizeUserError(error, 'ไม่สามารถโหลดรายการเชื่อมต่อ LINE พนักงานได้'));
    }
    return Array.isArray(data) ? data : [];
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถโหลดรายการเชื่อมต่อ LINE พนักงานได้'));
  }
}

export async function generateStaffLineLinkCode({ staffId, botId }) {
  const cleanStaffId = String(staffId || '').trim();
  const cleanBotId = String(botId || '').trim();
  if (!cleanStaffId || !cleanBotId) {
    throw new Error('กรุณาเลือกพนักงานและ LINE Bot ก่อนสร้างรหัสเชื่อมต่อ');
  }

  const linkCode = generateLinkCode(6);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  try {
    const { data, error } = await supabase
      .from('staff_line_bindings')
      .upsert(
        {
          staff_id: cleanStaffId,
          bot_id: cleanBotId,
          link_code: linkCode,
          link_code_expires_at: expiresAt,
          is_active: true
        },
        { onConflict: 'staff_id,bot_id' }
      )
      .select(STAFF_LINE_BINDING_COLUMNS)
      .single();

    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถสร้างรหัสเชื่อมต่อ LINE ได้'));
    }
    return data;
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถสร้างรหัสเชื่อมต่อ LINE ได้'));
  }
}

export async function bindStaffLineUserId({ staffId, botId, lineUserId, displayName = '' } = {}) {
  const cleanStaffId = String(staffId || '').trim();
  const cleanBotId = String(botId || '').trim();
  const cleanLineUserId = String(lineUserId || '').trim();

  if (!cleanStaffId || !cleanBotId) {
    throw new Error('กรุณาเลือกพนักงานและ LINE Bot ก่อนผูกบัญชี');
  }

  if (!/^[UCR][A-Za-z0-9_-]{8,63}$/.test(cleanLineUserId)) {
    throw new Error(
      'รูปแบบ LINE User ID ไม่ถูกต้อง (ควรขึ้นต้นด้วย U เช่น U1234567890abcdef...)'
    );
  }

  try {
    const { data, error } = await supabase
      .from('staff_line_bindings')
      .upsert(
        {
          staff_id: cleanStaffId,
          bot_id: cleanBotId,
          line_user_id: cleanLineUserId,
          line_display_name: String(displayName || '').trim() || 'ผูกด้วย Chat ID',
          linked_at: new Date().toISOString(),
          link_code: null,
          link_code_expires_at: null,
          is_active: true
        },
        { onConflict: 'staff_id,bot_id' }
      )
      .select(STAFF_LINE_BINDING_COLUMNS)
      .single();

    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถผูกบัญชี LINE พนักงานได้'));
    }
    return data;
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถผูกบัญชี LINE พนักงานได้'));
  }
}

export async function unlinkStaffLineBinding(bindingId) {
  const cleanId = String(bindingId || '').trim();
  if (!cleanId) {
    throw new Error('ไม่พบรหัสการเชื่อมต่อ LINE ที่ต้องการยกเลิก');
  }

  try {
    const { error } = await supabase
      .from('staff_line_bindings')
      .delete()
      .eq('id', cleanId);

    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถยกเลิกการเชื่อมต่อ LINE ได้'));
    }
    return { ok: true, id: cleanId };
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถยกเลิกการเชื่อมต่อ LINE ได้'));
  }
}

export async function fetchDiscordWebhooks() {
  try {
    const { data, error } = await supabase
      .from('discord_webhooks')
      .select(DISCORD_WEBHOOK_COLUMNS)
      .order('created_at', { ascending: false });

    if (error) {
      if (isMissingResourceError(error)) return [];
      throw new Error(sanitizeUserError(error, 'ไม่สามารถโหลดรายการ Discord Webhook ได้'));
    }
    return Array.isArray(data) ? data : [];
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถโหลดรายการ Discord Webhook ได้'));
  }
}

export async function saveDiscordWebhook(payload) {
  const parsed = discordWebhookFormSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error(formatZodIssues(parsed.error, 'ข้อมูล Discord Webhook ไม่ถูกต้อง'));
  }

  const valid = parsed.data;
  const record = {
    name: valid.name,
    webhook_url: valid.webhook_url,
    is_active: valid.is_active,
    updated_at: new Date().toISOString()
  };

  if (valid.events) {
    record.events = valid.events;
  }

  try {
    const query = payload?.id
      ? supabase
          .from('discord_webhooks')
          .update(record)
          .eq('id', String(payload.id).trim())
          .select(DISCORD_WEBHOOK_COLUMNS)
          .single()
      : supabase.from('discord_webhooks').insert(record).select(DISCORD_WEBHOOK_COLUMNS).single();

    const { data, error } = await query;
    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถบันทึก Discord Webhook ได้'));
    }
    return data;
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถบันทึก Discord Webhook ได้'));
  }
}

export async function deleteDiscordWebhook(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('ไม่พบรหัส Discord Webhook ที่ต้องการลบ');

  try {
    const { error } = await supabase.from('discord_webhooks').delete().eq('id', cleanId);
    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถลบ Discord Webhook ได้'));
    }
    return { ok: true, id: cleanId };
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถลบ Discord Webhook ได้'));
  }
}

export async function sendTestNotification({ channel, botId, webhookId } = {}) {
  const eventType = channel === 'discord' ? 'test_discord' : 'test_line';
  try {
    const token = await getAccessToken();
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch('/api/notifications/dispatch', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        eventType,
        botId: botId || null,
        webhookId: webhookId || null
      })
    });

    const body = await response.json().catch(() => ({}));
    if (!response.ok || body?.ok === false) {
      throw new Error(
        sanitizeUserError(body?.error || body?.message, 'ส่งข้อความทดสอบไม่สำเร็จ กรุณาตรวจสอบการตั้งค่า')
      );
    }
    return body;
  } catch (err) {
    throw new Error(
      sanitizeUserError(err, 'ส่งข้อความทดสอบไม่สำเร็จ กรุณาตรวจสอบการตั้งค่า')
    );
  }
}

export async function triggerDiscordDailySummary() {
  try {
    const token = await getAccessToken();
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch('/api/notifications/discord-summary', {
      method: 'POST',
      headers,
      body: JSON.stringify({})
    });

    const body = await response.json().catch(() => ({}));
    if (!response.ok || body?.ok === false) {
      throw new Error(
        sanitizeUserError(body?.error || body?.message, 'ไม่สามารถส่งสรุปรายวันไปยัง Discord ได้')
      );
    }
    return body;
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถส่งสรุปรายวันไปยัง Discord ได้'));
  }
}
