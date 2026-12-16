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
