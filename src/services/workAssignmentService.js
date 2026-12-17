import { supabase } from './supabaseClient.js';
import { db } from './db.js';
import {
  workAssignmentFormSchema,
  lineBotFormSchema,
  discordWebhookFormSchema
} from '../schemas/workHubSchema.js';
import {
  WORK_STATUS_ORDER,
  getScopedPeriodBounds,
  generateTaskCode,
  isSafeRemoteMediaUrl,
  buildWorkAssignmentEditSummary,
  isActiveAttendanceForDailyWage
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

const DAILY_WAGE_COLUMNS_SUFFIX = ',compensation_type,attendance_id,attendance_date';
let supportsDailyWageColumns = true;

function getListColumns() {
  return supportsDailyWageColumns
    ? WORK_ASSIGNMENT_LIST_COLUMNS + DAILY_WAGE_COLUMNS_SUFFIX
    : WORK_ASSIGNMENT_LIST_COLUMNS;
}

function getDetailColumns() {
  return supportsDailyWageColumns
    ? WORK_ASSIGNMENT_DETAIL_COLUMNS + DAILY_WAGE_COLUMNS_SUFFIX
    : WORK_ASSIGNMENT_DETAIL_COLUMNS;
}

function isMissingDailyWageColumnError(err) {
  if (!err) return false;
  if (err.code === '42703' || err.code === 'PGRST204') return true;
  const msg = `${err.message || ''} ${err.details || ''} ${err.hint || ''}`.toLowerCase();
  return (
    msg.includes('compensation_type') ||
    msg.includes('attendance_id') ||
    msg.includes('attendance_date')
  );
}

function stripDailyWageFields(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const copy = { ...obj };
  delete copy.compensation_type;
  delete copy.attendance_id;
  delete copy.attendance_date;
  return copy;
}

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

const PROJECT_THUMB_TTL_MS = 5 * 60 * 1000;
const projectThumbCache = new Map();
const actorStaffIdCache = new Map();

async function resolveCurrentActorStaffId(explicitActorStaffId = '') {
  const direct = String(explicitActorStaffId || '').trim();
  if (direct) return direct;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) return null;
    if (actorStaffIdCache.has(userId)) {
      return actorStaffIdCache.get(userId);
    }
    const { data, error } = await supabase.rpc('fn_current_staff_id', {
      p_auth_user_id: userId
    });
    if (!error && data) {
      const resolved = String(data).trim();
      if (resolved) {
        actorStaffIdCache.set(userId, resolved);
        return resolved;
      }
    }
    return null;
  } catch {
    return null;
  }
}

function pickSafeProjectImage(row) {
  if (!row || typeof row !== 'object') return '';
  const direct =
    isSafeRemoteMediaUrl(row.primary_image_url) || isSafeRemoteMediaUrl(row.image);
  if (direct) return direct;
  if (Array.isArray(row.images)) {
    for (const item of row.images) {
      const candidate = typeof item === 'string' ? item : item?.url;
      const safe = isSafeRemoteMediaUrl(candidate);
      if (safe) return safe;
    }
  }
  return '';
}

/**
 * Loads project cover thumbnails & names for up to 50 project IDs using a 5-min TTL cache,
 * Local-First Dexie lookup (0 egress), and a single bounded non-financial Supabase fallback.
 */
export async function loadProjectThumbnailsByIds(projectIds = []) {
  if (!Array.isArray(projectIds) || projectIds.length === 0) return {};

  const uniqueIds = [];
  const seen = new Set();
  for (const rawId of projectIds) {
    const id = String(rawId || '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    uniqueIds.push(id);
    if (uniqueIds.length >= 50) break;
  }

  if (uniqueIds.length === 0) return {};

  const now = Date.now();
  const result = {};
  const uncachedIds = [];

  for (const id of uniqueIds) {
    const cached = projectThumbCache.get(id);
    if (cached && now - cached.ts < PROJECT_THUMB_TTL_MS) {
      result[id] = { image: cached.image || '', name: cached.name || '' };
    } else {
      uncachedIds.push(id);
    }
  }

  if (uncachedIds.length === 0) return result;

  const stillMissingIds = [];
  const dexieNameById = new Map();

  try {
    if (db?.projects && typeof db.projects.bulkGet === 'function') {
      const localRows = await db.projects.bulkGet(uncachedIds);
      for (let i = 0; i < uncachedIds.length; i += 1) {
        const id = uncachedIds[i];
        const row = localRows?.[i];
        const name = String(row?.name || row?.project || '').trim();
        if (name) dexieNameById.set(id, name);
        const image = pickSafeProjectImage(row);
        if (image) {
          const entry = { image, name, ts: now };
          projectThumbCache.set(id, entry);
          result[id] = { image, name };
        } else {
          stillMissingIds.push(id);
        }
      }
    } else {
      stillMissingIds.push(...uncachedIds);
    }
  } catch {
    stillMissingIds.length = 0;
    stillMissingIds.push(...uncachedIds);
  }

  if (stillMissingIds.length === 0) return result;

  try {
    const { data, error } = await supabase
      .from('projects')
      .select('id,name,primary_image_url,images')
      .in('id', stillMissingIds);

    if (error) {
      for (const id of stillMissingIds) {
        const name = dexieNameById.get(id) || '';
        result[id] = { image: '', name };
      }
      return result;
    }

    const fetchedTs = Date.now();
    const returnedIds = new Set();

    for (const row of Array.isArray(data) ? data : []) {
      const id = String(row?.id || '').trim();
      if (!id) continue;
      returnedIds.add(id);
      const image = pickSafeProjectImage(row);
      const name = String(row?.name || dexieNameById.get(id) || '').trim();
      projectThumbCache.set(id, { image, name, ts: fetchedTs });
      result[id] = { image, name };
    }

    for (const id of stillMissingIds) {
      if (returnedIds.has(id)) continue;
      const name = dexieNameById.get(id) || '';
      projectThumbCache.set(id, { image: '', name, ts: fetchedTs });
      result[id] = { image: '', name };
    }
  } catch {
    for (const id of stillMissingIds) {
      if (!result[id]) {
        result[id] = { image: '', name: dexieNameById.get(id) || '' };
      }
    }
  }

  return result;
}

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

async function invokeEdgeFunction(fnName, body = {}) {
  const { data, error } = await supabase.functions.invoke(fnName, { body });
  if (error) {
    let detail = null;
    try {
      if (typeof error?.context?.json === 'function') {
        detail = await error.context.json();
      }
    } catch {
      // Ignore non-JSON error context
    }
    const msg =
      detail?.error ||
      detail?.message ||
      data?.error ||
      data?.message ||
      error?.message ||
      'Function request failed';
    throw new Error(msg);
  }
  if (data?.ok === false) {
    throw new Error(data.error || data.message || 'Function request failed');
  }
  return data || { ok: true };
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
    let [taskRes, logsRes] = await Promise.all([
      supabase
        .from('work_assignments')
        .select(getDetailColumns())
        .eq('id', cleanId)
        .maybeSingle(),
      supabase
        .from('work_assignment_logs')
        .select(WORK_ASSIGNMENT_LOG_COLUMNS)
        .eq('assignment_id', cleanId)
        .order('created_at', { ascending: false })
        .limit(100)
    ]);

    if (taskRes.error && supportsDailyWageColumns && isMissingDailyWageColumnError(taskRes.error)) {
      supportsDailyWageColumns = false;
      taskRes = await supabase
        .from('work_assignments')
        .select(WORK_ASSIGNMENT_DETAIL_COLUMNS)
        .eq('id', cleanId)
        .maybeSingle();
    }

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
    let { data, error } = await supabase
      .from('work_assignments')
      .select(getListColumns())
      .eq('project_id', cleanProjectId)
      .eq('is_voided', false)
      .order('assigned_date', { ascending: true })
      .order('created_at', { ascending: false })
      .limit(200);

    if (error && supportsDailyWageColumns && isMissingDailyWageColumnError(error)) {
      supportsDailyWageColumns = false;
      ({ data, error } = await supabase
        .from('work_assignments')
        .select(WORK_ASSIGNMENT_LIST_COLUMNS)
        .eq('project_id', cleanProjectId)
        .eq('is_voided', false)
        .order('assigned_date', { ascending: true })
        .order('created_at', { ascending: false })
        .limit(200));
    }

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
  const isHoldForAssign = Boolean(
    !valid.assignee_staff_id && (input?.hold_for_assign === true || input?.status === 'assigned')
  );
  const status = valid.assignee_staff_id ? 'assigned' : isHoldForAssign ? 'assigned' : 'open';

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

  let compensationType = input?.compensation_type === 'daily_wage' ? 'daily_wage' : 'piece_rate';
  let attendanceId = input?.attendance_id ? String(input.attendance_id).trim() : null;
  let attendanceDate = input?.attendance_date ? String(input.attendance_date).slice(0, 10) : null;

  if (
    compensationType === 'piece_rate' &&
    Number(valid.unit_rate) === 0 &&
    valid.assignee_staff_id &&
    valid.assigned_date &&
    !attendanceId
  ) {
    try {
      if (db?.staff_attendance) {
        const att = await db.staff_attendance
          .where('[staff_id+work_date]')
          .equals([String(valid.assignee_staff_id).trim(), String(valid.assigned_date).slice(0, 10)])
          .first();
        if (att && isActiveAttendanceForDailyWage(att)) {
          compensationType = 'daily_wage';
          attendanceId = att.id || null;
          attendanceDate = String(att.work_date).slice(0, 10);
        }
      }
    } catch {
      // Ignore local attendance lookup error
    }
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
    unit_rate: compensationType === 'daily_wage' ? 0 : valid.unit_rate,
    total_amount: compensationType === 'daily_wage' ? 0 : totalAmount,
    status
  };

  if (supportsDailyWageColumns) {
    record.compensation_type = compensationType;
    record.attendance_id = attendanceId;
    record.attendance_date = attendanceDate;
  }

  if (input?.created_by) {
    record.created_by = String(input.created_by).trim();
  }

  try {
    let { data, error } = await supabase
      .from('work_assignments')
      .insert(record)
      .select(getDetailColumns())
      .single();

    if (error && supportsDailyWageColumns && isMissingDailyWageColumnError(error)) {
      supportsDailyWageColumns = false;
      ({ data, error } = await supabase
        .from('work_assignments')
        .insert(stripDailyWageFields(record))
        .select(WORK_ASSIGNMENT_DETAIL_COLUMNS)
        .single());
    }

    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถสร้างใบมอบหมายงานได้ กรุณาลองใหม่'));
    }

    const savedData = data
      ? {
          ...data,
          compensation_type: data.compensation_type || compensationType,
          attendance_id: data.attendance_id ?? attendanceId,
          attendance_date: data.attendance_date ?? attendanceDate
        }
      : data;

    if (savedData && db?.work_assignments) {
      await db.work_assignments.put(savedData).catch(() => {});
    }

    const projectId = savedData?.project_id || record.project_id || null;
    if (projectId) {
      recentProjectWorkSyncMap.set(projectId, Date.now());
    }
    dispatchWorkHubUpdated({ action: 'create', id: savedData?.id, projectId, localOnly: true });
    broadcastWorkHubSync('work_assignments', {
      action: 'create',
      id: savedData?.id,
      projectId,
      localOnly: true
    });
    dispatchPayrollUpdated({ source: 'work_assignment', action: 'create', id: savedData?.id });

    // Non-blocking notification dispatch (suppressed for held-for-assign drafts)
    if (!isHoldForAssign) {
      dispatchWorkNotification({
        eventType: savedData?.assignee_staff_id ? 'new_assigned' : 'new_open',
        assignmentId: savedData?.id,
        projectId: savedData?.project_id,
        assigneeStaffId: savedData?.assignee_staff_id || null
      }).catch(() => {});
    }

    return savedData;
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถสร้างใบมอบหมายงานได้ กรุณาลองใหม่'));
  }
}

/**
 * Updates editable fields on an existing work assignment and records an audit log entry.
 */
export async function updateWorkAssignment(id, patch = {}, options = {}) {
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

  let prev = null;
  try {
    if (db?.work_assignments) {
      prev = await db.work_assignments.get(cleanId);
    }
  } catch {
    prev = null;
  }

  const prevRow = options?.prevRow || prev || null;

  if (
    Object.prototype.hasOwnProperty.call(patch, 'status') &&
    patch.status !== undefined &&
    patch.status !== null &&
    String(patch.status).trim() !== ''
  ) {
    const nextStatus = String(patch.status).trim();
    if (!WORK_STATUS_ORDER.includes(nextStatus)) {
      throw new Error('สถานะงานไม่ถูกต้อง');
    }
    updatePayload.status = nextStatus;

    if (nextStatus === 'paid') {
      updatePayload.payout_status = 'paid';
      updatePayload.paid_at = prevRow?.paid_at || updatePayload.updated_at;
    } else if (nextStatus === 'waiting_payout') {
      updatePayload.payout_status = 'ready';
      updatePayload.paid_at = null;
      updatePayload.settlement_id = null;
    } else {
      updatePayload.payout_status = 'unpaid';
      updatePayload.paid_at = null;
      updatePayload.settlement_id = null;
    }

    if (nextStatus === 'open') {
      if (
        !Object.prototype.hasOwnProperty.call(patch, 'assignee_staff_id') ||
        !String(patch.assignee_staff_id || '').trim()
      ) {
        updatePayload.assignee_staff_id = null;
      }
    }

    if (nextStatus !== 'rejected' && prevRow?.status === 'rejected') {
      updatePayload.rejection_reason = '';
    }
  }

  if (patch.hold_for_assign === true && !String(patch.assignee_staff_id || '').trim()) {
    updatePayload.status = 'assigned';
    updatePayload.assignee_staff_id = null;
    if (prevRow?.status === 'paid' || prevRow?.status === 'waiting_payout') {
      updatePayload.payout_status = 'unpaid';
      updatePayload.paid_at = null;
      updatePayload.settlement_id = null;
    }
    if (prevRow?.status === 'rejected') {
      updatePayload.rejection_reason = '';
    }
  }

  if (hasQty || hasRate) {
    const finalQty = hasQty ? updatePayload.quantity : Number(prevRow?.quantity || 1);
    const finalRate = hasRate ? updatePayload.unit_rate : Number(prevRow?.unit_rate || 0);
    updatePayload.total_amount = Math.round(finalQty * finalRate * 100) / 100;
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'compensation_type')) {
    const nextComp = patch.compensation_type === 'daily_wage' ? 'daily_wage' : 'piece_rate';
    updatePayload.compensation_type = nextComp;
    if (nextComp === 'daily_wage') {
      updatePayload.unit_rate = 0;
      updatePayload.total_amount = 0;
    } else {
      updatePayload.attendance_id = null;
      updatePayload.attendance_date = null;
    }
  }

  if (
    Object.prototype.hasOwnProperty.call(patch, 'attendance_id') &&
    updatePayload.compensation_type !== 'piece_rate'
  ) {
    updatePayload.attendance_id = patch.attendance_id ? String(patch.attendance_id).trim() : null;
  }

  if (
    Object.prototype.hasOwnProperty.call(patch, 'attendance_date') &&
    updatePayload.compensation_type !== 'piece_rate'
  ) {
    updatePayload.attendance_date = patch.attendance_date
      ? String(patch.attendance_date).slice(0, 10)
      : null;
  }

  try {
    const payloadToSend = supportsDailyWageColumns
      ? updatePayload
      : stripDailyWageFields(updatePayload);
    const selectColumns = supportsDailyWageColumns
      ? getDetailColumns()
      : WORK_ASSIGNMENT_DETAIL_COLUMNS;

    let { data, error } = await supabase
      .from('work_assignments')
      .update(payloadToSend)
      .eq('id', cleanId)
      .select(selectColumns)
      .single();

    if (error && supportsDailyWageColumns && isMissingDailyWageColumnError(error)) {
      supportsDailyWageColumns = false;
      ({ data, error } = await supabase
        .from('work_assignments')
        .update(stripDailyWageFields(updatePayload))
        .eq('id', cleanId)
        .select(WORK_ASSIGNMENT_DETAIL_COLUMNS)
        .single());
    }

    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถบันทึกการแก้ไขงานได้ กรุณาลองใหม่'));
    }

    const savedData = data
      ? {
          ...data,
          compensation_type:
            data.compensation_type ??
            updatePayload.compensation_type ??
            prevRow?.compensation_type ??
            'piece_rate',
          attendance_id:
            data.attendance_id !== undefined
              ? data.attendance_id
              : Object.prototype.hasOwnProperty.call(updatePayload, 'attendance_id')
                ? updatePayload.attendance_id
                : prevRow?.attendance_id ?? null,
          attendance_date:
            data.attendance_date !== undefined
              ? data.attendance_date
              : Object.prototype.hasOwnProperty.call(updatePayload, 'attendance_date')
                ? updatePayload.attendance_date
                : prevRow?.attendance_date ?? null
        }
      : data;

    try {
      const actorStaffId = await resolveCurrentActorStaffId(options?.actorStaffId);
      const explicitNote = String(options?.note || '').trim();
      const logNote =
        explicitNote ||
        buildWorkAssignmentEditSummary(prevRow, updatePayload, {
          staffNameById: options?.staffNameById || {},
          tutorialTitleById: options?.tutorialTitleById || {}
        });
      const changedFields = Object.keys(updatePayload).filter((k) => k !== 'updated_at');
      const logMeta = { changed_fields: changedFields };
      if (options?.actorName && String(options.actorName).trim()) {
        logMeta.actor_name = String(options.actorName).trim();
      }
      const { error: logErr } = await supabase.from('work_assignment_logs').insert({
        assignment_id: cleanId,
        actor_staff_id: actorStaffId || null,
        actor_source: options?.actorSource || 'web',
        action: options?.action || 'update',
        from_status: prevRow?.status || null,
        to_status: savedData?.status || prevRow?.status || null,
        note: logNote,
        meta: logMeta
      });
      if (logErr) {
        console.warn('[workAssignmentService] audit log insert warning:', logErr);
      }
    } catch (logCatchErr) {
      console.warn('[workAssignmentService] audit log insert error:', logCatchErr);
    }

    if (db?.work_assignments && savedData) {
      await db.work_assignments.put(mergeWorkAssignmentRow(prev, savedData)).catch(() => {});
    }

    const projectId = savedData?.project_id || prevRow?.project_id || null;
    if (projectId) {
      recentProjectWorkSyncMap.set(projectId, Date.now());
    }
    if (prevRow?.project_id && prevRow.project_id !== projectId) {
      recentProjectWorkSyncMap.set(prevRow.project_id, Date.now());
    }
    dispatchWorkHubUpdated({ action: 'update', id: cleanId, projectId, localOnly: true });
    broadcastWorkHubSync('work_assignments', {
      action: 'update',
      id: cleanId,
      projectId,
      localOnly: true
    });
    dispatchPayrollUpdated({ source: 'work_assignment', action: 'update', id: cleanId });

    if (Object.prototype.hasOwnProperty.call(patch, 'assignee_staff_id')) {
      const nextAssignee = String(patch.assignee_staff_id || '').trim();
      const prevAssignee = String(prevRow?.assignee_staff_id || '').trim();
      if (nextAssignee && nextAssignee !== prevAssignee) {
        dispatchWorkNotification({
          eventType: 'new_assigned',
          assignmentId: cleanId,
          projectId,
          assigneeStaffId: nextAssignee
        }).catch(() => {});
      }
    }

    const wasHeldDraft =
      prevRow?.status === 'assigned' && !String(prevRow?.assignee_staff_id || '').trim();
    const isNowOpenPool =
      savedData?.status === 'open' && !String(savedData?.assignee_staff_id || '').trim();
    if (wasHeldDraft && isNowOpenPool) {
      dispatchWorkNotification({
        eventType: 'new_open',
        assignmentId: cleanId,
        projectId,
        assigneeStaffId: null
      }).catch(() => {});
    }

    return savedData;
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถบันทึกการแก้ไขงานได้ กรุณาลองใหม่'));
  }
}

/**
 * Automatically links eligible zero-rate piece-rate tasks to an active daily-wage attendance record
 * (both locally in Dexie and best-effort remotely on Supabase).
 */
export async function autoMatchDailyWageTasksForAttendance(attendanceRecord) {
  if (!isActiveAttendanceForDailyWage(attendanceRecord)) {
    return { matchedCount: 0 };
  }

  const staffId = String(attendanceRecord.staff_id || '').trim();
  const workDate = String(attendanceRecord.work_date || '').slice(0, 10);
  if (!staffId || !workDate) {
    return { matchedCount: 0 };
  }

  let localMatchedCount = 0;
  try {
    if (db?.work_assignments) {
      const staffTasks = await db.work_assignments
        .where('assignee_staff_id')
        .equals(staffId)
        .toArray();
      const matchedLocal = staffTasks.filter(
        (row) =>
          String(row?.assignee_staff_id || '').trim() === staffId &&
          String(row?.assigned_date || '').slice(0, 10) === workDate &&
          Number(row?.unit_rate || 0) === 0 &&
          row?.compensation_type !== 'daily_wage' &&
          !row?.attendance_id &&
          !row?.is_voided &&
          row?.status !== 'cancelled' &&
          row?.status !== 'rejected'
      );

      if (matchedLocal.length > 0) {
        const updatedRows = matchedLocal.map((row) => ({
          ...row,
          compensation_type: 'daily_wage',
          attendance_id: attendanceRecord.id || null,
          attendance_date: workDate
        }));
        await db.work_assignments.bulkPut(updatedRows).catch(() => {});
        localMatchedCount = updatedRows.length;
      }
    }
  } catch {
    // Ignore local Dexie lookup/write errors
  }

  let remoteMatchedCount = 0;
  if (supportsDailyWageColumns) {
    try {
      const { data: remoteUpdated, error: remoteError } = await supabase
        .from('work_assignments')
        .update({
          compensation_type: 'daily_wage',
          attendance_id: attendanceRecord.id || null,
          attendance_date: workDate
        })
        .eq('assignee_staff_id', staffId)
        .eq('assigned_date', workDate)
        .eq('unit_rate', 0)
        .eq('compensation_type', 'piece_rate')
        .is('attendance_id', null)
        .eq('is_voided', false)
        .neq('status', 'cancelled')
        .neq('status', 'rejected')
        .select('id');

      if (remoteError) {
        if (isMissingDailyWageColumnError(remoteError)) {
          supportsDailyWageColumns = false;
        }
      } else if (Array.isArray(remoteUpdated)) {
        remoteMatchedCount = remoteUpdated.length;
      }
    } catch {
      // Silently ignore RLS / missing-column / network errors
    }
  }

  const matchedCount = Math.max(localMatchedCount, remoteMatchedCount);
  if (matchedCount > 0) {
    dispatchWorkHubUpdated({ action: 'auto_daily_wage', localOnly: true });
    broadcastWorkHubSync('work_assignments', {
      action: 'auto_daily_wage',
      localOnly: true
    });
  }

  return { matchedCount };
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

function formatWorkTransitionError(err, fallback) {
  const raw = String(err?.message || err?.details || err?.hint || (typeof err === 'string' ? err : '')).trim();
  if (/invalid transition from .+ via cancel/i.test(raw)) {
    return 'ไม่สามารถยกเลิกงานในสถานะปัจจุบันได้ (กรุณารีเฟรชเพื่อดูสถานะล่าสุด)';
  }
  if (/cannot cancel a paid or settled task/i.test(raw)) {
    return 'ไม่สามารถยกเลิกงานที่จ่ายเงินหรือปิดรอบจ่ายแล้วได้';
  }
  if (/invalid transition from/i.test(raw)) {
    return 'ไม่สามารถเปลี่ยนสถานะงานในขั้นตอนนี้ได้ (สถานะอาจถูกอัปเดตไปแล้ว กรุณารีเฟรช)';
  }
  if (/forbidden:|unauthorized:/i.test(raw)) {
    return 'คุณไม่มีสิทธิ์ดำเนินการในขั้นตอนนี้';
  }
  if (/work assignment not found/i.test(raw)) {
    return 'ไม่พบข้อมูลงานนี้ในระบบ';
  }
  return sanitizeUserError(err, fallback);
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

    let resolvedData = data;
    if (error) {
      const errorMsg = String(error.message || '');
      if (
        cleanAction === 'cancel' &&
        /invalid transition from (pending_review|waiting_payout) via cancel/i.test(errorMsg)
      ) {
        const fromStatusMatch =
          errorMsg.match(/invalid transition from (\w+) via cancel/i)?.[1] || 'waiting_payout';
        const nowIso = new Date().toISOString();
        const { data: fallbackRow, error: fallbackError } = await supabase
          .from('work_assignments')
          .update({
            status: 'cancelled',
            payout_status: 'unpaid',
            updated_at: nowIso
          })
          .eq('id', cleanId)
          .in('status', ['pending_review', 'waiting_payout'])
          .neq('payout_status', 'paid')
          .is('settlement_id', null)
          .select('id,project_id,status,effective_amount,payout_status')
          .maybeSingle();

        if (fallbackError) {
          throw new Error(formatWorkTransitionError(fallbackError, 'ไม่สามารถยกเลิกงานได้ กรุณาลองใหม่'));
        }
        if (!fallbackRow) {
          throw new Error('ไม่สามารถยกเลิกงานนี้ได้ เนื่องจากงานถูกจ่ายเงินแล้วหรือสถานะเปลี่ยนแปลงไปแล้ว');
        }

        try {
          await supabase.from('work_assignment_logs').insert({
            assignment_id: cleanId,
            actor_source: 'web',
            action: 'cancel',
            from_status: fromStatusMatch,
            to_status: 'cancelled',
            note: String(note || ''),
            meta: {}
          });
        } catch {
          // Best-effort non-blocking audit log insert
        }

        resolvedData = {
          ok: true,
          id: cleanId,
          project_id: fallbackRow.project_id,
          from_status: fromStatusMatch,
          to_status: fallbackRow.status || 'cancelled',
          effective_amount: fallbackRow.effective_amount ?? 0,
          payout_status: fallbackRow.payout_status || 'unpaid'
        };
      } else {
        throw new Error(formatWorkTransitionError(error, 'ไม่สามารถอัปเดตสถานะงานได้ กรุณาลองใหม่'));
      }
    }

    let projectId = resolvedData?.project_id || null;
    if (db?.work_assignments) {
      const prev = await db.work_assignments.get(cleanId).catch(() => null);
      projectId = resolvedData?.project_id || prev?.project_id || null;
      if (prev && resolvedData?.to_status) {
        await db.work_assignments
          .put({
            ...prev,
            status: resolvedData.to_status,
            effective_amount: resolvedData.effective_amount ?? prev.effective_amount,
            payout_status: resolvedData.payout_status ?? prev.payout_status,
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
      toStatus: resolvedData?.to_status,
      localOnly: true
    });
    broadcastWorkHubSync('work_assignments', {
      action: cleanAction,
      id: cleanId,
      projectId,
      toStatus: resolvedData?.to_status,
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

    return resolvedData;
  } catch (err) {
    throw new Error(formatWorkTransitionError(err, 'ไม่สามารถอัปเดตสถานะงานได้ กรุณาลองใหม่'));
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

    dispatchWorkHubUpdated({ action: 'read', id: cleanId, localOnly: true });
  } catch (err) {
    if (!isMissingResourceError(err)) {
      console.warn('[workAssignmentService] markWorkAssignmentRead error:', err);
    }
  }
}

/**
 * Non-blocking notification trigger to Supabase Edge Function `notifications-dispatch`.
 * Swallows network/HTTP failures with console.warn so UX is never interrupted.
 */
export async function dispatchWorkNotification(payload) {
  try {
    const { data, error } = await supabase.functions.invoke('notifications-dispatch', {
      body: payload || {}
    });

    if (error) {
      console.warn('[workAssignmentService] notification dispatch warning:', error?.message || error);
      return null;
    }
    return data || { ok: true };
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

function extractLineUserId(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const embedded = /\b([UCR][0-9a-fA-F]{32})\b/.exec(trimmed);
  if (embedded) return embedded[1];
  return /^[UCR][A-Za-z0-9_-]{8,63}$/.test(trimmed) ? trimmed : '';
}

export async function bindStaffLineUserId({ staffId, botId, lineUserId, displayName = '' } = {}) {
  const cleanStaffId = String(staffId || '').trim();
  const cleanBotId = String(botId || '').trim();
  const cleanLineUserId = extractLineUserId(lineUserId);

  if (!cleanStaffId || !cleanBotId) {
    throw new Error('กรุณาเลือกพนักงานและ LINE Bot ก่อนผูกบัญชี');
  }

  if (!cleanLineUserId) {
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
    return await invokeEdgeFunction('notifications-dispatch', {
      eventType,
      botId: botId || null,
      webhookId: webhookId || null
    });
  } catch (err) {
    throw new Error(
      sanitizeUserError(err, 'ส่งข้อความทดสอบไม่สำเร็จ กรุณาตรวจสอบการตั้งค่า')
    );
  }
}

export async function triggerDiscordDailySummary() {
  try {
    return await invokeEdgeFunction('discord-summary', {});
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถส่งสรุปรายวันไปยัง Discord ได้'));
  }
}

export async function syncLineBotQuotas(botId = null) {
  try {
    const res = await invokeEdgeFunction('notifications-dispatch', {
      eventType: 'sync_line_quota',
      botId: botId || null
    });
    return {
      ok: true,
      quotas: Array.isArray(res?.quotas) ? res.quotas : []
    };
  } catch {
    return { ok: false, quotas: [] };
  }
}
