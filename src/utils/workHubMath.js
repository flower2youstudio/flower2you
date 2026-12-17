/**
 * Pure domain math, status metadata, scoped date bounds, and deadline helpers
 * for the Work Hub & Piecework Assignment system.
 *
 * Strictly supports ONLY 'day' | 'week' | 'month' time scopes for Zero-Egress compliance.
 */

const ALLOWED_TIME_SCOPES = new Set(['day', 'week', 'month']);

const THAI_MONTHS_FULL = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม'
];

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.'
];

export const COMPENSATION_TYPES = {
  PIECE_RATE: 'piece_rate',
  DAILY_WAGE: 'daily_wage'
};

const ACTIVE_ATTENDANCE_STATUSES = new Set(['pending', 'present', 'late', 'half_day']);
const CONFIRMED_ATTENDANCE_STATUSES = new Set(['present', 'late', 'half_day']);

export const WORK_STATUS_ORDER = [
  'open',
  'assigned',
  'rejected',
  'in_progress',
  'pending_review',
  'revision_requested',
  'waiting_payout',
  'paid',
  'cancelled'
];

export const WORK_STATUS_META = {
  open: {
    code: 'open',
    label: 'เปิดรับงาน',
    shortLabel: 'เปิดรับ',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
    countsInExpense: true,
    countsInPayroll: false
  },
  assigned: {
    code: 'assigned',
    label: 'มอบหมายแล้ว (รอรับ)',
    shortLabel: 'รอรับงาน',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    dotClass: 'bg-sky-500',
    countsInExpense: true,
    countsInPayroll: false
  },
  rejected: {
    code: 'rejected',
    label: 'ปฏิเสธงาน',
    shortLabel: 'ปฏิเสธ',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
    countsInExpense: false,
    countsInPayroll: false
  },
  in_progress: {
    code: 'in_progress',
    label: 'กำลังทำ',
    shortLabel: 'กำลังทำ',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dotClass: 'bg-indigo-500',
    countsInExpense: true,
    countsInPayroll: false
  },
  pending_review: {
    code: 'pending_review',
    label: 'รอตรวจงาน',
    shortLabel: 'รอตรวจ',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    dotClass: 'bg-violet-500',
    countsInExpense: true,
    countsInPayroll: false
  },
  revision_requested: {
    code: 'revision_requested',
    label: 'ส่งแก้ไข',
    shortLabel: 'ต้องแก้',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    dotClass: 'bg-orange-500',
    countsInExpense: true,
    countsInPayroll: false
  },
  waiting_payout: {
    code: 'waiting_payout',
    label: 'อนุมัติแล้ว (รอจ่าย)',
    shortLabel: 'รอจ่าย',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
    countsInExpense: true,
    countsInPayroll: true
  },
  paid: {
    code: 'paid',
    label: 'จ่ายเงินแล้ว',
    shortLabel: 'จ่ายแล้ว',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    dotClass: 'bg-teal-600',
    countsInExpense: true,
    countsInPayroll: true
  },
  cancelled: {
    code: 'cancelled',
    label: 'ยกเลิกงาน',
    shortLabel: 'ยกเลิก',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
    countsInExpense: false,
    countsInPayroll: false
  }
};

export function isHeldForAssignTask(task) {
  return Boolean(
    task &&
      String(task.status || '').trim() === 'assigned' &&
      !String(task.assignee_staff_id || '').trim()
  );
}

export function getTaskStatusMeta(task) {
  if (isHeldForAssignTask(task)) {
    return {
      code: 'assigned',
      isHeldForAssign: true,
      label: 'ลงงานไว้ (รอจ่ายงาน)',
      shortLabel: 'รอจ่ายงาน',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
      dotClass: 'bg-slate-500',
      countsInExpense: true,
      countsInPayroll: false
    };
  }
  return WORK_STATUS_META[task?.status] || WORK_STATUS_META.open;
}

function roundCurrency(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100) / 100;
}

function formatLocalDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseAnchorToLocalDate(anchorDate) {
  if (anchorDate instanceof Date && !Number.isNaN(anchorDate.getTime())) {
    return new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate());
  }
  if (typeof anchorDate === 'string') {
    const trimmed = anchorDate.trim();
    const ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
    if (ymd) {
      const y = Number(ymd[1]);
      const m = Number(ymd[2]);
      const d = Number(ymd[3]);
      const candidate = new Date(y, m - 1, d);
      if (
        candidate.getFullYear() === y &&
        candidate.getMonth() === m - 1 &&
        candidate.getDate() === d
      ) {
        return candidate;
      }
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
    }
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * Effective financial cost of a single work assignment.
 * Rejected, cancelled, or voided tasks always contribute 0.
 */
export function computeEffectiveAmount(task) {
  if (!task || typeof task !== 'object') return 0;
  if (task.is_voided || task.status === 'rejected' || task.status === 'cancelled') {
    return 0;
  }
  const qty = task.quantity === undefined || task.quantity === null ? 1 : Number(task.quantity);
  const rate = Number(task.unit_rate || 0);
  const raw = task.effective_amount ?? task.total_amount ?? qty * rate;
  return roundCurrency(raw);
}

/**
 * Sum effective piecework cost across an array of work assignments.
 */
export function sumActiveWorkAssignmentsCost(tasks) {
  if (!Array.isArray(tasks) || tasks.length === 0) return 0;
  let total = 0;
  for (const task of tasks) {
    total += computeEffectiveAmount(task);
  }
  return Math.round(total * 100) / 100;
}

/**
 * Computes strict date bounds for 'day', 'week' (ISO Mon..Sun), or 'month'.
 * Throws on any unsupported scope to enforce Zero-Egress bounded queries.
 */
export function getScopedPeriodBounds(scope, anchorDate) {
  const normalizedScope = typeof scope === 'string' ? scope.trim().toLowerCase() : '';
  if (!ALLOWED_TIME_SCOPES.has(normalizedScope)) {
    throw new Error('ช่วงเวลาไม่ถูกต้อง รองรับเฉพาะรายวัน รายสัปดาห์ หรือรายเดือน');
  }

  const anchor = parseAnchorToLocalDate(anchorDate);
  const anchorStr = formatLocalDate(anchor);

  if (normalizedScope === 'day') {
    const beYear = anchor.getFullYear() + 543;
    const label = `${anchor.getDate()} ${THAI_MONTHS_SHORT[anchor.getMonth()]} ${beYear}`;
    return {
      scope: 'day',
      anchorDate: anchorStr,
      startDate: anchorStr,
      endDate: anchorStr,
      label
    };
  }

  if (normalizedScope === 'week') {
    const dow = anchor.getDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + mondayOffset);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);

    const startDate = formatLocalDate(start);
    const endDate = formatLocalDate(end);

    let label;
    if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
      label = `${start.getDate()}–${end.getDate()} ${THAI_MONTHS_SHORT[start.getMonth()]} ${start.getFullYear() + 543}`;
    } else if (start.getFullYear() === end.getFullYear()) {
      label = `${start.getDate()} ${THAI_MONTHS_SHORT[start.getMonth()]} – ${end.getDate()} ${THAI_MONTHS_SHORT[end.getMonth()]} ${end.getFullYear() + 543}`;
    } else {
      label = `${start.getDate()} ${THAI_MONTHS_SHORT[start.getMonth()]} ${start.getFullYear() + 543} – ${end.getDate()} ${THAI_MONTHS_SHORT[end.getMonth()]} ${end.getFullYear() + 543}`;
    }

    return {
      scope: 'week',
      anchorDate: anchorStr,
      startDate,
      endDate,
      label
    };
  }

  // 'month'
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const end = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  const label = `${THAI_MONTHS_FULL[anchor.getMonth()]} ${anchor.getFullYear() + 543}`;

  return {
    scope: 'month',
    anchorDate: anchorStr,
    startDate: formatLocalDate(start),
    endDate: formatLocalDate(end),
    label
  };
}

/**
 * Shifts an anchor date cleanly by `delta` units of the given scope ('day' | 'week' | 'month').
 */
export function shiftScopedAnchorDate(scope, anchorDate, delta) {
  const { scope: validScope } = getScopedPeriodBounds(scope, anchorDate);
  const anchor = parseAnchorToLocalDate(anchorDate);
  const step = Number.isFinite(Number(delta)) ? Math.trunc(Number(delta)) : 0;

  if (validScope === 'day') {
    const next = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + step);
    return formatLocalDate(next);
  }

  if (validScope === 'week') {
    const next = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + step * 7);
    return formatLocalDate(next);
  }

  // 'month': clamp day-of-month to target month's last day (e.g. Jan 31 + 1 -> Feb 28/29)
  const targetYear = anchor.getFullYear();
  const targetMonthIndex = anchor.getMonth() + step;
  const firstOfTarget = new Date(targetYear, targetMonthIndex, 1);
  const lastDayOfTarget = new Date(
    firstOfTarget.getFullYear(),
    firstOfTarget.getMonth() + 1,
    0
  ).getDate();
  const clampedDay = Math.min(anchor.getDate(), lastDayOfTarget);
  const next = new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth(), clampedDay);
  return formatLocalDate(next);
}

/**
 * Evaluates deadline urgency relative to `now`.
 * - overdue: < 0h
 * - urgent: <= 24h
 * - soon: <= 48h
 * - normal: > 48h
 * - none: missing or invalid deadline
 */
export function getDeadlineStatus(deadlineAt, now = new Date()) {
  if (!deadlineAt) {
    return { label: 'ไม่ระบุกำหนดส่ง', urgency: 'none', hoursRemaining: null };
  }

  const deadlineMs = new Date(deadlineAt).getTime();
  const nowDate = now instanceof Date ? now : new Date(now);
  const nowMs = nowDate.getTime();

  if (Number.isNaN(deadlineMs) || Number.isNaN(nowMs)) {
    return { label: 'ไม่ระบุกำหนดส่ง', urgency: 'none', hoursRemaining: null };
  }

  const diffMs = deadlineMs - nowMs;
  const hoursRemaining = Math.round((diffMs / 3600000) * 10) / 10;

  if (diffMs < 0) {
    const overdueHours = Math.abs(diffMs) / 3600000;
    const label =
      overdueHours < 24
        ? `เลยกำหนด ${Math.max(1, Math.round(overdueHours))} ชม.`
        : `เลยกำหนด ${Math.floor(overdueHours / 24)} วัน`;
    return { label, urgency: 'overdue', hoursRemaining };
  }

  if (diffMs <= 24 * 3600000) {
    const mins = Math.max(1, Math.round(diffMs / 60000));
    const label =
      mins < 60
        ? `ด่วน เหลือ ${mins} นาที`
        : `ด่วน เหลือ ${Math.max(1, Math.round(diffMs / 3600000))} ชม.`;
    return { label, urgency: 'urgent', hoursRemaining };
  }

  if (diffMs <= 48 * 3600000) {
    const label = `ใกล้กำหนด เหลือ ${Math.round(diffMs / 3600000)} ชม.`;
    return { label, urgency: 'soon', hoursRemaining };
  }

  const days = Math.ceil(diffMs / (24 * 3600000));
  return { label: `เหลือ ${days} วัน`, urgency: 'normal', hoursRemaining };
}

/**
 * Determines whether a work assignment has unread updates compared to a read receipt.
 */
export function isAssignmentUnread(task, readRecord) {
  if (!task || typeof task !== 'object') return false;
  if (!readRecord || !readRecord.last_seen_updated_at) {
    return typeof task.is_unread === 'boolean' ? task.is_unread : true;
  }

  const taskTs = task.updated_at || task.created_at;
  if (!taskTs) return false;

  const taskMs = Date.parse(taskTs);
  const seenMs = Date.parse(readRecord.last_seen_updated_at);
  if (Number.isNaN(taskMs) || Number.isNaN(seenMs)) return false;

  return taskMs > seenMs;
}

/**
 * Generates sequential monthly task code in format T-YYMM-NNN (e.g. T-2612-001).
 */
export function generateTaskCode(existingCodes = [], date = new Date()) {
  const anchor = parseAnchorToLocalDate(date);
  const yy = String(anchor.getFullYear()).slice(-2);
  const mm = String(anchor.getMonth() + 1).padStart(2, '0');
  const prefix = `T-${yy}${mm}-`;

  let maxSeq = 0;
  if (Array.isArray(existingCodes)) {
    for (const rawCode of existingCodes) {
      const code = String(rawCode || '').trim();
      if (!code.startsWith(prefix)) continue;
      const suffix = code.slice(prefix.length);
      if (/^\d+$/.test(suffix)) {
        const num = Number(suffix);
        if (num > maxSeq) maxSeq = num;
      }
    }
  }

  const nextSeq = String(maxSeq + 1).padStart(3, '0');
  return `${prefix}${nextSeq}`;
}

function findMatchingStaffRows(userProfile, staffList = []) {
  if (!userProfile || !Array.isArray(staffList) || staffList.length === 0) {
    return [];
  }

  const directIds = new Set(
    [userProfile.id, userProfile.staffCode, userProfile.staff_code]
      .map((v) => String(v || '').trim())
      .filter(Boolean)
  );
  const profileUsername = String(userProfile.username || '').trim().toLowerCase();
  const profileEmail = String(userProfile.email || '').trim().toLowerCase();

  return staffList.filter((row) => {
    if (!row || typeof row !== 'object') return false;
    const rowId = String(row.id || '').trim();
    const rowCode = String(row.staff_code || '').trim();
    const rowUsername = String(row.username || '').trim().toLowerCase();
    const rowEmail = String(row.email || '').trim().toLowerCase();

    if (rowId && directIds.has(rowId)) return true;
    if (rowCode && directIds.has(rowCode)) return true;
    if (profileUsername && rowUsername && rowUsername === profileUsername) return true;
    if (profileEmail && rowEmail && rowEmail === profileEmail) return true;
    return false;
  });
}

/**
 * Resolves the canonical staff ID for the currently signed-in user across
 * `userProfile` fields (`id`, `staffCode`, `staff_code`, `username`, `email`)
 * and the loaded `staffList` directory.
 */
export function resolveCurrentStaffId(userProfile, staffList = []) {
  if (!userProfile || typeof userProfile !== 'object') return '';
  const directId = String(
    userProfile.id || userProfile.staffCode || userProfile.staff_code || ''
  ).trim();
  const matchedRows = findMatchingStaffRows(userProfile, staffList);
  const matchedStaff = matchedRows[0] || null;
  return String(matchedStaff?.id || directId || '').trim();
}

/**
 * Checks whether `targetStaffId` belongs to the signed-in user by comparing
 * against normalized IDs, staff codes, and matched `staffList` records.
 */
export function isSameStaffIdentity(targetStaffId, userProfile, staffList = []) {
  const target = String(targetStaffId || '').trim();
  if (!target || !userProfile || typeof userProfile !== 'object') return false;

  const candidates = new Set();
  const addCandidate = (value) => {
    const clean = String(value || '').trim();
    if (clean) candidates.add(clean);
  };

  addCandidate(resolveCurrentStaffId(userProfile, staffList));
  addCandidate(userProfile.id);
  addCandidate(userProfile.staffCode);
  addCandidate(userProfile.staff_code);

  const matchedRows = findMatchingStaffRows(userProfile, staffList);
  for (const row of matchedRows) {
    addCandidate(row.id);
    addCandidate(row.staff_code);
  }

  return candidates.has(target);
}

/**
 * Validates that a media URL is a non-empty remote URL (rejects inline data:/blob: URIs).
 */
export function isSafeRemoteMediaUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('data:') || lower.startsWith('blob:')) return '';
  return trimmed;
}

/**
 * Extracts a standard YouTube hqdefault thumbnail URL from watch/shorts/embed/youtu.be URLs.
 */
export function extractYoutubeThumbUrl(rawUrl) {
  const clean = isSafeRemoteMediaUrl(rawUrl);
  if (!clean) return '';

  const patterns = [
    /(?:^|\/\/)(?:www\.|m\.)?youtu\.be\/([A-Za-z0-9_-]{11})(?:[?&#/]|$)/i,
    /(?:^|\/\/)(?:www\.|m\.)?youtube\.com\/watch\?(?:[^#]*&)?v=([A-Za-z0-9_-]{11})(?:[&#]|$)/i,
    /(?:^|\/\/)(?:www\.|m\.)?youtube\.com\/shorts\/([A-Za-z0-9_-]{11})(?:[?&#/]|$)/i,
    /(?:^|\/\/)(?:www\.|m\.)?youtube\.com\/embed\/([A-Za-z0-9_-]{11})(?:[?&#/]|$)/i
  ];

  for (const re of patterns) {
    const match = re.exec(clean);
    if (match && match[1]) {
      return `https://i.ytimg.com/vi/${match[1]}/hqdefault.jpg`;
    }
  }
  return '';
}

function extractImageFromMediaList(mediaList) {
  if (!Array.isArray(mediaList) || mediaList.length === 0) return null;

  for (const m of mediaList) {
    if (m?.type === 'image') {
      const url = isSafeRemoteMediaUrl(m?.url);
      if (url) return { url, isVideo: false };
    }
  }

  for (const m of mediaList) {
    if (m?.type === 'youtube') {
      const url = isSafeRemoteMediaUrl(m?.thumbnail_url) || extractYoutubeThumbUrl(m?.url);
      if (url) return { url, isVideo: true };
    }
  }

  for (const m of mediaList) {
    if (m?.type === 'drive_video') {
      const driveId = String(m?.drive_file_id || '').trim();
      const fallbackDriveThumb = driveId
        ? `https://drive.google.com/thumbnail?id=${driveId}&sz=w800`
        : '';
      const url = isSafeRemoteMediaUrl(m?.thumbnail_url) || isSafeRemoteMediaUrl(fallbackDriveThumb);
      if (url) return { url, isVideo: true };
    }
  }

  return null;
}

/**
 * Resolves the best display image/thumbnail for a TaskCard in strict priority order.
 */
export function resolveTaskCardMedia(
  task,
  { tutorialById = {}, projectImageById = {}, includeProjectFallback = false } = {}
) {
  if (!task || typeof task !== 'object') {
    return { url: '', isVideo: false, source: 'none' };
  }

  // 1. Task media snapshot
  const fromTaskMedia = extractImageFromMediaList(task.media_snapshot);
  if (fromTaskMedia) {
    return { ...fromTaskMedia, source: 'task_media' };
  }

  // 2. Task steps snapshot
  if (Array.isArray(task.steps_snapshot)) {
    for (const step of task.steps_snapshot) {
      const url = isSafeRemoteMediaUrl(step?.image_url);
      if (url) return { url, isVideo: false, source: 'task_step' };
    }
  }

  // 3. Linked tutorial
  const tutorialKey = task.tutorial_id ? String(task.tutorial_id) : '';
  const tutorial = tutorialKey && tutorialById ? tutorialById[tutorialKey] : null;
  if (tutorial && typeof tutorial === 'object') {
    const fromTutorialMedia = extractImageFromMediaList(tutorial.media_items);
    if (fromTutorialMedia) {
      return { ...fromTutorialMedia, source: 'tutorial' };
    }
    if (Array.isArray(tutorial.steps)) {
      for (const step of tutorial.steps) {
        const url = isSafeRemoteMediaUrl(step?.image_url);
        if (url) return { url, isVideo: false, source: 'tutorial' };
      }
    }
  }

  // 4. Task submission images
  if (Array.isArray(task.submission_images)) {
    for (const entry of task.submission_images) {
      const raw = typeof entry === 'string' ? entry : entry?.url;
      const url = isSafeRemoteMediaUrl(raw);
      if (url) return { url, isVideo: false, source: 'submission' };
    }
  }

  // 5. Optional project cover fallback (opt-in only)
  if (includeProjectFallback === true) {
    const projectKey = task.project_id ? String(task.project_id) : '';
    const rawProjectImage = projectKey && projectImageById ? projectImageById[projectKey] : '';
    const projectUrl = isSafeRemoteMediaUrl(rawProjectImage);
    if (projectUrl) {
      return { url: projectUrl, isVideo: false, source: 'project' };
    }
  }

  return { url: '', isVideo: false, source: 'none' };
}

const UNASSIGNED_PROJECT_KEY = '__unassigned__';
const UNASSIGNED_PROJECT_NAME = 'งานทั่วไป (ไม่ระบุโปรเจกต์)';

function createEmptyGroupCounts() {
  return {
    total: 0,
    open: 0,
    assigned: 0,
    rejected: 0,
    in_progress: 0,
    pending_review: 0,
    revision_requested: 0,
    waiting_payout: 0,
    paid: 0,
    cancelled: 0
  };
}

/**
 * Groups tasks under their parent Project preserving stable first-seen order,
 * placing tasks with empty project_id in a fallback group at the end.
 * Strictly strips/excludes all project financial fields.
 */
export function groupTasksByProject(tasks = [], { projectMetaById = {} } = {}) {
  if (!Array.isArray(tasks) || tasks.length === 0) return [];

  const groupsByKey = new Map();
  let unassignedGroup = null;

  for (const task of tasks) {
    if (!task || typeof task !== 'object') continue;
    const rawProjectId = String(task.project_id || '').trim();
    const isUnassigned = !rawProjectId;

    let group;
    if (isUnassigned) {
      if (!unassignedGroup) {
        unassignedGroup = {
          key: UNASSIGNED_PROJECT_KEY,
          projectId: '',
          projectName: UNASSIGNED_PROJECT_NAME,
          deliveryDateDisplay: '',
          projectImage: '',
          tasks: [],
          counts: createEmptyGroupCounts()
        };
      }
      group = unassignedGroup;
    } else {
      group = groupsByKey.get(rawProjectId);
      if (!group) {
        const meta = projectMetaById?.[rawProjectId] || {};
        group = {
          key: rawProjectId,
          projectId: rawProjectId,
          projectName:
            String(task.project_name || '').trim() ||
            String(meta.name || '').trim() ||
            rawProjectId ||
            UNASSIGNED_PROJECT_NAME,
          deliveryDateDisplay:
            String(task.delivery_date_display || '').trim() ||
            String(meta.deliveryDateDisplay || '').trim() ||
            '',
          projectImage: isSafeRemoteMediaUrl(meta.image) || '',
          tasks: [],
          counts: createEmptyGroupCounts()
        };
        groupsByKey.set(rawProjectId, group);
      } else {
        if (group.projectName === rawProjectId && task.project_name) {
          group.projectName = String(task.project_name).trim() || group.projectName;
        }
        if (!group.deliveryDateDisplay && task.delivery_date_display) {
          group.deliveryDateDisplay = String(task.delivery_date_display).trim();
        }
      }
    }

    group.tasks.push(task);
    group.counts.total += 1;
    const st = String(task.status || 'open').trim();
    if (Object.prototype.hasOwnProperty.call(group.counts, st)) {
      group.counts[st] += 1;
    }
  }

  const result = Array.from(groupsByKey.values());
  if (unassignedGroup) {
    result.push(unassignedGroup);
  }
  return result;
}

function formatMoneyThb(value) {
  return `฿${Number(value || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 })}`;
}

function formatDateBe(value) {
  if (!value) return 'ไม่ระบุ';
  const str = String(value).trim();
  if (!str) return 'ไม่ระบุ';
  const ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (ymd) {
    const y = Number(ymd[1]);
    return `${ymd[3]}/${ymd[2]}/${y + 543}`;
  }
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return str;
  const d = String(parsed.getDate()).padStart(2, '0');
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const y = parsed.getFullYear() + 543;
  return `${d}/${m}/${y}`;
}

function formatDateTimeBe(value) {
  if (!value) return 'ไม่ระบุ';
  const str = String(value).trim();
  if (!str) return 'ไม่ระบุ';
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return formatDateBe(str);
  const d = String(parsed.getDate()).padStart(2, '0');
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const y = parsed.getFullYear() + 543;
  const hh = String(parsed.getHours()).padStart(2, '0');
  const mm = String(parsed.getMinutes()).padStart(2, '0');
  return `${d}/${m}/${y} ${hh}:${mm}`;
}

function normalizeDeadlineMinute(value) {
  if (!value) return null;
  const str = String(value).trim();
  if (!str) return null;
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return str;
  return parsed.toISOString().slice(0, 16);
}

/**
 * Builds a concise Thai human-readable audit log summary describing field changes
 * between `prevRow` and `nextPatch`.
 */
export function buildWorkAssignmentEditSummary(prevRow, nextPatch = {}, options = {}) {
  if (!nextPatch || typeof nextPatch !== 'object') {
    return 'แก้ไขรายละเอียดงาน';
  }

  const { staffNameById = {}, tutorialTitleById = {} } = options || {};
  const hasKey = (key) => Object.prototype.hasOwnProperty.call(nextPatch, key);
  const parts = [];

  if (hasKey('status') || (prevRow?.status && hasKey('assignee_staff_id'))) {
    const oldStatusLabel = prevRow?.status ? getTaskStatusMeta(prevRow).label : '-';
    const nextAssigneeForStatus = hasKey('assignee_staff_id')
      ? nextPatch.assignee_staff_id
      : prevRow?.assignee_staff_id;
    const nextStatusForMeta = hasKey('status') ? nextPatch.status : prevRow?.status;
    const newStatusLabel = nextStatusForMeta
      ? getTaskStatusMeta({
          status: nextStatusForMeta,
          assignee_staff_id: nextAssigneeForStatus
        }).label
      : '-';
    if (oldStatusLabel !== newStatusLabel) {
      parts.push(`สถานะ: ${oldStatusLabel} → ${newStatusLabel}`);
    }
  }

  if (hasKey('title')) {
    const prevTitle = String(prevRow?.title || '').trim();
    const nextTitle = String(nextPatch.title || '').trim();
    if (prevTitle !== nextTitle) {
      parts.push(`ชื่องาน: ${prevTitle || '-'} → ${nextTitle || '-'}`);
    }
  }

  if (hasKey('assignee_staff_id')) {
    const prevId = String(prevRow?.assignee_staff_id || '').trim();
    const nextId = String(nextPatch.assignee_staff_id || '').trim();
    if (prevId !== nextId) {
      const oldName = prevId ? staffNameById[prevId] || prevId : 'งานว่าง';
      const newName = nextId ? staffNameById[nextId] || nextId : 'งานว่าง';
      parts.push(`ผู้รับผิดชอบ: ${oldName} → ${newName}`);
    }
  }

  const hasQty = hasKey('quantity');
  const hasUnit = hasKey('unit_label');
  const prevUnit = String(prevRow?.unit_label || 'ชิ้น');
  const nextUnit = String((hasUnit ? nextPatch.unit_label : prevRow?.unit_label) || 'ชิ้น');

  if (hasQty || hasUnit) {
    const oldQty = Number(prevRow?.quantity ?? 1);
    const newQty = Number(hasQty ? (nextPatch.quantity ?? prevRow?.quantity ?? 1) : (prevRow?.quantity ?? 1));
    if (oldQty !== newQty || prevUnit !== nextUnit) {
      parts.push(`จำนวน: ${oldQty} ${prevUnit} → ${newQty} ${nextUnit}`);
    }
  }

  if (hasKey('unit_rate')) {
    const oldRate = Number(prevRow?.unit_rate ?? 0);
    const newRate = Number(nextPatch.unit_rate ?? 0);
    if (oldRate !== newRate) {
      parts.push(`ค่าตอบแทน: ${formatMoneyThb(oldRate)} → ${formatMoneyThb(newRate)}/${nextUnit}`);
    }
  }

  if (hasKey('compensation_type')) {
    const prevType = String(prevRow?.compensation_type || COMPENSATION_TYPES.PIECE_RATE);
    const nextType = String(nextPatch.compensation_type || COMPENSATION_TYPES.PIECE_RATE);
    if (prevType !== nextType) {
      const oldLabel = prevType === COMPENSATION_TYPES.DAILY_WAGE ? 'ค่าตอบแทนรายวัน' : 'รายชิ้น';
      const newLabel = nextType === COMPENSATION_TYPES.DAILY_WAGE ? 'ค่าตอบแทนรายวัน' : 'รายชิ้น';
      parts.push(`รูปแบบค่าตอบแทน: ${oldLabel} → ${newLabel}`);
    }
  }

  if (hasKey('attendance_date')) {
    const oldDate = String(prevRow?.attendance_date || '').trim().slice(0, 10);
    const newDate = String(nextPatch.attendance_date || '').trim().slice(0, 10);
    if (oldDate !== newDate) {
      parts.push(`วันเข้างานที่จับคู่: ${oldDate || 'ไม่ระบุ'} → ${newDate || 'ไม่ระบุ'}`);
    }
  }

  if (hasKey('assigned_date')) {
    const prevYmd = String(prevRow?.assigned_date || '').trim().slice(0, 10);
    const nextYmd = String(nextPatch.assigned_date || '').trim().slice(0, 10);
    if (prevYmd !== nextYmd) {
      parts.push(`วันที่จ่ายงาน: ${formatDateBe(prevYmd)} → ${formatDateBe(nextYmd)}`);
    }
  }

  if (hasKey('deadline_at')) {
    const prevDl = normalizeDeadlineMinute(prevRow?.deadline_at);
    const nextDl = normalizeDeadlineMinute(nextPatch.deadline_at);
    if (prevDl !== nextDl) {
      parts.push(
        `กำหนดส่ง: ${formatDateTimeBe(prevRow?.deadline_at)} → ${formatDateTimeBe(nextPatch.deadline_at)}`
      );
    }
  }

  if (hasKey('tutorial_id')) {
    const prevTutId = String(prevRow?.tutorial_id || '').trim();
    const nextTutId = String(nextPatch.tutorial_id || '').trim();
    if (prevTutId !== nextTutId) {
      const oldTut = prevTutId ? tutorialTitleById[prevTutId] || prevTutId : 'ไม่ระบุ';
      const newTut = nextTutId ? tutorialTitleById[nextTutId] || nextTutId : 'ไม่ระบุ';
      parts.push(`ตัวอย่างสอนทำ: ${oldTut} → ${newTut}`);
    }
  }

  if (hasKey('description')) {
    const prevDesc = String(prevRow?.description || '').trim();
    const nextDesc = String(nextPatch.description || '').trim();
    if (prevDesc !== nextDesc) {
      parts.push('รายละเอียดงานถูกปรับปรุง');
    }
  }

  if (hasKey('media_snapshot')) {
    const oldLen = Array.isArray(prevRow?.media_snapshot) ? prevRow.media_snapshot.length : 0;
    const newLen = Array.isArray(nextPatch.media_snapshot) ? nextPatch.media_snapshot.length : 0;
    if (oldLen !== newLen) {
      parts.push(`รูปภาพย่อย: ${oldLen} → ${newLen} รายการ`);
    }
  }

  return parts.length > 0 ? parts.join(' · ') : 'แก้ไขรายละเอียดงาน';
}

export function isActiveAttendanceForDailyWage(rec) {
  if (!rec || typeof rec !== 'object') return false;
  const status = String(rec.status || '').trim();
  if (!ACTIVE_ATTENDANCE_STATUSES.has(status)) return false;
  return Boolean(String(rec.clock_in || '').trim()) || CONFIRMED_ATTENDANCE_STATUSES.has(status);
}

export function formatAttendanceMatchLabel(att, fallbackDate = '') {
  if (att && typeof att === 'object') {
    const dateStr = formatDateBe(att.work_date || fallbackDate);
    const clockIn = String(att.clock_in || '').trim();
    const clockOut = String(att.clock_out || '').trim();
    const isPending = String(att.status || '').trim() === 'pending';

    let timePart = '';
    if (clockIn && clockOut) {
      timePart = `${clockIn}–${clockOut}`;
    } else if (clockIn) {
      timePart = `เข้า ${clockIn}`;
    }

    const details = [timePart, isPending ? 'รอยืนยัน' : ''].filter(Boolean).join(' · ');
    return details ? `${dateStr} (${details})` : dateStr;
  }

  if (fallbackDate) {
    return formatDateBe(fallbackDate);
  }

  return '';
}

export function resolveTaskCompensation(task, attendanceRecords = []) {
  if (!task || typeof task !== 'object') {
    return {
      mode: COMPENSATION_TYPES.PIECE_RATE,
      isDailyWage: false,
      isPendingRate: false,
      matchedAttendance: null,
      attendanceDate: '',
      attendanceLabel: '',
      isAutoMatched: false
    };
  }

  if (task.status === 'rejected' || task.status === 'cancelled') {
    const isDaily = task.compensation_type === COMPENSATION_TYPES.DAILY_WAGE;
    return {
      mode: isDaily ? COMPENSATION_TYPES.DAILY_WAGE : COMPENSATION_TYPES.PIECE_RATE,
      isDailyWage: isDaily,
      isPendingRate: false,
      matchedAttendance: null,
      attendanceDate: String(task.attendance_date || '').slice(0, 10),
      attendanceLabel: task.attendance_date ? formatDateBe(task.attendance_date) : '',
      isAutoMatched: false
    };
  }

  const rate = Number(task.unit_rate || 0);
  const qty = Number(task.quantity || 1);
  const rawTotal = Number(task.total_amount ?? qty * rate);

  if (rate > 0 || rawTotal > 0) {
    return {
      mode: COMPENSATION_TYPES.PIECE_RATE,
      isDailyWage: false,
      isPendingRate: false,
      matchedAttendance: null,
      attendanceDate: '',
      attendanceLabel: '',
      isAutoMatched: false
    };
  }

  const attById = new Map();
  const attByStaffDate = new Map();
  const activeRecords = (Array.isArray(attendanceRecords) ? attendanceRecords : []).filter(
    isActiveAttendanceForDailyWage
  );

  for (const r of activeRecords) {
    if (r.id) {
      attById.set(String(r.id), r);
    }
    const staffKey = String(r.staff_id || '').trim();
    const dateKey = String(r.work_date || '').slice(0, 10);
    if (staffKey && dateKey) {
      attByStaffDate.set(`${staffKey}::${dateKey}`, r);
    }
  }

  if (task.compensation_type === COMPENSATION_TYPES.DAILY_WAGE) {
    let matchedAttendance = null;
    if (task.attendance_id) {
      matchedAttendance = attById.get(String(task.attendance_id)) || null;
    }
    if (!matchedAttendance && task.assignee_staff_id) {
      const lookupDate = String(task.attendance_date || task.assigned_date || '').slice(0, 10);
      if (lookupDate) {
        matchedAttendance =
          attByStaffDate.get(`${String(task.assignee_staff_id).trim()}::${lookupDate}`) || null;
      }
    }
    const attDate = matchedAttendance?.work_date
      ? String(matchedAttendance.work_date).slice(0, 10)
      : String(task.attendance_date || '').slice(0, 10);

    return {
      mode: COMPENSATION_TYPES.DAILY_WAGE,
      isDailyWage: true,
      isPendingRate: false,
      matchedAttendance: matchedAttendance || null,
      attendanceDate: attDate,
      attendanceLabel: formatAttendanceMatchLabel(matchedAttendance, attDate),
      isAutoMatched: false
    };
  }

  if (task.assignee_staff_id && task.assigned_date) {
    const sameDayAtt =
      attByStaffDate.get(
        `${String(task.assignee_staff_id).trim()}::${String(task.assigned_date).slice(0, 10)}`
      ) || null;
    if (sameDayAtt) {
      const attDate = String(sameDayAtt.work_date).slice(0, 10);
      return {
        mode: COMPENSATION_TYPES.DAILY_WAGE,
        isDailyWage: true,
        isPendingRate: false,
        matchedAttendance: sameDayAtt,
        attendanceDate: attDate,
        attendanceLabel: formatAttendanceMatchLabel(sameDayAtt, attDate),
        isAutoMatched: true
      };
    }
  }

  return {
    mode: 'pending_rate',
    isDailyWage: false,
    isPendingRate: true,
    matchedAttendance: null,
    attendanceDate: '',
    attendanceLabel: '',
    isAutoMatched: false
  };
}
