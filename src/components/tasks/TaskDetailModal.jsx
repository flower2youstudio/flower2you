import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  CalendarDays,
  User,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Send,
  RotateCcw,
  Upload,
  Trash2,
  Loader2,
  AlertTriangle,
  AlertCircle,
  Receipt,
  Pencil,
  Save,
  History,
  Sparkles,
  Hand,
  UserPlus,
  Ban,
  Image as ImageIcon,
  BookOpen,
  Plus
} from 'lucide-react';
import ModalShell from '../common/ModalShell';
import ConfirmDialog from '../common/ConfirmDialog';
import DbCombobox from '../common/DbCombobox';
import StatusDropdown from '../common/StatusDropdown';
import ModernDateTimePicker from '../common/ModernDateTimePicker';
import ImageViewer from '../common/ImageViewer';
import { TutorialViewerContent } from '../tutorials/TutorialViewerModal';
import { useModalCloseGuard } from '../../hooks/useModalCloseGuard';
import {
  WORK_STATUS_ORDER,
  WORK_STATUS_META,
  getDeadlineStatus,
  computeEffectiveAmount,
  resolveCurrentStaffId,
  isSameStaffIdentity,
  resolveTaskCompensation,
  isActiveAttendanceForDailyWage,
  formatAttendanceMatchLabel,
  isHeldForAssignTask,
  getTaskStatusMeta
} from '../../utils/workHubMath';
import { loadAttendanceLocalFirst } from '../../services/attendanceService';
import {
  loadWorkAssignmentDetail,
  markWorkAssignmentRead,
  claimWorkAssignment,
  transitionWorkAssignment,
  updateWorkAssignment,
  deleteWorkAssignment
} from '../../services/workAssignmentService';
import { loadTutorialsLocalFirst } from '../../services/tutorialService';
import { uploadTutorialImageToDrive } from '../../utils/tutorialMedia';
import { formatDate, getNowDateString, processImageUrl } from '../../utils/formatters';
import { sanitizeUserError } from '../../utils/sanitizeUserError';

const LOG_ACTION_LABELS = {
  create: 'สร้างใบมอบหมายงาน',
  created: 'สร้างใบมอบหมายงาน',
  claim: 'กดรับงานจากคิวงานว่าง',
  claimed: 'กดรับงานจากคิวงานว่าง',
  accept: 'ยอมรับงาน',
  accepted: 'ยอมรับงาน',
  reject: 'ปฏิเสธงาน',
  rejected: 'ปฏิเสธงาน',
  submit_review: 'ส่งตรวจงาน',
  submitted: 'ส่งตรวจงาน',
  request_revision: 'ส่งกลับแก้ไข',
  revision_requested: 'ส่งกลับแก้ไข',
  approve: 'อนุมัติตรวจผ่าน',
  approved: 'อนุมัติตรวจผ่าน',
  mark_paid: 'บันทึกจ่ายเงินสำเร็จ',
  paid: 'บันทึกจ่ายเงินสำเร็จ',
  reopen: 'ปล่อยเป็นงานว่าง',
  reopened: 'ปล่อยเป็นงานว่าง',
  reassign: 'มอบหมายพนักงานใหม่',
  reassigned: 'มอบหมายพนักงานใหม่',
  cancel: 'ยกเลิกงาน',
  cancelled: 'ยกเลิกงาน',
  update: 'แก้ไขรายละเอียดงาน',
  updated: 'แก้ไขรายละเอียดงาน',
  update_tutorial: 'แก้ไขตัวอย่างสอนทำ',
  update_media: 'แก้ไขรูปภาพย่อย',
  status_changed: 'เปลี่ยนสถานะงาน',
  auto_daily_wage: 'จับคู่ค่าตอบแทนรายวันอัตโนมัติ'
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeTaskId(value) {
  if (typeof value === 'string') return value.trim();
  if (value && typeof value === 'object') return String(value.id || '').trim();
  return '';
}

function makeShortUploadId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function formatMoneyTHB(amount) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return '฿0';
  return `฿${num.toLocaleString('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

function toLocalDateTimeInput(isoValue) {
  if (!isoValue) return '';
  const d = new Date(isoValue);
  if (Number.isNaN(d.getTime())) return '';
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
}

function toIsoOrNull(localDateTimeValue) {
  if (!localDateTimeValue) return null;
  const d = new Date(localDateTimeValue);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function formatThaiShortDate(dateStr) {
  if (!dateStr) return '-';
  const clean = String(dateStr).slice(0, 10);
  const formatted = formatDate(`${clean}T00:00:00`);
  return formatted ? formatted.split(' ')[0] : clean;
}

function getStaffDisplayName(staff) {
  if (!staff) return '';
  if (typeof staff === 'string') return staff;
  const full = staff.full_name || staff.name || '';
  const nick = staff.nickname || '';
  if (full && nick && full !== nick) return `${full} (${nick})`;
  return full || nick || staff.email || '';
}

function getSourceLabel(source) {
  const normalized = String(source || '').toLowerCase();
  if (normalized === 'line') return 'LINE';
  if (normalized === 'web') return 'เว็บ';
  return 'ระบบ';
}

function findAutoMatchAttendance(records, staffId, assignedDate) {
  const cleanStaffId = String(staffId || '').trim();
  if (!cleanStaffId || !Array.isArray(records) || records.length === 0) return null;
  const activeRows = records.filter(
    (r) =>
      r &&
      String(r.staff_id || '').trim() === cleanStaffId &&
      isActiveAttendanceForDailyWage(r)
  );
  if (activeRows.length === 0) return null;
  const cleanAssigned = String(assignedDate || '').slice(0, 10);
  if (cleanAssigned) {
    const byAssigned = activeRows.find(
      (r) => String(r.work_date || '').slice(0, 10) === cleanAssigned
    );
    if (byAssigned) return byAssigned;
  }
  const todayStr = getNowDateString();
  const byToday = activeRows.find(
    (r) => String(r.work_date || '').slice(0, 10) === todayStr
  );
  return byToday || null;
}

function TaskDetailModalBody({
  isOpen,
  onClose,
  taskId,
  initialTask = null,
  userProfile = null,
  rolePermissions = {},
  staffList = [],
  tutorials = [],
  attendanceRecords = [],
  driveFolderId = '',
  slipsDriveFolderId = '',
  driveUploadUrl = '',
  onChanged = null,
  onToast = null,
  onOpenProject = null
}) {
  const cleanTaskId = normalizeTaskId(taskId);
  const isValidTaskId = UUID_RE.test(cleanTaskId);

  const effectiveUploadUrl =
    driveUploadUrl || import.meta.env.VITE_GOOGLE_APPS_SCRIPT_URL || '';
  const isManager = Boolean(rolePermissions?.canManageTasks);
  const currentStaffId = useMemo(
    () => resolveCurrentStaffId(userProfile, staffList),
    [userProfile, staffList]
  );
  const actorName = String(userProfile?.name || userProfile?.full_name || '').trim();

  const staffById = useMemo(() => {
    const map = {};
    (Array.isArray(staffList) ? staffList : []).forEach((s) => {
      if (!s) return;
      if (s.id) map[String(s.id)] = s;
      if (s.staff_code) map[String(s.staff_code)] = s;
    });
    return map;
  }, [staffList]);

  const staffNameById = useMemo(() => {
    const map = {};
    (Array.isArray(staffList) ? staffList : []).forEach((s) => {
      if (!s) return;
      const name = getStaffDisplayName(s);
      if (!name) return;
      if (s.id) map[String(s.id)] = name;
      if (s.staff_code) map[String(s.staff_code)] = name;
    });
    return map;
  }, [staffList]);

  const statusDropdownOptions = useMemo(
    () =>
      WORK_STATUS_ORDER.map((code) => {
        const meta = WORK_STATUS_META[code];
        if (!meta) return null;
        return {
          value: code,
          label: meta.label,
          color: meta.badgeClass,
          dotColor: meta.dotClass
        };
      }).filter(Boolean),
    []
  );

  const [detail, setDetail] = useState(initialTask || null);
  const [logs, setLogs] = useState([]);
  const [tutorial, setTutorial] = useState(null);
  const [isLoading, setIsLoading] = useState(isValidTaskId);
  const [loadError, setLoadError] = useState(isValidTaskId ? '' : 'ไม่พบรหัสงานที่ถูกต้อง');
  const [busyAction, setBusyAction] = useState('');

  // Worker action drafts
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [submissionNote, setSubmissionNote] = useState('');
  const [submissionImages, setSubmissionImages] = useState([]);
  const [isUploadingSubmission, setIsUploadingSubmission] = useState(false);

  // Manager action drafts
  const [showRevisionBox, setShowRevisionBox] = useState(false);
  const [revisionNote, setRevisionNote] = useState('');
  const [revisionImages, setRevisionImages] = useState([]);
  const [isUploadingRevision, setIsUploadingRevision] = useState(false);

  const [showReassignBox, setShowReassignBox] = useState(false);
  const [reassignSearch, setReassignSearch] = useState('');
  const [reassignStaffId, setReassignStaffId] = useState('');

  const [payoutNote, setPayoutNote] = useState('');
  const [payoutSlipUrl, setPayoutSlipUrl] = useState('');
  const [isUploadingSlip, setIsUploadingSlip] = useState(false);

  // Inline edit (manager)
  const [isEditingTerms, setIsEditingTerms] = useState(false);
  const [editTitle, setEditTitle] = useState(initialTask?.title || '');
  const [editStatus, setEditStatus] = useState(initialTask?.status || 'open');
  const [editAssigneeId, setEditAssigneeId] = useState(
    initialTask?.assignee_staff_id ? String(initialTask.assignee_staff_id) : ''
  );
  const [editAssigneeSearch, setEditAssigneeSearch] = useState(() => {
    const id = initialTask?.assignee_staff_id ? String(initialTask.assignee_staff_id) : '';
    if (!id) return '';
    return initialTask?.assignee_name || staffNameById[id] || '';
  });
  const [editHoldForAssign, setEditHoldForAssign] = useState(() =>
    isHeldForAssignTask(initialTask)
  );
  const [editAssignedDate, setEditAssignedDate] = useState(
    initialTask?.assigned_date ? String(initialTask.assigned_date).slice(0, 10) : ''
  );
  const [editQty, setEditQty] = useState(String(initialTask?.quantity ?? 1));
  const [editUnitLabel, setEditUnitLabel] = useState(initialTask?.unit_label || 'ชิ้น');
  const [editRate, setEditRate] = useState(String(initialTask?.unit_rate ?? 0));
  const [editCompensationType, setEditCompensationType] = useState(
    initialTask?.compensation_type === 'daily_wage' ? 'daily_wage' : 'piece_rate'
  );
  const [editAttendanceId, setEditAttendanceId] = useState(
    initialTask?.attendance_id ? String(initialTask.attendance_id) : ''
  );
  const [editAttendanceDate, setEditAttendanceDate] = useState(
    initialTask?.attendance_date ? String(initialTask.attendance_date).slice(0, 10) : ''
  );
  const [editDeadline, setEditDeadline] = useState(
    toLocalDateTimeInput(initialTask?.deadline_at)
  );
  const [editDescription, setEditDescription] = useState(initialTask?.description || '');

  // Cancel & delete confirm dialogs
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Tutorial picker & task sub-images
  const [localTutorials, setLocalTutorials] = useState([]);
  const [localAttendance, setLocalAttendance] = useState([]);
  const [showTutorialPicker, setShowTutorialPicker] = useState(false);
  const [tutorialSearch, setTutorialSearch] = useState('');
  const [isSavingTutorial, setIsSavingTutorial] = useState(false);
  const [isUploadingSubImages, setIsUploadingSubImages] = useState(false);

  // Image viewer state
  const [viewerState, setViewerState] = useState(null);

  const submitFileRef = useRef(null);
  const revisionFileRef = useRef(null);
  const slipFileRef = useRef(null);
  const subImageFileRef = useRef(null);
  const fetchReqRef = useRef(0);
  const isFetchingRef = useRef(false);
  const pendingRefetchRef = useRef(false);
  const isMountedRef = useRef(true);
  const isEditingTermsRef = useRef(false);
  const hasDetailRef = useRef(Boolean(initialTask));
  const staffNameByIdRef = useRef(staffNameById);

  useEffect(() => {
    isEditingTermsRef.current = isEditingTerms;
  }, [isEditingTerms]);

  useEffect(() => {
    staffNameByIdRef.current = staffNameById;
  }, [staffNameById]);

  useEffect(() => {
    hasDetailRef.current = Boolean(detail || initialTask);
  }, [detail, initialTask]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const onToastRef = useRef(onToast);

  useEffect(() => {
    onToastRef.current = onToast;
  }, [onToast]);

  const notify = useCallback((message, type = 'info') => {
    onToastRef.current?.(message, type);
  }, []);

  const hasPropTutorials = Array.isArray(tutorials) && tutorials.length > 0;
  const hasPropAttendance = Array.isArray(attendanceRecords) && attendanceRecords.length > 0;

  useEffect(() => {
    if (!isOpen || !isManager || hasPropTutorials) return undefined;
    let active = true;
    loadTutorialsLocalFirst((list) => {
      if (active && Array.isArray(list)) {
        setLocalTutorials(list);
      }
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, isManager, hasPropTutorials]);

  useEffect(() => {
    if (!isOpen || hasPropAttendance) return undefined;
    let active = true;
    const refreshAttendance = (force = false) => {
      loadAttendanceLocalFirst(
        (rows) => {
          if (active && Array.isArray(rows)) {
            setLocalAttendance(rows);
          }
        },
        { force }
      ).catch(() => {});
    };
    refreshAttendance(false);
    if (typeof window === 'undefined') {
      return () => {
        active = false;
      };
    }
    const handleAttendanceUpdated = () => refreshAttendance(true);
    window.addEventListener('f2u_attendance_updated', handleAttendanceUpdated);
    window.addEventListener('f2u_helper_payroll_updated', handleAttendanceUpdated);
    return () => {
      active = false;
      window.removeEventListener('f2u_attendance_updated', handleAttendanceUpdated);
      window.removeEventListener('f2u_helper_payroll_updated', handleAttendanceUpdated);
    };
  }, [isOpen, hasPropAttendance]);

  const effectiveTutorials = hasPropTutorials ? tutorials : localTutorials;
  const effectiveAttendance = useMemo(
    () => (hasPropAttendance ? attendanceRecords : localAttendance),
    [hasPropAttendance, attendanceRecords, localAttendance]
  );
  const effectiveAttendanceRef = useRef(effectiveAttendance);

  useEffect(() => {
    effectiveAttendanceRef.current = effectiveAttendance;
  }, [effectiveAttendance]);

  const editAttendanceOptions = useMemo(() => {
    const base = [
      {
        value: '',
        label: 'ไม่ระบุวันเข้างาน (เหมารายวันทั่วไป)',
        color: 'bg-slate-100 text-slate-700 border-slate-200',
        dotColor: 'bg-slate-400',
        workDate: ''
      }
    ];
    const targetStaffId = String(editAssigneeId || '').trim();
    if (!targetStaffId) return base;
    const matching = (Array.isArray(effectiveAttendance) ? effectiveAttendance : [])
      .filter(
        (r) =>
          r &&
          String(r.staff_id || '').trim() === targetStaffId &&
          isActiveAttendanceForDailyWage(r)
      )
      .sort((a, b) => String(b?.work_date || '').localeCompare(String(a?.work_date || '')));
    const seenIds = new Set();
    matching.forEach((r) => {
      const idStr = String(r.id || '').trim();
      if (!idStr || seenIds.has(idStr)) return;
      seenIds.add(idStr);
      base.push({
        value: idStr,
        label: formatAttendanceMatchLabel(r),
        color: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        dotColor: r.status === 'pending' ? 'bg-amber-500' : 'bg-emerald-500',
        workDate: String(r.work_date || '').slice(0, 10)
      });
    });
    const currentAttId = String(editAttendanceId || '').trim();
    if (currentAttId && !seenIds.has(currentAttId)) {
      const existingAtt = (Array.isArray(effectiveAttendance) ? effectiveAttendance : []).find(
        (r) => r && String(r.id || '').trim() === currentAttId
      );
      base.push({
        value: currentAttId,
        label: formatAttendanceMatchLabel(existingAtt, editAttendanceDate),
        color: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        dotColor: 'bg-indigo-500',
        workDate: String(existingAtt?.work_date || editAttendanceDate || '').slice(0, 10)
      });
    }
    return base;
  }, [effectiveAttendance, editAssigneeId, editAttendanceId, editAttendanceDate]);

  const tutorialTitleById = useMemo(() => {
    const map = {};
    (Array.isArray(effectiveTutorials) ? effectiveTutorials : []).forEach((t) => {
      if (t?.id && t?.title) {
        map[String(t.id)] = t.title;
      }
    });
    if (tutorial?.id && tutorial?.title) {
      map[String(tutorial.id)] = tutorial.title;
    }
    return map;
  }, [effectiveTutorials, tutorial]);

  const tutorialOptions = useMemo(() => {
    return (Array.isArray(effectiveTutorials) ? effectiveTutorials : [])
      .filter((t) => t && t.is_active !== false && t.id)
      .map((t) => ({
        id: String(t.id),
        value: String(t.id),
        label: t.title || 'ไม่มีชื่อ',
        badge: t.code || t.category || '',
        sublabel: [
          t.category && t.code ? t.category : '',
          Number(t.default_unit_rate || 0) > 0
            ? `${formatMoneyTHB(t.default_unit_rate)}/${t.unit_label || 'ชิ้น'}`
            : ''
        ]
          .filter(Boolean)
          .join(' · '),
        keywords: `${t.title || ''} ${t.code || ''} ${t.category || ''} ${t.description || ''}`,
        raw: t
      }));
  }, [effectiveTutorials]);

  const staffComboboxOptions = useMemo(() => {
    return (Array.isArray(staffList) ? staffList : [])
      .filter((s) => s && s.is_active !== false && s.id)
      .map((s) => ({
        id: String(s.id),
        value: String(s.id),
        label: getStaffDisplayName(s),
        badge: s.role || '',
        sublabel: s.phone || '',
        keywords: `${s.full_name || ''} ${s.name || ''} ${s.nickname || ''} ${s.phone || ''}`,
        raw: s
      }));
  }, [staffList]);

  const fetchDetail = useCallback(
    async (opts = {}) => {
      const silent = Boolean(opts && typeof opts === 'object' && opts.silent === true);
      if (!isValidTaskId) {
        setIsLoading(false);
        setLoadError('ไม่พบรหัสงานที่ถูกต้อง');
        return;
      }
      if (silent && isFetchingRef.current) {
        pendingRefetchRef.current = true;
        return;
      }

      const reqId = ++fetchReqRef.current;
      isFetchingRef.current = true;
      if (!silent) {
        setIsLoading(true);
        setLoadError('');
      }

      try {
        const res = await loadWorkAssignmentDetail(cleanTaskId, {
          onCached: (cached) => {
            if (!isMountedRef.current || reqId !== fetchReqRef.current) return;
            if (cached) {
              hasDetailRef.current = true;
              setDetail((prev) => prev || cached);
              setIsLoading(false);
            }
          }
        });
        if (!isMountedRef.current || reqId !== fetchReqRef.current) return;
        if (res?.assignment) {
          hasDetailRef.current = true;
          setDetail((prev) => ({
            ...(prev || {}),
            ...res.assignment
          }));
          if (!isEditingTermsRef.current) {
            const row = res.assignment;
            const nextAssigneeId = row.assignee_staff_id ? String(row.assignee_staff_id) : '';
            const rowComp = resolveTaskCompensation(row, effectiveAttendanceRef.current);
            const rowIsDaily = row.compensation_type === 'daily_wage' || rowComp.isDailyWage;
            setEditTitle(row.title || '');
            setEditStatus(row.status || 'open');
            setEditAssigneeId(nextAssigneeId);
            setEditAssigneeSearch(
              nextAssigneeId
                ? row.assignee_name || staffNameByIdRef.current[nextAssigneeId] || ''
                : ''
            );
            setEditHoldForAssign(isHeldForAssignTask(row));
            setEditAssignedDate(row.assigned_date ? String(row.assigned_date).slice(0, 10) : '');
            setEditQty(String(row.quantity ?? 1));
            setEditUnitLabel(row.unit_label || 'ชิ้น');
            setEditRate(rowIsDaily ? '0' : String(row.unit_rate ?? 0));
            setEditCompensationType(rowIsDaily ? 'daily_wage' : 'piece_rate');
            setEditAttendanceId(
              row.attendance_id
                ? String(row.attendance_id)
                : rowComp.matchedAttendance?.id
                  ? String(rowComp.matchedAttendance.id)
                  : ''
            );
            setEditAttendanceDate(
              row.attendance_date
                ? String(row.attendance_date).slice(0, 10)
                : rowComp.attendanceDate || ''
            );
            setEditDeadline(toLocalDateTimeInput(row.deadline_at));
            setEditDescription(row.description || '');
          }
          setLoadError('');
        } else if (!hasDetailRef.current) {
          setLoadError('ไม่พบข้อมูลรายละเอียดงานนี้');
        }
        setLogs(Array.isArray(res?.logs) ? res.logs : []);
        setTutorial(res?.tutorial || null);
      } catch (err) {
        if (!isMountedRef.current || reqId !== fetchReqRef.current) return;
        const msg = sanitizeUserError(err, 'ไม่สามารถโหลดรายละเอียดงานได้');
        setLoadError(msg);
        if (!silent) {
          notify(msg, 'error');
        }
      } finally {
        if (reqId === fetchReqRef.current) {
          isFetchingRef.current = false;
        }
        if (isMountedRef.current && reqId === fetchReqRef.current) {
          setIsLoading(false);
          if (pendingRefetchRef.current) {
            pendingRefetchRef.current = false;
            fetchDetail({ silent: true });
          }
        }
      }
    },
    [cleanTaskId, isValidTaskId, notify]
  );

  useEffect(() => {
    if (!isOpen || !isValidTaskId) return;
    let cancelled = false;
    (async () => {
      await fetchDetail();
      if (!cancelled) {
        markWorkAssignmentRead(cleanTaskId, currentStaffId).catch(() => {});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, isValidTaskId, cleanTaskId, currentStaffId, fetchDetail]);

  useEffect(() => {
    if (!isOpen || !isValidTaskId || typeof window === 'undefined') return undefined;
    const handleWorkHubUpdated = (e) => {
      if (e?.detail?.action === 'read') return;
      const updatedId = e?.detail?.id;
      if (!updatedId || String(updatedId) === cleanTaskId) {
        fetchDetail({ silent: true });
      }
    };
    window.addEventListener('f2u_work_hub_updated', handleWorkHubUpdated);
    return () => {
      window.removeEventListener('f2u_work_hub_updated', handleWorkHubUpdated);
    };
  }, [isOpen, isValidTaskId, cleanTaskId, fetchDetail]);

  const hasUnsavedDraft = Boolean(
    rejectReason.trim() ||
      submissionNote.trim() ||
      submissionImages.length > 0 ||
      revisionNote.trim() ||
      revisionImages.length > 0 ||
      payoutNote.trim() ||
      payoutSlipUrl ||
      isEditingTerms ||
      showReassignBox
  );

  const { requestClose, closeConfirmDialog } = useModalCloseGuard({
    isOpen,
    onClose,
    shouldConfirm: hasUnsavedDraft,
    dirty: hasUnsavedDraft,
    disabled:
      Boolean(busyAction) ||
      isUploadingSubmission ||
      isUploadingRevision ||
      isUploadingSlip ||
      isUploadingSubImages ||
      isSavingTutorial
  });

  const task = detail || initialTask;
  const status = task?.status || 'open';
  const statusMeta = getTaskStatusMeta(task);
  const isHeldDraft = isHeldForAssignTask(task);
  const deadlineInfo = getDeadlineStatus(task?.deadline_at);
  const isFinalStatus = status === 'paid' || status === 'cancelled';
  const isUrgentDeadline =
    !isFinalStatus && (deadlineInfo.urgency === 'overdue' || deadlineInfo.urgency === 'urgent');

  const isOwner = isSameStaffIdentity(task?.assignee_staff_id, userProfile, staffList);

  const assigneeStaff = task?.assignee_staff_id
    ? staffById[String(task.assignee_staff_id)]
    : null;
  const assigneeLabel =
    task?.assignee_name ||
    getStaffDisplayName(assigneeStaff) ||
    (isOwner ? userProfile?.name || 'ฉัน' : '');

  const qty = Number(task?.quantity || 1);
  const rate = Number(task?.unit_rate || 0);
  const unitLabel = task?.unit_label || 'ชิ้น';
  const effectiveAmount = computeEffectiveAmount(task);
  const comp = useMemo(
    () => resolveTaskCompensation(task, effectiveAttendance),
    [task, effectiveAttendance]
  );

  const existingSubmissionImages = Array.isArray(task?.submission_images)
    ? task.submission_images.filter(Boolean)
    : [];
  const existingRevisionImages = Array.isArray(task?.revision_images)
    ? task.revision_images.filter(Boolean)
    : [];

  const subImages = useMemo(() => {
    const tutorialMedia = Array.isArray(tutorial?.media_items) ? tutorial.media_items : [];
    const taskMedia = Array.isArray(task?.media_snapshot) ? task.media_snapshot : [];
    const tutorialImageUrls = new Set(
      tutorialMedia
        .filter((m) => m?.type === 'image' && m?.url)
        .map((m) => String(m.url).trim())
    );

    const seen = new Set();
    const result = [];

    for (const item of taskMedia) {
      if (!item || item.type !== 'image' || !item.url) continue;
      const key = String(item.url).trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      result.push({
        url: item.url,
        title: item.title || '',
        removable: !tutorialImageUrls.has(key)
      });
    }

    for (const item of tutorialMedia) {
      if (!item || item.type !== 'image' || !item.url) continue;
      const key = String(item.url).trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      result.push({
        url: item.url,
        title: item.title || '',
        removable: false
      });
    }

    return result;
  }, [task?.media_snapshot, tutorial?.media_items]);

  const tutorialForViewer = useMemo(() => {
    if (!tutorial) return null;
    return {
      ...tutorial,
      media_items: (Array.isArray(tutorial.media_items) ? tutorial.media_items : []).filter(
        (m) => m?.type !== 'image'
      )
    };
  }, [tutorial]);

  const nonImageFallbackMedia = useMemo(() => {
    return (Array.isArray(task?.media_snapshot) ? task.media_snapshot : []).filter(
      (m) => m?.type !== 'image'
    );
  }, [task?.media_snapshot]);

  const sortedLogs = useMemo(() => {
    return [...(Array.isArray(logs) ? logs : [])].sort((a, b) =>
      String(a?.created_at || '').localeCompare(String(b?.created_at || ''))
    );
  }, [logs]);

  const handleUploadFiles = async (files, target) => {
    const fileList = Array.from(files || []).filter(Boolean);
    if (fileList.length === 0) return;

    const folderId =
      target === 'slip'
        ? slipsDriveFolderId || driveFolderId
        : driveFolderId || slipsDriveFolderId;

    if (target === 'submission') setIsUploadingSubmission(true);
    if (target === 'revision') setIsUploadingRevision(true);
    if (target === 'slip') setIsUploadingSlip(true);

    try {
      const uploaded = [];
      for (const file of fileList) {
        const res = await uploadTutorialImageToDrive(
          file,
          folderId,
          effectiveUploadUrl,
          'TASK',
          {
            entityId: task?.task_code || task?.id || 'TASK',
            part: target,
            itemId: makeShortUploadId()
          }
        );
        if (res?.url) uploaded.push(res.url);
      }

      if (target === 'submission') {
        setSubmissionImages((prev) => [...prev, ...uploaded]);
      } else if (target === 'revision') {
        setRevisionImages((prev) => [...prev, ...uploaded]);
      } else if (target === 'slip' && uploaded[0]) {
        setPayoutSlipUrl(uploaded[0]);
      }
      notify('อัปโหลดรูปภาพเรียบร้อยแล้ว', 'success');
    } catch (err) {
      notify(sanitizeUserError(err, 'อัปโหลดรูปภาพไม่สำเร็จ กรุณาลองใหม่'), 'error');
    } finally {
      if (target === 'submission') setIsUploadingSubmission(false);
      if (target === 'revision') setIsUploadingRevision(false);
      if (target === 'slip') setIsUploadingSlip(false);
    }
  };

  const refreshAfterMutation = async () => {
    await fetchDetail();
    onChanged?.();
  };

  const handleClaim = async () => {
    if (!task?.id) return;
    setBusyAction('claim');
    try {
      const res = await claimWorkAssignment(task.id);
      if (
        res?.ok === false ||
        res?.code === 'ALREADY_CLAIMED' ||
        res?.error === 'ALREADY_CLAIMED' ||
        res?.reason === 'ALREADY_CLAIMED'
      ) {
        notify('งานนี้มีเพื่อนร่วมงานกดรับไปแล้ว', 'warning');
        await refreshAfterMutation();
        return;
      }
      notify('รับงานเรียบร้อยแล้ว เริ่มดำเนินการได้เลย', 'success');
      await refreshAfterMutation();
    } catch (err) {
      const rawMsg = String(err?.message || '');
      if (rawMsg.includes('ALREADY_CLAIMED')) {
        notify('งานนี้มีเพื่อนร่วมงานกดรับไปแล้ว', 'warning');
      } else {
        notify(sanitizeUserError(err, 'ไม่สามารถกดรับงานนี้ได้ กรุณาลองใหม่'), 'error');
      }
      await refreshAfterMutation();
    } finally {
      setBusyAction('');
    }
  };

  const handleTransition = async ({ action, note = '', images = [], newAssignee = null, successMessage }) => {
    if (!task?.id) return;
    setBusyAction(action);
    try {
      await transitionWorkAssignment({
        assignmentId: task.id,
        action,
        note,
        images,
        newAssignee
      });
      if (action === 'reject') {
        setShowRejectBox(false);
        setRejectReason('');
      } else if (action === 'submit_review') {
        setSubmissionNote('');
        setSubmissionImages([]);
      } else if (action === 'request_revision') {
        setShowRevisionBox(false);
        setRevisionNote('');
        setRevisionImages([]);
      } else if (action === 'reassign') {
        setShowReassignBox(false);
        setReassignSearch('');
        setReassignStaffId('');
      } else if (action === 'mark_paid') {
        setPayoutNote('');
        setPayoutSlipUrl('');
      } else if (action === 'cancel') {
        setShowCancelConfirm(false);
      }
      notify(successMessage || 'อัปเดตสถานะงานเรียบร้อยแล้ว', 'success');
      await refreshAfterMutation();
    } catch (err) {
      if (action === 'cancel') {
        setShowCancelConfirm(false);
      }
      notify(sanitizeUserError(err, 'ไม่สามารถอัปเดตสถานะงานได้ กรุณาลองใหม่'), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleSaveInlineTerms = async () => {
    if (!task?.id) return;
    const cleanTitle = editTitle.trim();
    if (!cleanTitle) {
      notify('กรุณาระบุชื่องาน', 'warning');
      return;
    }
    const isDaily = editCompensationType === 'daily_wage';
    const qtyNum = Number(editQty);
    const rateNum = Number(editRate);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      notify('จำนวนชิ้นงานต้องมากกว่า 0', 'warning');
      return;
    }
    if (!isDaily && (!Number.isFinite(rateNum) || rateNum < 0)) {
      notify('ค่าตอบแทนต่อหน่วยต้องไม่ติดลบ', 'warning');
      return;
    }

    const finalRate = isDaily ? 0 : rateNum;
    const isHold = Boolean(editHoldForAssign && !editAssigneeId);
    const isClearedAssignee = isHold || editStatus === 'open';

    setBusyAction('edit_terms');
    try {
      await updateWorkAssignment(
        task.id,
        {
          title: cleanTitle,
          status: isHold ? 'assigned' : editStatus,
          assignee_staff_id: isClearedAssignee ? null : editAssigneeId || null,
          hold_for_assign: isHold,
          assigned_date: editAssignedDate ? editAssignedDate.slice(0, 10) : task.assigned_date,
          deadline_at: toIsoOrNull(editDeadline),
          quantity: qtyNum,
          unit_label: editUnitLabel.trim() || 'ชิ้น',
          unit_rate: finalRate,
          compensation_type: isDaily ? 'daily_wage' : 'piece_rate',
          attendance_id: isDaily && !isClearedAssignee ? editAttendanceId || null : null,
          attendance_date: isDaily && !isClearedAssignee ? editAttendanceDate || null : null,
          description: editDescription
        },
        {
          actorStaffId: currentStaffId || undefined,
          actorName,
          prevRow: task,
          staffNameById,
          tutorialTitleById,
          action: 'update'
        }
      );
      setIsEditingTerms(false);
      notify('บันทึกการแก้ไขข้อมูลงานแล้ว', 'success');
      await refreshAfterMutation();
    } catch (err) {
      notify(sanitizeUserError(err, 'ไม่สามารถบันทึกการแก้ไขงานได้'), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleSelectTutorial = async (opt) => {
    const t = opt?.raw;
    if (!t || !task?.id) return;
    setIsSavingTutorial(true);
    try {
      const prevTutorialUrls = new Set(
        (Array.isArray(tutorial?.media_items) ? tutorial.media_items : [])
          .map((m) => String(m?.url || '').trim())
          .filter(Boolean)
      );
      const existingCustomImages = (Array.isArray(task.media_snapshot) ? task.media_snapshot : [])
        .filter(
          (m) =>
            m &&
            m.type === 'image' &&
            m.url &&
            !prevTutorialUrls.has(String(m.url).trim())
        );
      const nextTutorialMedia = Array.isArray(t.media_items)
        ? t.media_items.filter((m) => m && m.url)
        : [];

      const seenUrls = new Set();
      const mergedMedia = [];
      for (const item of [...existingCustomImages, ...nextTutorialMedia]) {
        const key = String(item.url).trim();
        if (!key || seenUrls.has(key)) continue;
        seenUrls.add(key);
        mergedMedia.push(item);
      }

      const nextSteps = Array.isArray(t.steps) ? t.steps : [];
      const updated = await updateWorkAssignment(
        task.id,
        {
          tutorial_id: String(t.id),
          steps_snapshot: nextSteps,
          media_snapshot: mergedMedia
        },
        {
          actorStaffId: currentStaffId || undefined,
          actorName,
          prevRow: task,
          tutorialTitleById,
          action: 'update_tutorial',
          note: `เชื่อมตัวอย่างสอนทำ: ${t.title || ''}`
        }
      );

      setTutorial(t);
      setDetail((prev) => ({
        ...(prev || {}),
        ...(updated || {}),
        tutorial_id: String(t.id),
        steps_snapshot: nextSteps,
        media_snapshot: mergedMedia
      }));
      setShowTutorialPicker(false);
      setTutorialSearch('');
      notify('เชื่อมตัวอย่างสอนทำเรียบร้อยแล้ว', 'success');
      await refreshAfterMutation();
    } catch (err) {
      notify(sanitizeUserError(err, 'ไม่สามารถเชื่อมตัวอย่างสอนทำได้ กรุณาลองใหม่'), 'error');
    } finally {
      setIsSavingTutorial(false);
    }
  };

  const handleUploadSubImages = async (files) => {
    const fileList = Array.from(files || []).filter(Boolean);
    if (fileList.length === 0 || !task?.id) return;
    setIsUploadingSubImages(true);
    try {
      const uploadedItems = [];
      for (const file of fileList) {
        const res = await uploadTutorialImageToDrive(
          file,
          driveFolderId || slipsDriveFolderId,
          effectiveUploadUrl,
          'TASK',
          {
            entityId: task?.task_code || task?.id || 'TASK',
            part: 'ref',
            itemId: makeShortUploadId()
          }
        );
        if (res?.url) {
          uploadedItems.push({
            id: makeShortUploadId(),
            type: 'image',
            url: res.url,
            title: ''
          });
        }
      }
      if (uploadedItems.length === 0) return;

      const currentMedia = Array.isArray(task.media_snapshot) ? task.media_snapshot : [];
      const nextMedia = [...currentMedia, ...uploadedItems];
      const updated = await updateWorkAssignment(
        task.id,
        {
          media_snapshot: nextMedia
        },
        {
          actorStaffId: currentStaffId || undefined,
          actorName,
          prevRow: task,
          action: 'update_media',
          note: `เพิ่มรูปภาพย่อย ${uploadedItems.length} รูป`
        }
      );
      setDetail((prev) => ({
        ...(prev || {}),
        ...(updated || {}),
        media_snapshot: nextMedia
      }));
      notify('เพิ่มรูปภาพย่อยเรียบร้อยแล้ว', 'success');
      await refreshAfterMutation();
    } catch (err) {
      notify(sanitizeUserError(err, 'อัปโหลดรูปภาพย่อยไม่สำเร็จ กรุณาลองใหม่'), 'error');
    } finally {
      setIsUploadingSubImages(false);
    }
  };

  const handleRemoveSubImage = async (targetUrl) => {
    if (!task?.id || !targetUrl) return;
    setBusyAction('remove_sub_image');
    try {
      const currentMedia = Array.isArray(task.media_snapshot) ? task.media_snapshot : [];
      const targetKey = String(targetUrl).trim();
      const nextMedia = currentMedia.filter(
        (item) => String(item?.url || '').trim() !== targetKey
      );
      const updated = await updateWorkAssignment(
        task.id,
        {
          media_snapshot: nextMedia
        },
        {
          actorStaffId: currentStaffId || undefined,
          actorName,
          prevRow: task,
          action: 'update_media',
          note: 'ลบรูปภาพย่อย 1 รูป'
        }
      );
      setDetail((prev) => ({
        ...(prev || {}),
        ...(updated || {}),
        media_snapshot: nextMedia
      }));
      notify('ลบรูปภาพย่อยแล้ว', 'success');
      await refreshAfterMutation();
    } catch (err) {
      notify(sanitizeUserError(err, 'ไม่สามารถลบรูปภาพย่อยได้ กรุณาลองใหม่'), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleConfirmDelete = async () => {
    if (!task?.id) return;
    setBusyAction('delete');
    try {
      await deleteWorkAssignment(task.id);
      setShowDeleteConfirm(false);
      notify('ลบรายการงานเรียบร้อยแล้ว', 'success');
      onChanged?.();
      onClose?.();
    } catch (err) {
      setShowDeleteConfirm(false);
      notify(sanitizeUserError(err, 'ไม่สามารถลบรายการงานได้ กรุณาลองใหม่'), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const canWorkerAct = !isManager || isOwner;
  const showOpenClaim = status === 'open' && !isHeldDraft && (!isManager || !task?.assignee_staff_id);
  const showAssignedOwnerActions = status === 'assigned' && isOwner && canWorkerAct;
  const showSubmitReviewActions =
    (status === 'in_progress' || status === 'revision_requested') && isOwner && canWorkerAct;

  const showManagerReviewActions = isManager && status === 'pending_review';
  const showManagerReassignActions =
    isManager && (status === 'rejected' || status === 'assigned' || status === 'in_progress');
  const showManagerPayoutActions = isManager && status === 'waiting_payout';
  const canManagerEditTerms = isManager;
  const canManagerCancel =
    isManager && !isFinalStatus && task?.payout_status !== 'paid' && !task?.settlement_id;
  const canManagerDelete = isManager;

  const projectDisplay = task?.project_id
    ? task?.project_name
      ? `[${task.project_id}] ${task.project_name}`
      : `[${task.project_id}]`
    : '';

  return (
    <>
      <ModalShell
        isOpen={isOpen}
        onClose={requestClose}
        closeOnBackdrop={!hasUnsavedDraft}
        size="max-w-3xl"
        title={task?.title || 'รายละเอียดงาน'}
        subtitle={
          task?.task_code || projectDisplay
            ? [task?.task_code, projectDisplay].filter(Boolean).join(' · ')
            : undefined
        }
        headerExtra={
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${statusMeta.badgeClass}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} aria-hidden="true" />
              <span>{statusMeta.label}</span>
            </span>
            {isManager && task?.project_id && typeof onOpenProject === 'function' && (
              <button
                type="button"
                onClick={() => {
                  const pid = task.project_id;
                  onClose?.();
                  onOpenProject(pid);
                }}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200/80 transition-colors cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>เปิดโปรเจกต์</span>
              </button>
            )}
          </div>
        }
        footer={
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              {canManagerCancel && (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => setShowCancelConfirm(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ยกเลิกงาน</span>
                </button>
              )}
              {canManagerDelete && (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => setShowDeleteConfirm(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ลบงาน</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isManager && task?.project_id && typeof onOpenProject === 'function' && (
                <button
                  type="button"
                  onClick={() => {
                    const pid = task.project_id;
                    onClose?.();
                    onOpenProject(pid);
                  }}
                  className="sm:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>เปิดโปรเจกต์</span>
                </button>
              )}
              <button
                type="button"
                onClick={requestClose}
                className="px-4 py-2 rounded-xl text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        }
      >
        {isLoading && !task ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
            <span className="text-sm font-semibold">กำลังโหลดรายละเอียดงาน...</span>
          </div>
        ) : loadError && !task ? (
          <div className="py-12 px-4 text-center flex flex-col items-center justify-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 border border-rose-200/80 flex items-center justify-center">
              <AlertCircle className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-sm">
              <p className="text-sm font-extrabold text-slate-800">{loadError}</p>
              <p className="text-xs text-slate-500">
                กรุณาลองโหลดข้อมูลอีกครั้ง หรือปิดหน้าต่างนี้แล้วเปิดใหม่อีกครั้ง
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
              <button
                type="button"
                onClick={() => fetchDetail()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ลองโหลดใหม่</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <span>ปิดหน้าต่าง</span>
              </button>
            </div>
          </div>
        ) : task ? (
          <div className="space-y-5 min-h-[380px]">
            {/* Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* Assignee */}
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70">
                <span className="text-[11px] font-bold text-slate-500 block mb-1">
                  ผู้รับผิดชอบ
                </span>
                {task.assignee_staff_id ? (
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-800">
                    <User className="w-4 h-4 text-indigo-500 shrink-0" aria-hidden="true" />
                    <span className="truncate">{assigneeLabel || 'พนักงาน'}</span>
                  </div>
                ) : isHeldDraft ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-300">
                    <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                    <span>รอจ่ายงาน (ซ่อนจากพนักงาน)</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-100 text-sky-800">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>งานว่าง</span>
                  </div>
                )}
              </div>

              {/* Deadline */}
              <div
                className={`p-3 rounded-2xl border ${
                  isUrgentDeadline
                    ? 'bg-rose-50/70 border-rose-200'
                    : 'bg-slate-50 border-slate-200/70'
                }`}
              >
                <span className="text-[11px] font-bold text-slate-500 block mb-1">
                  กำหนดส่งมอบ
                </span>
                <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-800">
                  <Clock
                    className={`w-4 h-4 shrink-0 ${
                      isUrgentDeadline ? 'text-rose-600' : 'text-slate-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span className={isUrgentDeadline ? 'text-rose-700' : 'text-slate-800'}>
                    {task.deadline_at ? formatDate(task.deadline_at) : 'ไม่ระบุ'}
                  </span>
                </div>
                {task.deadline_at && (
                  <span
                    className={`inline-block mt-1 text-[11px] font-bold ${
                      isUrgentDeadline ? 'text-rose-600' : 'text-slate-500'
                    }`}
                  >
                    {deadlineInfo.label}
                  </span>
                )}
              </div>

              {/* Wage Summary (Worker-safe: ONLY task rate & total) */}
              <div
                className={`p-3 rounded-2xl border ${
                  comp.isDailyWage
                    ? 'bg-indigo-50/60 border-indigo-200/70'
                    : 'bg-emerald-50/60 border-emerald-200/70'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span
                    className={`text-[11px] font-bold ${
                      comp.isDailyWage ? 'text-indigo-800' : 'text-emerald-800'
                    }`}
                  >
                    จำนวนและค่าตอบแทน
                  </span>
                  {canManagerEditTerms && !isEditingTerms && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextAssigneeId = task.assignee_staff_id
                          ? String(task.assignee_staff_id)
                          : '';
                        const nextIsDaily =
                          task.compensation_type === 'daily_wage' || comp.isDailyWage;
                        setEditTitle(task.title || '');
                        setEditStatus(task.status || 'open');
                        setEditAssigneeId(nextAssigneeId);
                        setEditAssigneeSearch(
                          nextAssigneeId
                            ? task.assignee_name ||
                                staffNameById[nextAssigneeId] ||
                                assigneeLabel ||
                                ''
                            : ''
                        );
                        setEditHoldForAssign(isHeldForAssignTask(task));
                        setEditAssignedDate(
                          task.assigned_date ? String(task.assigned_date).slice(0, 10) : ''
                        );
                        setEditQty(String(task.quantity ?? 1));
                        setEditUnitLabel(task.unit_label || 'ชิ้น');
                        setEditRate(nextIsDaily ? '0' : String(task.unit_rate ?? 0));
                        setEditCompensationType(nextIsDaily ? 'daily_wage' : 'piece_rate');
                        setEditAttendanceId(
                          task.attendance_id
                            ? String(task.attendance_id)
                            : comp.matchedAttendance?.id
                              ? String(comp.matchedAttendance.id)
                              : ''
                        );
                        setEditAttendanceDate(
                          task.attendance_date
                            ? String(task.attendance_date).slice(0, 10)
                            : comp.attendanceDate || ''
                        );
                        setEditDeadline(toLocalDateTimeInput(task.deadline_at));
                        setEditDescription(task.description || '');
                        setIsEditingTerms(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" aria-hidden="true" />
                      <span>แก้ไข</span>
                    </button>
                  )}
                </div>

                {comp.isDailyWage ? (
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-extrabold bg-indigo-100 text-indigo-800 border border-indigo-200">
                        ค่าตอบแทนรายวัน
                      </span>
                      {comp.isAutoMatched && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-white/80 text-indigo-700 border border-indigo-200/80">
                          อัตโนมัติ
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-semibold text-indigo-700">
                      {comp.attendanceLabel
                        ? `เข้างาน ${comp.attendanceLabel}`
                        : 'ยังไม่ผูกวันเข้างาน'}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-600 tabular-nums">
                      จำนวน {qty.toLocaleString('th-TH')} {unitLabel}
                    </p>
                  </div>
                ) : comp.isPendingRate ? (
                  <div>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-extrabold bg-amber-100 text-amber-900">
                      รอแจ้งค่าตอบแทน
                    </span>
                    <p className="text-[11px] font-semibold text-slate-600 mt-1 tabular-nums">
                      จำนวน {qty.toLocaleString('th-TH')} {unitLabel}
                    </p>
                  </div>
                ) : (
                  <div>
                    <div
                      className={`text-base font-black tabular-nums ${
                        status === 'rejected' || status === 'cancelled'
                          ? 'text-slate-400 line-through'
                          : 'text-emerald-800'
                      }`}
                    >
                      {formatMoneyTHB(
                        status === 'rejected' || status === 'cancelled' ? 0 : effectiveAmount
                      )}
                    </div>
                    <p className="text-[11px] font-semibold text-slate-600 tabular-nums">
                      {qty.toLocaleString('th-TH')} {unitLabel} × {formatMoneyTHB(rate)}/{unitLabel}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Assigned Date subtle line */}
            {task.assigned_date && (
              <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                <CalendarDays className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>วันที่จ่ายงาน: {formatThaiShortDate(task.assigned_date)}</span>
              </div>
            )}

            {/* Manager Inline Edit Panel (Full Fields) */}
            {canManagerEditTerms && isEditingTerms && (
              <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold text-indigo-900">
                    แก้ไขรายละเอียดงานทั้งหมด
                  </h4>
                  <button
                    type="button"
                    onClick={() => setIsEditingTerms(false)}
                    className="text-xs font-bold text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                </div>

                {/* Row 1: Title & Status */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      ชื่องาน
                    </label>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder="ระบุชื่องาน"
                      className="w-full h-10 px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      สถานะงาน
                    </label>
                    <StatusDropdown
                      value={editStatus}
                      options={statusDropdownOptions}
                      size="sm"
                      ariaLabel="สถานะงาน"
                      onChange={(val) => {
                        setEditStatus(val);
                        if (val === 'open') {
                          setEditAssigneeId('');
                          setEditAssigneeSearch('');
                          setEditAttendanceId('');
                          setEditAttendanceDate('');
                          setEditHoldForAssign(false);
                        }
                      }}
                    />
                  </div>
                </div>

                {/* Row 2: Assignee, Assigned Date & Deadline */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <label className="block text-xs font-bold text-slate-700">
                        ผู้รับผิดชอบ
                      </label>
                      {!editAssigneeId &&
                        (editHoldForAssign ? (
                          <span className="text-[10px] font-bold text-slate-600">
                            รอจ่ายงาน (ซ่อนจากพนักงาน)
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-sky-700">
                            งานว่าง (เปิดรับทุกคน)
                          </span>
                        ))}
                    </div>
                    <DbCombobox
                      value={editAssigneeSearch}
                      selectedValue={editAssigneeId}
                      options={staffComboboxOptions}
                      placeholder="เว้นว่าง = งานว่าง"
                      onChange={(val) => {
                        setEditAssigneeSearch(val);
                        if (!val) {
                          setEditAssigneeId('');
                          setEditAttendanceId('');
                          setEditAttendanceDate('');
                        }
                      }}
                      onSelectOption={(opt) => {
                        const nextStaffId = opt?.value || '';
                        setEditAssigneeId(nextStaffId);
                        setEditAssigneeSearch(opt?.label || '');
                        if (nextStaffId) {
                          setEditHoldForAssign(false);
                        }
                        if (nextStaffId !== editAssigneeId) {
                          if (editCompensationType === 'daily_wage' && nextStaffId) {
                            const matched = findAutoMatchAttendance(
                              effectiveAttendance,
                              nextStaffId,
                              editAssignedDate
                            );
                            setEditAttendanceId(matched ? String(matched.id || '') : '');
                            setEditAttendanceDate(
                              matched ? String(matched.work_date || '').slice(0, 10) : ''
                            );
                          } else {
                            setEditAttendanceId('');
                            setEditAttendanceDate('');
                          }
                        }
                      }}
                    />
                    <label className="mt-1.5 flex items-start gap-2 px-2.5 py-2 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 transition cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editHoldForAssign}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setEditHoldForAssign(checked);
                          if (checked) {
                            setEditAssigneeId('');
                            setEditAssigneeSearch('');
                            setEditAttendanceId('');
                            setEditAttendanceDate('');
                            setEditStatus('assigned');
                          } else if (!editAssigneeId) {
                            setEditStatus('open');
                          }
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                      />
                      <span className="min-w-0 leading-tight">
                        <span className="block text-[11px] font-extrabold text-slate-800">
                          ลงงานไว้ก่อน (รอจ่ายงาน)
                        </span>
                        <span className="block text-[10px] font-medium text-slate-500 mt-0.5">
                          ซ่อนจากหน้างานว่างพนักงาน และยังไม่แจ้งเตือน LINE
                        </span>
                      </span>
                    </label>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      วันที่จ่ายงาน
                    </label>
                    <ModernDateTimePicker
                      value={editAssignedDate}
                      onChange={(e) => setEditAssignedDate(e?.target?.value || '')}
                      hasTime={false}
                      placeholder="เลือกวันที่จ่ายงาน"
                      compact
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      กำหนดส่งมอบ
                    </label>
                    <ModernDateTimePicker
                      value={editDeadline}
                      onChange={(e) => setEditDeadline(e?.target?.value || '')}
                      hasTime={true}
                      placeholder="เลือกวันเวลาส่งมอบ"
                      compact
                    />
                  </div>
                </div>

                {/* Row 3A: Compensation Type Toggle */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    รูปแบบค่าตอบแทน
                  </label>
                  <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200 gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditCompensationType('piece_rate');
                        setEditAttendanceId('');
                        setEditAttendanceDate('');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                        editCompensationType !== 'daily_wage'
                          ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      รายชิ้น
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditCompensationType('daily_wage');
                        setEditRate('0');
                        if (!editAttendanceId && editAssigneeId) {
                          const matched = findAutoMatchAttendance(
                            effectiveAttendance,
                            editAssigneeId,
                            editAssignedDate
                          );
                          if (matched) {
                            setEditAttendanceId(String(matched.id || ''));
                            setEditAttendanceDate(String(matched.work_date || '').slice(0, 10));
                          }
                        }
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                        editCompensationType === 'daily_wage'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      ค่าตอบแทนรายวัน
                    </button>
                  </div>
                </div>

                {/* Row 3B: Quantity, Unit Label & Unit Rate / Daily Wage Info */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      จำนวน
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={editQty}
                      onChange={(e) => setEditQty(e.target.value)}
                      className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      หน่วยนับ
                    </label>
                    <input
                      type="text"
                      value={editUnitLabel}
                      onChange={(e) => setEditUnitLabel(e.target.value)}
                      placeholder="ชิ้น"
                      className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  {editCompensationType === 'daily_wage' ? (
                    <div className="flex flex-col justify-end">
                      <div className="px-3 py-2.5 rounded-xl bg-indigo-100/70 border border-indigo-200 text-indigo-900 text-xs font-extrabold">
                        รวมอยู่ในค่าแรงรายวันแล้ว (฿0 รายชิ้น)
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        ค่าตอบแทน / หน่วย (฿)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={editRate}
                        onChange={(e) => setEditRate(e.target.value)}
                        className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                    </div>
                  )}
                </div>

                {/* Row 3C: Attendance Match Picker (Daily Wage only) */}
                {editCompensationType === 'daily_wage' && (
                  <div className="space-y-1.5 p-3 rounded-xl bg-white border border-indigo-200/80">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="block text-xs font-bold text-indigo-900">
                        วันเข้างานที่จับคู่
                      </label>
                      {!editAssigneeId && (
                        <span className="text-[11px] font-semibold text-indigo-600">
                          เลือกผู้รับผิดชอบด้านบนเพื่อเลือกวันเข้างาน
                        </span>
                      )}
                    </div>
                    <StatusDropdown
                      size="sm"
                      ariaLabel="วันเข้างานที่จับคู่"
                      value={editAttendanceId}
                      options={editAttendanceOptions}
                      onChange={(nextVal) => {
                        const opt = editAttendanceOptions.find(
                          (o) => String(o.value) === String(nextVal)
                        );
                        setEditAttendanceId(nextVal || '');
                        setEditAttendanceDate(opt?.workDate || '');
                      }}
                    />
                  </div>
                )}

                {/* Row 4: Description / Notes */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    รายละเอียด / หมายเหตุ
                  </label>
                  <input
                    type="text"
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    placeholder="ระบุรายละเอียดเพิ่มเติม (ไม่บังคับ)"
                    className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs font-bold text-indigo-800 tabular-nums">
                    ยอดรวมใหม่:{' '}
                    {editCompensationType === 'daily_wage'
                      ? 'ค่าตอบแทนรายวัน (฿0 รายชิ้น)'
                      : Number(editRate || 0) === 0
                        ? 'รอแจ้งค่าตอบแทน'
                        : formatMoneyTHB(Number(editQty || 0) * Number(editRate || 0))}
                  </span>
                  <button
                    type="button"
                    disabled={busyAction === 'edit_terms'}
                    onClick={handleSaveInlineTerms}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'edit_terms' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>บันทึกการแก้ไข</span>
                  </button>
                </div>
              </div>
            )}

            {/* Rejection Banner */}
            {status === 'rejected' && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-rose-800 font-extrabold text-sm">
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>พนักงานปฏิเสธงานนี้</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                    ค่าจ้างถูกตัดเป็น ฿0
                  </span>
                </div>
                {task.rejection_reason && (
                  <p className="text-sm text-rose-900 font-medium whitespace-pre-wrap">
                    เหตุผล: {task.rejection_reason}
                  </p>
                )}
              </div>
            )}

            {/* Revision Banner */}
            {(task.revision_note || existingRevisionImages.length > 0) && (
              <div className="p-4 rounded-2xl bg-orange-50 border border-orange-200 space-y-2.5">
                <div className="flex items-center gap-2 text-orange-800 font-extrabold text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>รายการที่ต้องแก้ไข</span>
                </div>
                {task.revision_note && (
                  <p className="text-sm text-orange-950 font-medium whitespace-pre-wrap">
                    {task.revision_note}
                  </p>
                )}
                {existingRevisionImages.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {existingRevisionImages.map((imgUrl, idx) => (
                      <button
                        key={`${imgUrl}-${idx}`}
                        type="button"
                        onClick={() =>
                          setViewerState({
                            images: existingRevisionImages,
                            initialIndex: idx,
                            title: 'รูปประกอบการส่งแก้ไข'
                          })
                        }
                        className="w-20 h-20 rounded-xl overflow-hidden border border-orange-200 bg-white hover:opacity-90 transition cursor-pointer"
                      >
                        <img
                          src={processImageUrl(imgUrl)}
                          alt={`จุดแก้ไข ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Embedded Tutorial & Task Sub-Images */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/40 p-3.5 sm:p-4 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <BookOpen
                    className="w-4 h-4 text-[var(--theme-main)] shrink-0"
                    aria-hidden="true"
                  />
                  <h3 className="text-sm font-extrabold text-slate-800">
                    ตัวอย่างสอนทำ &amp; รูปภาพย่อย
                  </h3>
                </div>

                {isManager && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <input
                      ref={subImageFileRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        handleUploadSubImages(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      disabled={isSavingTutorial || Boolean(busyAction)}
                      onClick={() => setShowTutorialPicker((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-50 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{tutorial ? 'เปลี่ยนตัวอย่างสอนทำ' : 'เลือกตัวอย่างสอนทำ'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isUploadingSubImages || Boolean(busyAction)}
                      onClick={() => subImageFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isUploadingSubImages ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>เพิ่มรูปภาพย่อย</span>
                    </button>
                  </div>
                )}
              </div>

              {isManager && showTutorialPicker && (
                <div className="p-3 rounded-xl bg-white border border-indigo-200/80 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-indigo-900">
                      ค้นหาและเลือกตัวอย่างสอนทำเพื่อเชื่อมกับงานนี้
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowTutorialPicker(false);
                        setTutorialSearch('');
                      }}
                      className="text-xs font-bold text-slate-500 hover:text-slate-700 cursor-pointer"
                    >
                      ปิด
                    </button>
                  </div>
                  <DbCombobox
                    value={tutorialSearch}
                    selectedValue={tutorial?.id ? String(tutorial.id) : ''}
                    options={tutorialOptions}
                    disabled={isSavingTutorial}
                    placeholder="พิมพ์ชื่อหรือรหัสตัวอย่างสอนทำ..."
                    emptyText="ไม่พบตัวอย่างสอนทำที่ตรงกัน"
                    onChange={(val) => setTutorialSearch(val)}
                    onSelectOption={handleSelectTutorial}
                  />
                  {isSavingTutorial && (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>กำลังเชื่อมตัวอย่างสอนทำ...</span>
                    </div>
                  )}
                </div>
              )}

              {/* Sub-section 1: รูปภาพย่อย */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-700">
                    รูปภาพย่อย ({subImages.length})
                  </span>
                </div>

                {subImages.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {subImages.map((img, idx) => (
                      <div
                        key={img.url}
                        className="relative group aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-white"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setViewerState({
                              images: subImages.map((item) => item.url),
                              initialIndex: idx,
                              title: 'รูปภาพย่อยประกอบงาน'
                            })
                          }
                          className="w-full h-full block cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-main)]"
                        >
                          <img
                            src={processImageUrl(img.url)}
                            alt={img.title || `รูปภาพย่อย ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                          />
                        </button>
                        {img.removable && isManager && (
                          <button
                            type="button"
                            aria-label="ลบรูปภาพย่อย"
                            disabled={busyAction === 'remove_sub_image'}
                            onClick={() => handleRemoveSubImage(img.url)}
                            className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-rose-600 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl bg-slate-100/90 border border-dashed border-slate-200 px-3.5 py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-12 h-9 rounded-lg bg-slate-200/80 flex items-center justify-center text-[11px] font-bold text-slate-500 shrink-0">
                        photo
                      </div>
                      <span className="text-xs font-semibold text-slate-500">
                        ยังไม่มีรูปภาพย่อย
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Sub-section 2: ตัวอย่างสอนทำ */}
              <div className="space-y-2.5 pt-2.5 border-t border-slate-200/70">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-extrabold text-slate-700">ตัวอย่างสอนทำ</span>
                  {tutorial?.title && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--theme-light)] text-[var(--theme-ink)] border border-[var(--theme-main)]/20 max-w-full truncate">
                      {tutorial.title}
                    </span>
                  )}
                </div>
                <TutorialViewerContent
                  tutorial={tutorialForViewer}
                  fallbackSteps={Array.isArray(task.steps_snapshot) ? task.steps_snapshot : []}
                  fallbackMedia={nonImageFallbackMedia}
                  fallbackDescription={task.description || ''}
                  compact
                />
              </div>
            </div>

            {/* Submitted Work Proofs */}
            {(task.submission_note || existingSubmissionImages.length > 0) && (
              <div className="p-4 rounded-2xl bg-violet-50/60 border border-violet-200/80 space-y-2.5">
                <div className="flex items-center gap-2 text-violet-900 font-extrabold text-sm">
                  <ImageIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>หลักฐานการส่งตรวจงาน</span>
                </div>
                {task.submission_note && (
                  <p className="text-sm text-slate-800 whitespace-pre-wrap">
                    {task.submission_note}
                  </p>
                )}
                {existingSubmissionImages.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {existingSubmissionImages.map((imgUrl, idx) => (
                      <button
                        key={`${imgUrl}-${idx}`}
                        type="button"
                        onClick={() =>
                          setViewerState({
                            images: existingSubmissionImages,
                            initialIndex: idx,
                            title: 'หลักฐานส่งตรวจงาน'
                          })
                        }
                        className="w-20 h-20 rounded-xl overflow-hidden border border-violet-200 bg-white hover:opacity-90 transition cursor-pointer"
                      >
                        <img
                          src={processImageUrl(imgUrl)}
                          alt={`หลักฐานส่งงาน ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Payout Slip Proof (when paid) */}
            {task.payout_slip_url && (
              <div className="p-4 rounded-2xl bg-teal-50/60 border border-teal-200/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Receipt className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-extrabold text-teal-900">สลิปการจ่ายค่าตอบแทน</p>
                    {task.paid_at && (
                      <p className="text-xs text-teal-700">
                        จ่ายเมื่อ {formatDate(task.paid_at)}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setViewerState({
                      images: [task.payout_slip_url],
                      initialIndex: 0,
                      title: 'สลิปการจ่ายค่าตอบแทน'
                    })
                  }
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-teal-800 border border-teal-200 hover:bg-teal-100/60 transition cursor-pointer"
                >
                  ดูสลิป
                </button>
              </div>
            )}

            {/* ==================== WORKER ACTIONS ==================== */}
            {showOpenClaim && (
              <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-extrabold text-sky-900">งานนี้เปิดรับอยู่ในคิวงานว่าง</p>
                  <p className="text-xs text-sky-700">
                    กดรับงานเพื่อจองสิทธิ์และเริ่มดำเนินการทันที
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyAction === 'claim'}
                  onClick={handleClaim}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-extrabold bg-[var(--theme-main)] hover:bg-[var(--theme-hover)] text-[var(--theme-on-main)] shadow-sm transition active:scale-95 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {busyAction === 'claim' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Hand className="w-4 h-4" />
                  )}
                  <span>รับงานนี้</span>
                </button>
              </div>
            )}

            {showAssignedOwnerActions && (
              <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200 space-y-3">
                <p className="text-sm font-extrabold text-indigo-950">
                  คุณได้รับมอบหมายงานนี้ กรุณายืนยันการรับงาน
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      handleTransition({
                        action: 'accept',
                        successMessage: 'ยอมรับงานแล้ว เริ่มดำเนินการได้เลย'
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'accept' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>ยอมรับงาน</span>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => setShowRejectBox((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold bg-white text-rose-700 border border-rose-200 hover:bg-rose-50 transition cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>ปฏิเสธงาน</span>
                  </button>
                </div>

                {showRejectBox && (
                  <div className="pt-2 space-y-2">
                    <textarea
                      rows={3}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="ระบุเหตุผลที่ปฏิเสธงาน เช่น ติดคิวงานอื่น หรือไม่สะดวกทำในเวลานี้..."
                      className="w-full px-3.5 py-2.5 bg-white border border-rose-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-400"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowRejectBox(false);
                          setRejectReason('');
                        }}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === 'reject' || !rejectReason.trim()}
                        onClick={() =>
                          handleTransition({
                            action: 'reject',
                            note: rejectReason.trim(),
                            successMessage: 'บันทึกการปฏิเสธงานเรียบร้อยแล้ว'
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 cursor-pointer"
                      >
                        {busyAction === 'reject' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>ยืนยันปฏิเสธงาน</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {showSubmitReviewActions && (
              <div className="p-4 rounded-2xl bg-violet-50/60 border border-violet-200 space-y-3">
                <h4 className="text-sm font-extrabold text-violet-950">ส่งตรวจงาน</h4>
                <textarea
                  rows={3}
                  value={submissionNote}
                  onChange={(e) => setSubmissionNote(e.target.value)}
                  placeholder="บันทึกหมายเหตุการส่งงาน เช่น ประกอบครบเรียบร้อย พร้อมส่งมอบ..."
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400"
                />

                <div className="space-y-2">
                  <input
                    ref={submitFileRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      handleUploadFiles(e.target.files, 'submission');
                      e.target.value = '';
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isUploadingSubmission}
                      onClick={() => submitFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white text-violet-800 border border-violet-200 hover:bg-violet-100/60 transition cursor-pointer disabled:opacity-50"
                    >
                      {isUploadingSubmission ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>แนบรูปผลงาน</span>
                    </button>
                    <span className="text-xs text-slate-500">
                      แนบได้หลายรูปเพื่อความชัดเจนในการตรวจสอบ
                    </span>
                  </div>

                  {submissionImages.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {submissionImages.map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className="relative w-20 h-20 rounded-xl overflow-hidden border border-violet-200 bg-white group"
                        >
                          <img
                            src={processImageUrl(url)}
                            alt={`รูปแนบส่งตรวจ ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover cursor-pointer"
                            onClick={() =>
                              setViewerState({
                                images: submissionImages,
                                initialIndex: idx,
                                title: 'รูปแนบส่งตรวจงาน'
                              })
                            }
                          />
                          <button
                            type="button"
                            aria-label="ลบรูป"
                            onClick={() =>
                              setSubmissionImages((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-slate-900/70 text-white flex items-center justify-center hover:bg-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={Boolean(busyAction) || isUploadingSubmission}
                    onClick={() =>
                      handleTransition({
                        action: 'submit_review',
                        note: submissionNote.trim(),
                        images: submissionImages,
                        successMessage: 'ส่งตรวจงานเรียบร้อยแล้ว รอผู้ดูแลตรวจสอบ'
                      })
                    }
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-extrabold bg-violet-600 hover:bg-violet-700 text-white shadow-sm transition cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'submit_review' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>ส่งตรวจงาน</span>
                  </button>
                </div>
              </div>
            )}

            {/* ==================== MANAGER ACTIONS ==================== */}
            {showManagerReviewActions && (
              <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-3">
                <h4 className="text-sm font-extrabold text-emerald-950">
                  ตรวจสอบผลงานที่ส่งมา
                </h4>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      handleTransition({
                        action: 'approve',
                        successMessage: 'อนุมัติตรวจผ่านแล้ว เปลี่ยนสถานะเป็นรอจ่ายเงิน'
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'approve' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>อนุมัติตรวจผ่าน (เสร็จสิ้น/รอจ่าย)</span>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => setShowRevisionBox((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold bg-white text-orange-700 border border-orange-300 hover:bg-orange-50 transition cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>ส่งกลับแก้ไข</span>
                  </button>
                </div>

                {showRevisionBox && (
                  <div className="pt-2 space-y-2.5 border-t border-emerald-200/70">
                    <textarea
                      rows={3}
                      value={revisionNote}
                      onChange={(e) => setRevisionNote(e.target.value)}
                      placeholder="ระบุจุดที่ต้องการให้แก้ไขอย่างชัดเจน..."
                      className="w-full px-3.5 py-2.5 bg-white border border-orange-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-400"
                    />

                    <input
                      ref={revisionFileRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        handleUploadFiles(e.target.files, 'revision');
                        e.target.value = '';
                      }}
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isUploadingRevision}
                        onClick={() => revisionFileRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-orange-800 border border-orange-200 hover:bg-orange-50 cursor-pointer disabled:opacity-50"
                      >
                        {isUploadingRevision ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>แนบรูปชี้จุดแก้ไข (ถ้ามี)</span>
                      </button>
                    </div>

                    {revisionImages.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {revisionImages.map((url, idx) => (
                          <div
                            key={`${url}-${idx}`}
                            className="relative w-16 h-16 rounded-xl overflow-hidden border border-orange-200 bg-white"
                          >
                            <img
                              src={processImageUrl(url)}
                              alt={`รูปชี้จุดแก้ไข ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              aria-label="ลบรูป"
                              onClick={() =>
                                setRevisionImages((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-slate-900/70 text-white flex items-center justify-center hover:bg-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowRevisionBox(false);
                          setRevisionNote('');
                          setRevisionImages([]);
                        }}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="button"
                        disabled={
                          busyAction === 'request_revision' ||
                          isUploadingRevision ||
                          !revisionNote.trim()
                        }
                        onClick={() =>
                          handleTransition({
                            action: 'request_revision',
                            note: revisionNote.trim(),
                            images: revisionImages,
                            successMessage: 'ส่งงานกลับให้พนักงานแก้ไขแล้ว'
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white disabled:opacity-50 cursor-pointer"
                      >
                        {busyAction === 'request_revision' && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>ยืนยันส่งแก้ไข</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {showManagerReassignActions && (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wide">
                  จัดการผู้รับผิดชอบ
                </h4>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      handleTransition({
                        action: 'reopen',
                        successMessage: 'ปล่อยงานเป็นงานว่างเรียบร้อยแล้ว'
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 transition cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'reopen' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>ปล่อยเป็นงานว่าง</span>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => setShowReassignBox((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-50 transition cursor-pointer disabled:opacity-50"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>มอบหมายคนใหม่</span>
                  </button>
                </div>

                {showReassignBox && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                    <div className="flex-1">
                      <DbCombobox
                        value={reassignSearch}
                        selectedValue={reassignStaffId}
                        options={staffComboboxOptions}
                        placeholder="ค้นหาชื่อพนักงานที่ต้องการมอบหมาย..."
                        onChange={(val) => {
                          setReassignSearch(val);
                          if (!val) setReassignStaffId('');
                        }}
                        onSelectOption={(opt) => {
                          setReassignStaffId(opt?.value || '');
                          setReassignSearch(opt?.label || '');
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={busyAction === 'reassign' || !reassignStaffId}
                      onClick={() =>
                        handleTransition({
                          action: 'reassign',
                          newAssignee: reassignStaffId,
                          successMessage: 'มอบหมายงานให้พนักงานใหม่เรียบร้อยแล้ว'
                        })
                      }
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {busyAction === 'reassign' && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      <span>ยืนยันมอบหมาย</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {showManagerPayoutActions && (
              <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200 space-y-3">
                <h4 className="text-sm font-extrabold text-teal-950">
                  บันทึกการจ่ายค่าตอบแทน
                </h4>
                <input
                  type="text"
                  value={payoutNote}
                  onChange={(e) => setPayoutNote(e.target.value)}
                  placeholder="หมายเหตุการจ่ายเงิน (ไม่บังคับ) เช่น โอนพร้อมเพย์แล้ว..."
                  className="w-full px-3.5 py-2.5 bg-white border border-teal-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                />

                <input
                  ref={slipFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleUploadFiles(e.target.files, 'slip');
                    e.target.value = '';
                  }}
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isUploadingSlip}
                      onClick={() => slipFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white text-teal-800 border border-teal-200 hover:bg-teal-100/50 cursor-pointer disabled:opacity-50"
                    >
                      {isUploadingSlip ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{payoutSlipUrl ? 'เปลี่ยนสลิปโอนเงิน' : 'แนบสลิปโอนเงิน (ไม่บังคับ)'}</span>
                    </button>

                    {payoutSlipUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setViewerState({
                            images: [payoutSlipUrl],
                            initialIndex: 0,
                            title: 'ตัวอย่างสลิปโอนเงิน'
                          })
                        }
                        className="text-xs font-bold text-teal-700 underline cursor-pointer"
                      >
                        ดูรูปสลิป
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={Boolean(busyAction) || isUploadingSlip}
                    onClick={() =>
                      handleTransition({
                        action: 'mark_paid',
                        note: payoutNote.trim(),
                        images: payoutSlipUrl ? [payoutSlipUrl] : [],
                        successMessage: 'บันทึกจ่ายค่าตอบแทนสำเร็จแล้ว'
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-extrabold bg-teal-600 hover:bg-teal-700 text-white shadow-sm transition cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'mark_paid' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Receipt className="w-4 h-4" />
                    )}
                    <span>บันทึกจ่ายสำเร็จ</span>
                  </button>
                </div>
              </div>
            )}

            {/* ==================== AUDIT TIMELINE ==================== */}
            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-700 uppercase tracking-wide">
                <History className="w-4 h-4 text-slate-400" aria-hidden="true" />
                <span>ประวัติการดำเนินการ ({sortedLogs.length})</span>
              </div>

              {sortedLogs.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">ยังไม่มีประวัติการดำเนินการ</p>
              ) : (
                <ol className="space-y-2 border-l-2 border-slate-200 ml-2 pl-4">
                  {sortedLogs.map((log, idx) => {
                    const actionKey = String(log.action || '').toLowerCase();
                    const actionLabel = LOG_ACTION_LABELS[actionKey] || log.action || 'อัปเดตสถานะ';
                    const actorStaff = log.actor_staff_id
                      ? staffById[String(log.actor_staff_id)]
                      : null;
                    const logActorName =
                      log.actor_name ||
                      log.meta?.actor_name ||
                      getStaffDisplayName(actorStaff) ||
                      (isSameStaffIdentity(log.actor_staff_id, userProfile, staffList)
                        ? userProfile?.name || 'ฉัน'
                        : String(log.actor_staff_id || '').trim()
                          ? 'ทีมงาน'
                          : 'ระบบ');
                    const sourceLabel = getSourceLabel(log.actor_source);
                    return (
                      <li key={log.id || idx} className="relative text-xs">
                        <span
                          aria-hidden="true"
                          className="w-2.5 h-2.5 rounded-full bg-indigo-500 ring-4 ring-white absolute -left-[21px] top-1"
                        />
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-extrabold text-slate-800">{actionLabel}</span>
                          <span className="text-slate-500">โดย {logActorName}</span>
                          <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                            {sourceLabel}
                          </span>
                          {log.created_at && (
                            <span className="text-slate-400 ml-auto font-mono text-[11px]">
                              {formatDate(log.created_at)}
                            </span>
                          )}
                        </div>
                        {log.note && (
                          <p className="text-slate-600 mt-0.5 whitespace-pre-wrap">{log.note}</p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </div>
        ) : null}
      </ModalShell>

      {/* Cancel Task Confirmation */}
      <ConfirmDialog
        isOpen={showCancelConfirm}
        type="danger"
        title="ยืนยันการยกเลิกงาน"
        message="เมื่อยกเลิกงานแล้ว ค่าตอบแทนของงานนี้จะถูกปรับเป็น ฿0 และไม่สามารถนำกลับมาทำต่อได้ ต้องการยกเลิกงานนี้หรือไม่?"
        confirmText="ยืนยันยกเลิกงาน"
        cancelText="กลับไป"
        isLoading={busyAction === 'cancel'}
        onCancel={() => setShowCancelConfirm(false)}
        onConfirm={() =>
          handleTransition({
            action: 'cancel',
            successMessage: 'ยกเลิกงานเรียบร้อยแล้ว'
          })
        }
      />

      {/* Permanent Delete Task Confirmation */}
      <ConfirmDialog
        isOpen={showDeleteConfirm}
        type="danger"
        title="ยืนยันการลบงานถาวร"
        message={
          status === 'paid' || task?.payout_status === 'paid' || Boolean(task?.settlement_id)
            ? 'งานนี้อยู่ในสถานะจ่ายเงินแล้ว การลบจะนำรายการ ประวัติ และต้นทุนค่างานออกจากระบบอย่างถาวรและไม่สามารถกู้คืนได้ ต้องการลบงานนี้หรือไม่?'
            : 'งานนี้และประวัติการดำเนินการจะถูกลบออกจากระบบอย่างถาวรและไม่สามารถกู้คืนได้ ต้องการลบงานนี้หรือไม่?'
        }
        confirmText="ลบงานถาวร"
        cancelText="กลับไป"
        isLoading={busyAction === 'delete'}
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={handleConfirmDelete}
      />

      {/* Unsaved draft close guard */}
      {closeConfirmDialog}

      {/* Fullscreen ImageViewer */}
      {viewerState && (
        <ImageViewer
          images={viewerState.images}
          initialIndex={viewerState.initialIndex}
          title={viewerState.title}
          onClose={() => setViewerState(null)}
        />
      )}
    </>
  );
}

export default function TaskDetailModal(props) {
  if (!props.isOpen) return null;
  const keyTaskId = normalizeTaskId(props.taskId) || 'none';
  return (
    <TaskDetailModalBody
      key={keyTaskId}
      {...props}
    />
  );
}
