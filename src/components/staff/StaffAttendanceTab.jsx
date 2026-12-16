import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Clock,
  LogIn,
  LogOut,
  Edit3,
  Trash2,
  Calendar,
  CheckCircle2,
  Wallet,
  X,
  Check,
  Users,
  Plus,
  Loader2,
  Timer,
  ArrowUpDown,
  Filter
} from 'lucide-react';
import {
  loadAttendanceLocalFirst,
  upsertAttendanceRecord,
  deleteAttendanceRecord,
  computeWorkHours,
  getCurrentTimeHHMM,
  getTodayDateStr
} from '../../services/attendanceService';
import {
  addHelperDailyWages,
  getMonthBoundsDateStr
} from '../../services/helperPayrollService';
import {
  attendanceFormSchema,
  dailyWageFormSchema
} from '../../schemas/payrollAndAttendanceSchema';
import ModernDateTimePicker from '../common/ModernDateTimePicker';
import StatusDropdown from '../common/StatusDropdown';
import ConfirmDialog from '../common/ConfirmDialog';
import Toast from '../common/Toast';
import { formatDate, processImageUrl } from '../../utils/formatters';
import { sanitizeUserError } from '../../utils/sanitizeUserError';

const ATTENDANCE_STATUS_OPTIONS = [
  { value: 'pending', label: 'รอยืนยัน', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'present', label: 'มาทำงาน', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { value: 'late', label: 'มาสาย', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'half_day', label: 'ครึ่งวัน', color: 'bg-sky-50 text-sky-700 border-sky-200' },
  { value: 'leave', label: 'ลางาน', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  { value: 'absent', label: 'ขาดงาน', color: 'bg-rose-50 text-rose-700 border-rose-200' },
  { value: 'rejected', label: 'ปฏิเสธ', color: 'bg-rose-50 text-rose-700 border-rose-200' }
];

const STATUS_MAP = ATTENDANCE_STATUS_OPTIONS.reduce((acc, opt) => {
  acc[opt.value] = opt;
  return acc;
}, {});

const BOARD_FILTER_OPTIONS = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: 'pending', label: 'รอยืนยัน' },
  { key: 'waiting_checkin', label: 'รอเข้างาน' },
  { key: 'present', label: 'มาทำงาน' },
  { key: 'late', label: 'มาสาย' },
  { key: 'half_day', label: 'ครึ่งวัน' },
  { key: 'leave', label: 'ลางาน' },
  { key: 'absent', label: 'ขาดงาน' },
  { key: 'rejected', label: 'ปฏิเสธ' }
];

const BOARD_SORT_OPTIONS = [
  { value: 'pending_first', label: 'รอยืนยันขึ้นก่อน', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'status_order', label: 'เรียงตามสถานะ', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  { value: 'clock_in_asc', label: 'เวลาเข้างาน (เช้าสุดก่อน)', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { value: 'name_asc', label: 'ชื่อพนักงาน (ก–ฮ)', color: 'bg-slate-50 text-slate-700 border-slate-200' }
];

function getStaffBoardStatusKey(rec) {
  return !rec ? 'waiting_checkin' : (rec.status || 'present');
}

const CLOCK_IN_PRESETS = ['09:00', '10:00'];
const CLOCK_OUT_PRESETS = ['18:00', '19:00'];

function extractPickerDateStr(e) {
  const raw = typeof e === 'string' ? e : e?.target?.value ?? '';
  return String(raw).slice(0, 10);
}

function formatDateTH(dateStr) {
  if (!dateStr) return '-';
  const clean = String(dateStr).slice(0, 10);
  const formatted = formatDate(`${clean}T00:00:00`);
  return formatted ? formatted.split(' ')[0] : clean;
}

function getCurrentYearMonthStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function formatHoursLabel(hours) {
  const num = Number(hours) || 0;
  if (num <= 0) return '-';
  const rounded = Math.round(num * 10) / 10;
  return `${rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1)} ชม.`;
}

function normalizeTimeTyping(raw) {
  const cleaned = String(raw || '').replace(/[^\d:]/g, '');
  if (cleaned.includes(':')) {
    const [h, m = ''] = cleaned.split(':');
    return `${h.slice(0, 2)}:${m.slice(0, 2)}`;
  }
  if (cleaned.length > 2) {
    return `${cleaned.slice(0, 2)}:${cleaned.slice(2, 4)}`;
  }
  return cleaned.slice(0, 5);
}

function padTimeHHMM(val) {
  const trimmed = String(val || '').trim();
  if (!trimmed) return '';
  const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

function getStaffKey(staff) {
  return String(staff?.id || staff?.staff_code || staff?.username || '').trim();
}

function getStaffDisplayName(staff) {
  if (!staff) return 'พนักงาน';
  return staff.name || staff.username || 'พนักงาน';
}

function isStaffSuspended(staff) {
  if (!staff) return true;
  return Boolean(
    staff.is_banned_permanent ||
    staff.is_active === false ||
    (staff.banned_until && new Date(staff.banned_until) > new Date())
  );
}

function MiniAvatar({ staff }) {
  const src = processImageUrl(staff?.avatar_url || staff?.profile_image_url || staff?.image || '');
  const [failedSrc, setFailedSrc] = useState('');
  const err = Boolean(src) && failedSrc === src;
  const initial = (staff?.nickname || staff?.name || staff?.username || 'U').charAt(0).toUpperCase();

  return (
    <div className="w-10 h-10 rounded-full bg-slate-900 text-white font-bold text-sm flex items-center justify-center shrink-0 overflow-hidden ring-2 ring-slate-100 shadow-sm">
      {src && !err ? (
        <img
          src={src}
          alt={getStaffDisplayName(staff)}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
}

export default function StaffAttendanceTab({
  staffList = [],
  currentUser = null,
  canManagePayroll = false,
  onRefreshPayroll
}) {
  const [records, setRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyStaffId, setBusyStaffId] = useState(null);
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });

  // Section A board date, filter & sort
  const [selectedBoardDate, setSelectedBoardDate] = useState(() => getTodayDateStr());
  const [boardStatusFilter, setBoardStatusFilter] = useState('all');
  const [boardSortBy, setBoardSortBy] = useState('pending_first');

  // History filters
  const [staffFilter, setStaffFilter] = useState('all');
  const [historyStatusFilter, setHistoryStatusFilter] = useState('all');
  const [periodMode, setPeriodMode] = useState('this_month'); // 'today' | 'this_month' | 'custom' | 'all'
  const [customStart, setCustomStart] = useState(() => getMonthBoundsDateStr(getCurrentYearMonthStr()).startDate);
  const [customEnd, setCustomEnd] = useState(() => getTodayDateStr());

  // Modal 1: Edit / Create Attendance state + react-hook-form (Zod)
  const [editModalMeta, setEditModalMeta] = useState({
    isOpen: false,
    isSaving: false,
    lockStaff: false,
    id: null,
    payrollEntryId: null
  });

  const {
    control: attControl,
    register: attRegister,
    handleSubmit: handleAttSubmit,
    reset: resetAttForm,
    setValue: setAttValue,
    watch: watchAtt,
    formState: { errors: attErrors }
  } = useForm({
    resolver: zodResolver(attendanceFormSchema),
    defaultValues: {
      staffId: '',
      workDate: getTodayDateStr(),
      clockIn: '',
      clockOut: '',
      status: 'present',
      note: ''
    }
  });

  const watchedClockIn = watchAtt('clockIn');
  const watchedClockOut = watchAtt('clockOut');

  // Modal 2: 1-Click Payroll Sync state + react-hook-form (Zod)
  const [payrollModalMeta, setPayrollModalMeta] = useState({
    isOpen: false,
    isSaving: false,
    record: null,
    staff: null
  });

  const {
    register: wageRegister,
    handleSubmit: handleWageSubmit,
    reset: resetWageForm,
    formState: { errors: wageErrors }
  } = useForm({
    resolver: zodResolver(dailyWageFormSchema),
    defaultValues: {
      staffId: '',
      dates: [],
      amountPerDay: '',
      note: '',
      paidImmediately: false
    }
  });

  // Delete Confirm
  const [deleteConfirm, setDeleteConfirm] = useState({
    isOpen: false,
    isDeleting: false,
    record: null
  });

  const showToast = useCallback((message, type = 'success') => {
    setToast({ show: true, message, type });
  }, []);

  const todayStr = useMemo(() => getTodayDateStr(), []);
  const currentYm = useMemo(() => getCurrentYearMonthStr(), []);

  const attendanceScope = useMemo(() => {
    if (periodMode === 'today') {
      return { workDate: todayStr };
    }
    if (periodMode === 'this_month') {
      return { yearMonth: currentYm };
    }
    if (periodMode === 'custom' && customStart && customEnd) {
      const startYm = String(customStart).slice(0, 7);
      const endYm = String(customEnd).slice(0, 7);
      if (startYm && startYm === endYm) {
        return {
          yearMonth: startYm,
          ...(staffFilter !== 'all' ? { staffId: staffFilter } : {})
        };
      }
    }
    return { staffId: staffFilter !== 'all' ? staffFilter : '' };
  }, [periodMode, staffFilter, todayStr, currentYm, customStart, customEnd]);

  const refreshAttendance = useCallback(async () => {
    try {
      const rows = await loadAttendanceLocalFirst((updated) => {
        if (Array.isArray(updated)) setRecords(updated);
      }, attendanceScope);
      if (Array.isArray(rows)) setRecords(rows);
      if (selectedBoardDate) {
        const boardRows = await loadAttendanceLocalFirst((updated) => {
          if (Array.isArray(updated)) setRecords(updated);
        }, { workDate: selectedBoardDate });
        if (Array.isArray(boardRows)) setRecords(boardRows);
      }
    } finally {
      setIsLoading(false);
    }
  }, [attendanceScope, selectedBoardDate]);

  useEffect(() => {
    let cancelled = false;
    loadAttendanceLocalFirst((updated) => {
      if (!cancelled && Array.isArray(updated)) {
        setRecords(updated);
        setIsLoading(false);
      }
    }, attendanceScope).finally(() => {
      if (!cancelled) setIsLoading(false);
    });

    const handleUpdated = () => {
      if (!cancelled) refreshAttendance();
    };
    window.addEventListener('f2u_attendance_updated', handleUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('f2u_attendance_updated', handleUpdated);
    };
  }, [attendanceScope, refreshAttendance]);

  // Always ensure selectedBoardDate records are synced regardless of Section B period filter
  useEffect(() => {
    if (!selectedBoardDate) return undefined;
    let cancelled = false;
    loadAttendanceLocalFirst((updated) => {
      if (!cancelled && Array.isArray(updated)) {
        setRecords(updated);
      }
    }, { workDate: selectedBoardDate });
    return () => {
      cancelled = true;
    };
  }, [selectedBoardDate]);

  // Escape key closes custom modals
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (deleteConfirm.isOpen) return;
      if (payrollModalMeta.isOpen && !payrollModalMeta.isSaving) {
        setPayrollModalMeta((prev) => ({ ...prev, isOpen: false }));
      } else if (editModalMeta.isOpen && !editModalMeta.isSaving) {
        setEditModalMeta((prev) => ({ ...prev, isOpen: false }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    deleteConfirm.isOpen,
    payrollModalMeta.isOpen,
    payrollModalMeta.isSaving,
    editModalMeta.isOpen,
    editModalMeta.isSaving
  ]);

  const staffById = useMemo(() => {
    const map = new Map();
    (staffList || []).forEach((s) => {
      const key = getStaffKey(s);
      if (key) map.set(key, s);
      if (s.staff_code) map.set(String(s.staff_code), s);
    });
    return map;
  }, [staffList]);

  const activeStaffList = useMemo(() => {
    return (staffList || []).filter((s) => !isStaffSuspended(s));
  }, [staffList]);

  // Map selected board date records by staff_id
  const boardRecordByStaff = useMemo(() => {
    const map = new Map();
    (records || []).forEach((rec) => {
      if (String(rec.work_date || '').slice(0, 10) === selectedBoardDate) {
        map.set(String(rec.staff_id), rec);
      }
    });
    return map;
  }, [records, selectedBoardDate]);

  const boardPresentCount = useMemo(() => {
    let count = 0;
    activeStaffList.forEach((s) => {
      const rec = boardRecordByStaff.get(getStaffKey(s));
      if (rec && ['present', 'late', 'half_day'].includes(rec.status)) count += 1;
    });
    return count;
  }, [activeStaffList, boardRecordByStaff]);

  const boardPendingCount = useMemo(() => {
    let count = 0;
    activeStaffList.forEach((s) => {
      const rec = boardRecordByStaff.get(getStaffKey(s));
      if (rec && rec.status === 'pending') count += 1;
    });
    return count;
  }, [activeStaffList, boardRecordByStaff]);

  const boardStatusCounts = useMemo(() => {
    const counts = {
      all: activeStaffList.length,
      pending: 0,
      waiting_checkin: 0,
      present: 0,
      late: 0,
      half_day: 0,
      leave: 0,
      absent: 0,
      rejected: 0
    };
    activeStaffList.forEach((s) => {
      const key = getStaffBoardStatusKey(boardRecordByStaff.get(getStaffKey(s)));
      if (Object.prototype.hasOwnProperty.call(counts, key)) {
        counts[key] += 1;
      }
    });
    return counts;
  }, [activeStaffList, boardRecordByStaff]);

  const displayedBoardStaff = useMemo(() => {
    const filtered = activeStaffList.filter((staff) => {
      if (boardStatusFilter === 'all') return true;
      const rec = boardRecordByStaff.get(getStaffKey(staff));
      return getStaffBoardStatusKey(rec) === boardStatusFilter;
    });

    const getPendingFirstRank = (rec) => {
      if (!rec) return 3;
      const st = rec.status || 'present';
      if (st === 'pending') return 0;
      if (['present', 'late', 'half_day'].includes(st)) {
        return rec.clock_out ? 2 : 1;
      }
      if (st === 'leave') return 4;
      if (st === 'absent') return 5;
      if (st === 'rejected') return 6;
      return 7;
    };

    const STATUS_ORDER_RANK = {
      waiting_checkin: 0,
      pending: 1,
      present: 2,
      late: 3,
      half_day: 4,
      leave: 5,
      absent: 6,
      rejected: 7
    };

    return [...filtered].sort((a, b) => {
      const recA = boardRecordByStaff.get(getStaffKey(a));
      const recB = boardRecordByStaff.get(getStaffKey(b));
      const nameA = getStaffDisplayName(a);
      const nameB = getStaffDisplayName(b);

      if (boardSortBy === 'name_asc') {
        return nameA.localeCompare(nameB, 'th');
      }

      if (boardSortBy === 'clock_in_asc') {
        const inA = recA?.clock_in ? padTimeHHMM(recA.clock_in) : '';
        const inB = recB?.clock_in ? padTimeHHMM(recB.clock_in) : '';
        if (inA && inB && inA !== inB) return inA.localeCompare(inB);
        if (inA && !inB) return -1;
        if (!inA && inB) return 1;
        return nameA.localeCompare(nameB, 'th');
      }

      if (boardSortBy === 'status_order') {
        const rA = STATUS_ORDER_RANK[getStaffBoardStatusKey(recA)] ?? 99;
        const rB = STATUS_ORDER_RANK[getStaffBoardStatusKey(recB)] ?? 99;
        if (rA !== rB) return rA - rB;
        return nameA.localeCompare(nameB, 'th');
      }

      const rA = getPendingFirstRank(recA);
      const rB = getPendingFirstRank(recB);
      if (rA !== rB) return rA - rB;
      return nameA.localeCompare(nameB, 'th');
    });
  }, [activeStaffList, boardRecordByStaff, boardStatusFilter, boardSortBy]);

  // Filter range for Section B
  const dateRange = useMemo(() => {
    if (periodMode === 'today') {
      return { start: todayStr, end: todayStr };
    }
    if (periodMode === 'this_month') {
      const { startDate, endDate } = getMonthBoundsDateStr(getCurrentYearMonthStr());
      return { start: startDate, end: endDate };
    }
    if (periodMode === 'custom') {
      let s = customStart || '';
      let e = customEnd || '';
      if (s && e && s > e) {
        const tmp = s;
        s = e;
        e = tmp;
      }
      return { start: s, end: e };
    }
    return { start: '', end: '' };
  }, [periodMode, todayStr, customStart, customEnd]);

  const filteredRecords = useMemo(() => {
    return (records || [])
      .filter((rec) => {
        if (staffFilter !== 'all' && String(rec.staff_id) !== String(staffFilter)) {
          return false;
        }
        if (historyStatusFilter !== 'all' && rec.status !== historyStatusFilter) {
          return false;
        }
        const day = String(rec.work_date || '').slice(0, 10);
        if (dateRange.start && day < dateRange.start) return false;
        if (dateRange.end && day > dateRange.end) return false;
        return true;
      })
      .sort((a, b) => {
        const dA = String(a.work_date || '');
        const dB = String(b.work_date || '');
        if (dB !== dA) return dB.localeCompare(dA);
        return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
      });
  }, [records, staffFilter, historyStatusFilter, dateRange]);

  const summaryKpi = useMemo(() => {
    let present = 0;
    let late = 0;
    let halfDay = 0;
    let leaveOrAbsent = 0;
    let totalHours = 0;

    filteredRecords.forEach((rec) => {
      if (rec.status === 'present') present += 1;
      else if (rec.status === 'late') late += 1;
      else if (rec.status === 'half_day') halfDay += 1;
      else if (rec.status === 'leave' || rec.status === 'absent') leaveOrAbsent += 1;
      totalHours += Number(rec.work_hours) || 0;
    });

    return {
      present,
      late,
      halfDay,
      leaveOrAbsent,
      totalHours: Math.round(totalHours * 10) / 10
    };
  }, [filteredRecords]);

  // Quick 1-Tap Clock In
  const handleQuickClockIn = async (staff) => {
    const sid = getStaffKey(staff);
    if (!sid || busyStaffId) return;
    const existing = boardRecordByStaff.get(sid);
    const nowTime = getCurrentTimeHHMM();
    setBusyStaffId(sid);
    try {
      await upsertAttendanceRecord({
        id: existing?.id || null,
        staffId: sid,
        staffName: getStaffDisplayName(staff),
        workDate: selectedBoardDate,
        clockIn: nowTime,
        clockOut: existing?.clock_out || '',
        status: 'present',
        note: existing?.note || '',
        payrollEntryId: existing?.payroll_entry_id || null
      });
      showToast(`บันทึกเข้างาน ${staff.nickname || getStaffDisplayName(staff)} เวลา ${nowTime} น.`, 'success');
    } catch (err) {
      showToast(sanitizeUserError(err, 'บันทึกเวลาเข้างานไม่สำเร็จ'), 'error');
    } finally {
      setBusyStaffId(null);
    }
  };

  // Quick 1-Tap Clock Out
  const handleQuickClockOut = async (staff, existing) => {
    const sid = getStaffKey(staff);
    if (!sid || !existing || busyStaffId) return;
    const nowTime = getCurrentTimeHHMM();
    setBusyStaffId(sid);
    try {
      const saved = await upsertAttendanceRecord({
        id: existing.id,
        staffId: sid,
        staffName: existing.staff_name_snapshot || getStaffDisplayName(staff),
        workDate: existing.work_date || selectedBoardDate,
        clockIn: existing.clock_in || '',
        clockOut: nowTime,
        status: existing.status || 'present',
        note: existing.note || '',
        payrollEntryId: existing.payroll_entry_id || null
      });
      const hrs = formatHoursLabel(saved?.work_hours ?? computeWorkHours(existing.clock_in, nowTime));
      showToast(`บันทึกออกงาน ${staff.nickname || getStaffDisplayName(staff)} เวลา ${nowTime} น. (${hrs})`, 'success');
    } catch (err) {
      showToast(sanitizeUserError(err, 'บันทึกเวลาออกงานไม่สำเร็จ'), 'error');
    } finally {
      setBusyStaffId(null);
    }
  };

  // Approve pending clock-in request
  const handleApproveClockIn = async (staff, existing) => {
    const sid = getStaffKey(staff) || String(existing?.staff_id || '').trim();
    if (!sid || !existing || busyStaffId) return;
    const clockInTime = existing.clock_in || getCurrentTimeHHMM();
    const displayLabel = staff?.nickname || existing.staff_name_snapshot || getStaffDisplayName(staff);
    setBusyStaffId(sid);
    try {
      await upsertAttendanceRecord({
        id: existing.id,
        staffId: sid,
        staffName: existing.staff_name_snapshot || getStaffDisplayName(staff),
        workDate: existing.work_date || selectedBoardDate,
        clockIn: clockInTime,
        clockOut: existing.clock_out || '',
        status: 'present',
        note: existing.note || '',
        payrollEntryId: existing.payroll_entry_id || null
      });
      showToast(`ยืนยันการเข้างาน ${displayLabel} เวลา ${clockInTime} น. เรียบร้อย`, 'success');
    } catch (err) {
      showToast(sanitizeUserError(err, 'ยืนยันการเข้างานไม่สำเร็จ'), 'error');
    } finally {
      setBusyStaffId(null);
    }
  };

  // Reject pending clock-in request
  const handleRejectClockIn = async (staff, existing) => {
    const sid = getStaffKey(staff) || String(existing?.staff_id || '').trim();
    if (!sid || !existing || busyStaffId) return;
    const displayLabel = staff?.nickname || existing.staff_name_snapshot || getStaffDisplayName(staff);
    setBusyStaffId(sid);
    try {
      await upsertAttendanceRecord({
        id: existing.id,
        staffId: sid,
        staffName: existing.staff_name_snapshot || getStaffDisplayName(staff),
        workDate: existing.work_date || selectedBoardDate,
        clockIn: existing.clock_in || '',
        clockOut: '',
        status: 'rejected',
        note: existing.note || '',
        payrollEntryId: existing.payroll_entry_id || null
      });
      showToast(`ปฏิเสธการเข้างานของ ${displayLabel} เรียบร้อย`, 'success');
    } catch (err) {
      showToast(sanitizeUserError(err, 'ปฏิเสธการเข้างานไม่สำเร็จ'), 'error');
    } finally {
      setBusyStaffId(null);
    }
  };

  // Open Edit Modal from Board Card or History Row
  const openEditModal = ({ staff = null, record = null, lockStaff = false }) => {
    const defaultStaffId = record?.staff_id
      ? String(record.staff_id)
      : staff
        ? getStaffKey(staff)
        : (activeStaffList[0] ? getStaffKey(activeStaffList[0]) : '');

    resetAttForm({
      staffId: defaultStaffId,
      workDate: record?.work_date ? String(record.work_date).slice(0, 10) : selectedBoardDate,
      clockIn: record?.clock_in ? padTimeHHMM(record.clock_in) : '',
      clockOut: record?.clock_out ? padTimeHHMM(record.clock_out) : '',
      status: record?.status || 'present',
      note: record?.note || ''
    });

    setEditModalMeta({
      isOpen: true,
      isSaving: false,
      lockStaff,
      id: record?.id || null,
      payrollEntryId: record?.payroll_entry_id || null
    });
  };

  const onSubmitAttendance = async (formData) => {
    if (editModalMeta.isSaving) return;

    const staff = staffById.get(String(formData.staffId));
    const staffName = getStaffDisplayName(staff);

    setEditModalMeta((prev) => ({ ...prev, isSaving: true }));
    try {
      await upsertAttendanceRecord({
        id: editModalMeta.id,
        staffId: formData.staffId,
        staffName,
        workDate: formData.workDate,
        clockIn: padTimeHHMM(formData.clockIn),
        clockOut: padTimeHHMM(formData.clockOut),
        status: formData.status || 'present',
        note: formData.note || '',
        payrollEntryId: editModalMeta.payrollEntryId || null
      });
      setEditModalMeta((prev) => ({ ...prev, isOpen: false, isSaving: false }));
      showToast('บันทึกข้อมูลเวลาเข้า-ออกงานเรียบร้อย', 'success');
    } catch (err) {
      setEditModalMeta((prev) => ({ ...prev, isSaving: false }));
      showToast(sanitizeUserError(err, 'บันทึกข้อมูลไม่สำเร็จ'), 'error');
    }
  };

  // Open 1-Click Payroll Sync Modal
  const openPayrollSyncModal = (record) => {
    const staff = staffById.get(String(record.staff_id)) || null;
    const baseRate = Number(staff?.default_daily_wage) || 0;
    const suggestedAmount =
      baseRate > 0
        ? record.status === 'half_day'
          ? Math.round(baseRate / 2)
          : baseRate
        : '';

    const timeRangeNote =
      record.clock_in && record.clock_out
        ? ` (${record.clock_in}-${record.clock_out})`
        : record.clock_in
          ? ` (เข้า ${record.clock_in})`
          : '';
    const statusLabel = STATUS_MAP[record.status]?.label || 'มาทำงาน';
    const defaultNote = `ค่าจ้างรายวัน · ${statusLabel}${timeRangeNote}`;
    const cleanDate = String(record.work_date || '').slice(0, 10);

    resetWageForm({
      staffId: String(record.staff_id || ''),
      dates: cleanDate ? [cleanDate] : [],
      amountPerDay: suggestedAmount ? String(suggestedAmount) : '',
      note: defaultNote,
      paidImmediately: false
    });

    setPayrollModalMeta({
      isOpen: true,
      isSaving: false,
      record,
      staff
    });
  };

  const onSubmitPayrollSync = async (formData) => {
    if (payrollModalMeta.isSaving || !payrollModalMeta.record) return;

    const rec = payrollModalMeta.record;
    const staff = payrollModalMeta.staff;
    const staffName = rec.staff_name_snapshot || getStaffDisplayName(staff);
    const amt = Number(formData.amountPerDay);

    setPayrollModalMeta((prev) => ({ ...prev, isSaving: true }));
    try {
      const createdRows = await addHelperDailyWages({
        staffId: formData.staffId,
        staffName,
        dates: formData.dates,
        amountPerDay: amt,
        note: formData.note || '',
        paidImmediately: Boolean(formData.paidImmediately)
      });
      const createdRow = Array.isArray(createdRows) ? createdRows[0] : createdRows;

      await upsertAttendanceRecord({
        id: rec.id,
        staffId: rec.staff_id,
        staffName,
        workDate: rec.work_date,
        clockIn: rec.clock_in || '',
        clockOut: rec.clock_out || '',
        status: rec.status || 'present',
        note: rec.note || '',
        payrollEntryId: createdRow?.id || 'synced'
      });

      if (typeof onRefreshPayroll === 'function') {
        onRefreshPayroll();
      }
      setPayrollModalMeta({ isOpen: false, isSaving: false, record: null, staff: null });
      showToast(`ส่งลงค่าจ้างรายวัน ฿${amt.toLocaleString()} เรียบร้อย`, 'success');
    } catch (err) {
      setPayrollModalMeta((prev) => ({ ...prev, isSaving: false }));
      showToast(sanitizeUserError(err, 'ส่งลงค่าจ้างรายวันไม่สำเร็จ'), 'error');
    }
  };

  // Delete attendance record
  const handleConfirmDelete = async () => {
    if (!deleteConfirm.record || deleteConfirm.isDeleting) return;
    setDeleteConfirm((prev) => ({ ...prev, isDeleting: true }));
    try {
      await deleteAttendanceRecord(deleteConfirm.record.id);
      setDeleteConfirm({ isOpen: false, isDeleting: false, record: null });
      showToast('ลบบันทึกเวลาทำงานเรียบร้อย', 'success');
    } catch (err) {
      setDeleteConfirm((prev) => ({ ...prev, isDeleting: false }));
      showToast(sanitizeUserError(err, 'ลบบันทึกไม่สำเร็จ'), 'error');
    }
  };

  const staffDropdownOptions = useMemo(() => {
    return [
      { value: 'all', label: 'พนักงานทุกคน', color: 'bg-slate-50 text-slate-700 border-slate-200' },
      ...(staffList || []).map((s) => ({
        value: getStaffKey(s),
        label: s.nickname ? `${getStaffDisplayName(s)} (${s.nickname})` : getStaffDisplayName(s),
        color: 'bg-white text-slate-800 border-slate-200'
      }))
    ];
  }, [staffList]);

  const historyStatusOptions = useMemo(() => {
    return [
      { value: 'all', label: 'ทุกสถานะ', color: 'bg-slate-50 text-slate-700 border-slate-200' },
      ...ATTENDANCE_STATUS_OPTIONS
    ];
  }, []);

  const modalStaffOptions = useMemo(() => {
    return (staffList || []).map((s) => ({
      value: getStaffKey(s),
      label: s.nickname ? `${getStaffDisplayName(s)} (${s.nickname})` : getStaffDisplayName(s),
      color: 'bg-white text-slate-800 border-slate-200'
    }));
  }, [staffList]);

  const previewModalHours = useMemo(() => {
    return computeWorkHours(watchedClockIn, watchedClockOut);
  }, [watchedClockIn, watchedClockOut]);

  return (
    <div className="flex flex-col gap-6">
      {/* SECTION A: Daily Quick Clock-In / Clock-Out Board */}
      <section className="bg-white rounded-3xl border border-slate-100 shadow-sm p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-50 text-indigo-600 shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                  {selectedBoardDate === todayStr ? 'ลงเวลาวันนี้' : 'ลงเวลาประจำวัน'}
                </h2>
                <ModernDateTimePicker
                  value={selectedBoardDate}
                  onChange={(e) => setSelectedBoardDate(extractPickerDateStr(e) || todayStr)}
                  hasTime={false}
                  compact
                  placeholder="เลือกวันที่"
                  className="w-[152px] sm:w-[168px]"
                />
                {selectedBoardDate !== todayStr && (
                  <button
                    type="button"
                    onClick={() => setSelectedBoardDate(todayStr)}
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition cursor-pointer"
                  >
                    กลับวันนี้
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                ลงเวลาเข้างานแล้ว <span className="font-bold text-emerald-600">{boardPresentCount}</span> / {activeStaffList.length} ท่าน
                {boardPendingCount > 0 && (
                  <>
                    {' · '}
                    <span className="font-bold text-amber-600">รอยืนยัน {boardPendingCount} ท่าน</span>
                  </>
                )}
                {currentUser?.name ? ` · ผู้บันทึก: ${currentUser.nickname || currentUser.name}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openEditModal({ lockStaff: false })}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition active:scale-95 cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>บันทึกเวลาย้อนหลัง / เพิ่มรายการ</span>
          </button>
        </div>

        {/* Status Filter Pills + Sort Bar */}
        {activeStaffList.length > 0 && (
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {BOARD_FILTER_OPTIONS.map((pill) => {
                const count = boardStatusCounts[pill.key] ?? 0;
                const isActive = boardStatusFilter === pill.key;
                const isPendingAlert = pill.key === 'pending' && count > 0;

                const pillStyle = isActive
                  ? isPendingAlert
                    ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                    : 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : isPendingAlert
                    ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                    : 'bg-slate-50 text-slate-600 border-slate-200/80 hover:bg-slate-100 hover:text-slate-900';

                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setBoardStatusFilter(pill.key)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs font-bold transition cursor-pointer tabular-nums ${pillStyle}`}
                  >
                    {isPendingAlert && !isActive && (
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                    )}
                    <span>{pill.label}</span>
                    <span className={isActive ? 'opacity-90' : 'opacity-75'}>({count})</span>
                  </button>
                );
              })}
            </div>

            <div className="sm:w-[220px] shrink-0">
              <StatusDropdown
                size="sm"
                leftIcon={ArrowUpDown}
                showDot={false}
                value={boardSortBy}
                onChange={setBoardSortBy}
                options={BOARD_SORT_OPTIONS}
                ariaLabel="เรียงลำดับสถานะพนักงาน"
              />
            </div>
          </div>
        )}

        {activeStaffList.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 font-medium">
            ยังไม่มีรายชื่อพนักงานที่พร้อมทำงานในระบบ
          </div>
        ) : displayedBoardStaff.length === 0 ? (
          <div className="py-10 px-4 text-center rounded-2xl bg-slate-50/70 border border-dashed border-slate-200 space-y-2.5">
            <p className="text-sm font-bold text-slate-600">ไม่พบพนักงานในสถานะที่เลือก</p>
            <button
              type="button"
              onClick={() => setBoardStatusFilter('all')}
              className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition cursor-pointer"
            >
              แสดงทั้งหมด
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {displayedBoardStaff.map((staff) => {
              const sid = getStaffKey(staff);
              const boardRec = boardRecordByStaff.get(sid);
              const isBusy = busyStaffId === sid;
              const isPending = boardRec?.status === 'pending';
              const isRejected = boardRec?.status === 'rejected';
              const isLeaveOrAbsent = boardRec && (boardRec.status === 'leave' || boardRec.status === 'absent');
              const isApprovedStatus = boardRec && ['present', 'late', 'half_day'].includes(boardRec.status);
              const isClockedIn = Boolean(isApprovedStatus && boardRec?.clock_in);
              const isClockedOut = Boolean(isApprovedStatus && boardRec?.clock_in && boardRec?.clock_out);
              const statusInfo = boardRec ? (STATUS_MAP[boardRec.status] || STATUS_MAP.present) : null;

              return (
                <div
                  key={sid}
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3.5 ${
                    isPending
                      ? 'bg-amber-50/45 border-amber-300/90 shadow-2xs'
                      : isRejected
                        ? 'bg-rose-50/35 border-rose-200/80'
                        : isClockedOut
                          ? 'bg-slate-50/70 border-slate-200/80'
                          : isClockedIn
                            ? 'bg-emerald-50/35 border-emerald-200/80 shadow-2xs'
                            : 'bg-white border-slate-100 hover:border-indigo-200 hover:shadow-sm'
                  }`}
                >
                  {/* Staff identity */}
                  <div className="flex items-start gap-3 min-w-0">
                    <MiniAvatar staff={staff} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-sm text-slate-900 truncate">
                          {getStaffDisplayName(staff)}
                        </span>
                        {staff.nickname && (
                          <span className="text-xs px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 font-bold shrink-0">
                            {staff.nickname}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100">
                          {staff.role_label || staff.role || 'พนักงาน'}
                        </span>
                        {Number(staff.default_daily_wage) > 0 && canManagePayroll && (
                          <span className="text-xs font-bold text-slate-500 tabular-nums">
                            ฿{Number(staff.default_daily_wage).toLocaleString()}/วัน
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Board status pill */}
                  <div className="px-3 py-2 rounded-xl bg-white/90 border border-slate-100 text-xs flex items-center justify-between gap-2">
                    {!boardRec ? (
                      <span className="text-slate-500 font-semibold flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-slate-300" />
                        รอเข้างาน
                      </span>
                    ) : isPending ? (
                      <span className="text-amber-700 font-bold flex items-center gap-1.5 truncate tabular-nums">
                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
                        <span className="truncate">
                          รอยืนยัน · เข้างาน {boardRec.clock_in || '-'} น.
                        </span>
                      </span>
                    ) : isRejected ? (
                      <span className={`px-2 py-0.5 rounded-full font-bold border ${statusInfo.color}`}>
                        {statusInfo.label}
                      </span>
                    ) : isLeaveOrAbsent ? (
                      <span className={`px-2 py-0.5 rounded-full font-bold border ${statusInfo.color}`}>
                        {statusInfo.label}
                      </span>
                    ) : isClockedOut ? (
                      <span className="text-indigo-700 font-bold flex items-center gap-1.5 truncate tabular-nums">
                        <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span className="truncate">
                          ออกงาน {boardRec.clock_out} · {formatHoursLabel(boardRec.work_hours)}
                        </span>
                      </span>
                    ) : isClockedIn ? (
                      <span className="text-emerald-700 font-bold flex items-center gap-1.5 tabular-nums">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        เข้างาน {boardRec.clock_in} น.
                      </span>
                    ) : (
                      <span className={`px-2 py-0.5 rounded-full font-bold border ${statusInfo.color}`}>
                        {statusInfo.label}
                      </span>
                    )}

                    {isRejected && boardRec?.clock_in && (
                      <span className="text-xs text-slate-400 font-mono tabular-nums shrink-0">
                        {boardRec.clock_in}
                      </span>
                    )}

                    {boardRec?.clock_in && isClockedOut && (
                      <span className="text-xs text-slate-500 font-mono tabular-nums shrink-0">
                        {boardRec.clock_in}
                      </span>
                    )}
                  </div>

                  {/* 1-Tap Action Buttons */}
                  <div className="flex items-center gap-2">
                    {isPending ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApproveClockIn(staff, boardRec)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition active:scale-95 disabled:opacity-50 cursor-pointer"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>ยืนยัน</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRejectClockIn(staff, boardRec)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition active:scale-95 disabled:opacity-50 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>ปฏิเสธ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal({ staff, record: boardRec, lockStaff: true })}
                          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition active:scale-95 cursor-pointer shrink-0"
                          aria-label="แก้เวลา/สถานะ"
                          title="แก้เวลา/สถานะ"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        {(!boardRec || (isApprovedStatus && !isClockedIn)) && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickClockIn(staff)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition active:scale-95 disabled:opacity-50 cursor-pointer"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <LogIn className="w-3.5 h-3.5" />
                            )}
                            <span>เข้างานตอนนี้</span>
                          </button>
                        )}

                        {isClockedIn && !isClockedOut && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickClockOut(staff, boardRec)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition active:scale-95 disabled:opacity-50 cursor-pointer"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <LogOut className="w-3.5 h-3.5" />
                            )}
                            <span>ออกงานตอนนี้</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => openEditModal({ staff, record: boardRec || null, lockStaff: true })}
                          className={`${
                            isClockedOut || isLeaveOrAbsent || isRejected ? 'flex-1' : ''
                          } inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition active:scale-95 cursor-pointer`}
                          title="แก้ไขเวลาเข้า-ออกงาน หรือสถานะ"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>แก้เวลา/สถานะ</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION B: Attendance History & Monthly Summary */}
      <section className="bg-white rounded-3xl border border-slate-100 shadow-sm p-4 sm:p-6 space-y-5">
        {/* Header + Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-violet-50 text-violet-600 shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                ประวัติการเข้า-ออกงาน
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                พบทั้งหมด {filteredRecords.length} รายการในช่วงที่เลือก
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
            {/* Staff Filter */}
            <div className="min-w-[200px]">
              <StatusDropdown
                size="sm"
                leftIcon={Users}
                value={staffFilter}
                onChange={setStaffFilter}
                options={staffDropdownOptions}
                showDot={false}
                ariaLabel="กรองพนักงาน"
              />
            </div>

            {/* History Status Filter */}
            <div className="min-w-[160px]">
              <StatusDropdown
                size="sm"
                leftIcon={Filter}
                value={historyStatusFilter}
                onChange={setHistoryStatusFilter}
                options={historyStatusOptions}
                showDot={false}
                ariaLabel="กรองสถานะประวัติลงเวลา"
              />
            </div>

            {/* Period Pills */}
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200/70 self-start sm:self-auto flex-wrap">
              {[
                { key: 'today', label: 'วันนี้' },
                { key: 'this_month', label: 'เดือนนี้' },
                { key: 'custom', label: 'เลือกช่วงวันที่' },
                { key: 'all', label: 'ทั้งหมด' }
              ].map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setPeriodMode(pill.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    periodMode === pill.key
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Custom Date Range Pickers */}
        {periodMode === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">ตั้งแต่วันที่</label>
              <ModernDateTimePicker
                value={customStart}
                onChange={(e) => setCustomStart(extractPickerDateStr(e))}
                hasTime={false}
                placeholder="เลือกวันเริ่มต้น"
                className="h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">ถึงวันที่</label>
              <ModernDateTimePicker
                value={customEnd}
                onChange={(e) => setCustomEnd(extractPickerDateStr(e))}
                hasTime={false}
                placeholder="เลือกวันสิ้นสุด"
                className="h-[42px]"
              />
            </div>
          </div>
        )}

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-100">
            <span className="text-xs font-bold text-emerald-700 block">มาทำงาน</span>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-xl font-black text-emerald-900 tabular-nums">{summaryKpi.present}</span>
              <span className="text-xs font-bold text-emerald-600">วัน</span>
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-100">
            <span className="text-xs font-bold text-amber-700 block">มาสาย</span>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-xl font-black text-amber-900 tabular-nums">{summaryKpi.late}</span>
              <span className="text-xs font-bold text-amber-600">วัน</span>
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-sky-50/60 border border-sky-100">
            <span className="text-xs font-bold text-sky-700 block">ครึ่งวัน</span>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-xl font-black text-sky-900 tabular-nums">{summaryKpi.halfDay}</span>
              <span className="text-xs font-bold text-sky-600">วัน</span>
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-rose-50/60 border border-rose-100">
            <span className="text-xs font-bold text-rose-700 block">ลา / ขาด</span>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-xl font-black text-rose-900 tabular-nums">{summaryKpi.leaveOrAbsent}</span>
              <span className="text-xs font-bold text-rose-600">วัน</span>
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-indigo-50/60 border border-indigo-100 col-span-2 sm:col-span-1">
            <span className="text-xs font-bold text-indigo-700 block">รวมชั่วโมงทำงาน</span>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-xl font-black text-indigo-900 tabular-nums">{summaryKpi.totalHours}</span>
              <span className="text-xs font-bold text-indigo-600">ชม.</span>
            </div>
          </div>
        </div>

        {/* History Table (Desktop) */}
        {isLoading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500 font-bold">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>กำลังโหลดข้อมูลเวลาเข้า-ออกงาน...</span>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="py-12 text-center rounded-2xl bg-slate-50/70 border border-dashed border-slate-200">
            <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-600">ยังไม่มีประวัติการลงเวลาในช่วงที่เลือก</p>
            <p className="text-xs text-slate-500 mt-0.5">กดปุ่มเข้างานด้านบน หรือเพิ่มรายการย้อนหลังได้ทันที</p>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-100">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-100 text-xs font-bold text-slate-600 tracking-normal">
                    <th className="py-3 px-4">วันที่</th>
                    <th className="py-3 px-4">พนักงาน</th>
                    <th className="py-3 px-3 text-center">เข้างาน</th>
                    <th className="py-3 px-3 text-center">ออกงาน</th>
                    <th className="py-3 px-3 text-center">ชั่วโมง</th>
                    <th className="py-3 px-3 text-center">สถานะ</th>
                    <th className="py-3 px-4">หมายเหตุ</th>
                    <th className="py-3 px-4 text-right">จัดการ / ค่าจ้าง</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredRecords.map((rec) => {
                    const staff = staffById.get(String(rec.staff_id));
                    const displayName = staff ? getStaffDisplayName(staff) : (rec.staff_name_snapshot || rec.staff_id);
                    const statusInfo = STATUS_MAP[rec.status] || STATUS_MAP.present;
                    const eligibleForPayroll =
                      canManagePayroll &&
                      ['present', 'late', 'half_day'].includes(rec.status) &&
                      !rec.payroll_entry_id;

                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-800 whitespace-nowrap tabular-nums">
                          {formatDateTH(rec.work_date)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 flex items-center gap-1.5">
                            <span>{displayName}</span>
                            {staff?.nickname && (
                              <span className="text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-bold">
                                {staff.nickname}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-emerald-700 tabular-nums">
                          {rec.clock_in || <span className="text-slate-400">-</span>}
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-sky-700 tabular-nums">
                          {rec.clock_out || <span className="text-slate-400">-</span>}
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-700 whitespace-nowrap tabular-nums">
                          {formatHoursLabel(rec.work_hours)}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusInfo.color}`}>
                            {statusInfo.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500 max-w-[200px] truncate" title={rec.note || ''}>
                          {rec.note || <span className="text-slate-300">-</span>}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {rec.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyStaffId === String(rec.staff_id)}
                                  onClick={() => handleApproveClockIn(staff, rec)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                                  title="ยืนยันการเข้างาน"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>ยืนยัน</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyStaffId === String(rec.staff_id)}
                                  onClick={() => handleRejectClockIn(staff, rec)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                                  title="ปฏิเสธการเข้างาน"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  <span>ปฏิเสธ</span>
                                </button>
                              </>
                            )}
                            {canManagePayroll && rec.payroll_entry_id && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>ลงค่าจ้างแล้ว</span>
                              </span>
                            )}
                            {eligibleForPayroll && (
                              <button
                                type="button"
                                onClick={() => openPayrollSyncModal(rec)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition cursor-pointer"
                              >
                                <Wallet className="w-3.5 h-3.5" />
                                <span>ส่งลงค่าจ้างรายวัน</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal({ staff, record: rec, lockStaff: true })}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                              title="แก้ไขเวลา/สถานะ"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirm({ isOpen: true, isDeleting: false, record: rec })}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                              title="ลบบันทึก"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden space-y-3">
              {filteredRecords.map((rec) => {
                const staff = staffById.get(String(rec.staff_id));
                const displayName = staff ? getStaffDisplayName(staff) : (rec.staff_name_snapshot || rec.staff_id);
                const statusInfo = STATUS_MAP[rec.status] || STATUS_MAP.present;
                const eligibleForPayroll =
                  canManagePayroll &&
                  ['present', 'late', 'half_day'].includes(rec.status) &&
                  !rec.payroll_entry_id;

                return (
                  <div key={rec.id} className="p-4 rounded-2xl border border-slate-100 bg-slate-50/50 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-indigo-600">{formatDateTH(rec.work_date)}</div>
                        <div className="font-bold text-slate-900 text-sm mt-0.5">
                          {displayName}
                          {staff?.nickname ? ` (${staff.nickname})` : ''}
                        </div>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusInfo.color}`}>
                        {statusInfo.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center bg-white rounded-xl p-2.5 border border-slate-100 text-xs">
                      <div>
                        <span className="text-xs text-slate-500 font-bold block">เข้างาน</span>
                        <span className="font-mono font-bold text-emerald-700 tabular-nums">{rec.clock_in || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-slate-500 font-bold block">ออกงาน</span>
                        <span className="font-mono font-bold text-sky-700 tabular-nums">{rec.clock_out || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-slate-500 font-bold block">ชั่วโมง</span>
                        <span className="font-bold text-slate-800 tabular-nums">{formatHoursLabel(rec.work_hours)}</span>
                      </div>
                    </div>

                    {rec.note && (
                      <p className="text-xs text-slate-500 bg-white px-3 py-2 rounded-xl border border-slate-100">
                        {rec.note}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {rec.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              disabled={busyStaffId === String(rec.staff_id)}
                              onClick={() => handleApproveClockIn(staff, rec)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>ยืนยัน</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyStaffId === String(rec.staff_id)}
                              onClick={() => handleRejectClockIn(staff, rec)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>ปฏิเสธ</span>
                            </button>
                          </>
                        )}
                        {canManagePayroll && rec.payroll_entry_id && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>ลงค่าจ้างแล้ว</span>
                          </span>
                        )}
                        {eligibleForPayroll && (
                          <button
                            type="button"
                            onClick={() => openPayrollSyncModal(rec)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition cursor-pointer"
                          >
                            <Wallet className="w-3.5 h-3.5" />
                            <span>ส่งลงค่าจ้างรายวัน</span>
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 ml-auto">
                        <button
                          type="button"
                          onClick={() => openEditModal({ staff, record: rec, lockStaff: true })}
                          className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>แก้ไข</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteConfirm({ isOpen: true, isDeleting: false, record: rec })}
                          className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ลบ</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* MODAL 1: Edit / Add Attendance (react-hook-form + Zod) */}
      {editModalMeta.isOpen && typeof document !== 'undefined' && document.body && createPortal((
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-md backdrop-animate-in"
            onClick={() => !editModalMeta.isSaving && setEditModalMeta((prev) => ({ ...prev, isOpen: false }))}
          />
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white w-full max-w-lg rounded-2xl sm:rounded-3xl shadow-2xl relative z-10 overflow-hidden border border-slate-100 flex flex-col max-h-[90dvh] modal-animate-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 sm:px-6 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    {editModalMeta.id ? 'แก้ไขเวลาเข้า-ออกงาน' : 'บันทึกเวลาเข้า-ออกงาน'}
                  </h3>
                  <p className="text-xs text-slate-500">ระบุเวลาเข้า-ออกและสถานะการทำงาน</p>
                </div>
              </div>
              <button
                type="button"
                disabled={editModalMeta.isSaving}
                onClick={() => setEditModalMeta((prev) => ({ ...prev, isOpen: false }))}
                aria-label="ปิดหน้าต่าง"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAttSubmit(onSubmitAttendance)} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 custom-scrollbar">
              {/* Staff */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">พนักงาน *</label>
                <Controller
                  name="staffId"
                  control={attControl}
                  render={({ field }) => (
                    <StatusDropdown
                      value={field.value}
                      onChange={field.onChange}
                      options={modalStaffOptions}
                      disabled={editModalMeta.lockStaff}
                      showDot={false}
                      placeholder="เลือกพนักงาน"
                      className="h-[44px]"
                    />
                  )}
                />
                {attErrors.staffId && (
                  <p className="text-xs text-rose-600 font-bold mt-1">{attErrors.staffId.message}</p>
                )}
              </div>

              {/* Date + Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">วันที่ทำงาน *</label>
                  <Controller
                    name="workDate"
                    control={attControl}
                    render={({ field }) => (
                      <ModernDateTimePicker
                        value={field.value}
                        onChange={(e) => field.onChange(extractPickerDateStr(e))}
                        hasTime={false}
                        placeholder="เลือกวันที่"
                        className="h-[44px]"
                      />
                    )}
                  />
                  {attErrors.workDate && (
                    <p className="text-xs text-rose-600 font-bold mt-1">{attErrors.workDate.message}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">สถานะการทำงาน</label>
                  <Controller
                    name="status"
                    control={attControl}
                    render={({ field }) => (
                      <StatusDropdown
                        value={field.value}
                        onChange={field.onChange}
                        options={ATTENDANCE_STATUS_OPTIONS}
                        className="h-[44px]"
                      />
                    )}
                  />
                  {attErrors.status && (
                    <p className="text-xs text-rose-600 font-bold mt-1">{attErrors.status.message}</p>
                  )}
                </div>
              </div>

              {/* Clock In & Clock Out */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">เวลาเข้างาน (HH:MM)</label>
                  <Controller
                    name="clockIn"
                    control={attControl}
                    render={({ field }) => (
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        value={field.value || ''}
                        onChange={(e) => field.onChange(normalizeTimeTyping(e.target.value))}
                        onBlur={(e) => {
                          field.onChange(padTimeHHMM(e.target.value));
                          field.onBlur();
                        }}
                        placeholder="เช่น 09:00"
                        className={`w-full h-[44px] px-3.5 bg-white border rounded-xl text-sm font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 transition ${
                          attErrors.clockIn
                            ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500'
                            : 'border-slate-200 focus:ring-indigo-500/20 focus:border-indigo-500'
                        }`}
                      />
                    )}
                  />
                  {attErrors.clockIn && (
                    <p className="text-xs text-rose-600 font-bold mt-1">{attErrors.clockIn.message}</p>
                  )}
                  <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                    {CLOCK_IN_PRESETS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setAttValue('clockIn', t, { shouldValidate: true })}
                        className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-xs font-mono font-bold text-slate-600 tabular-nums transition cursor-pointer"
                      >
                        {t}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setAttValue('clockIn', getCurrentTimeHHMM(), { shouldValidate: true })}
                      className="px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-xs font-bold text-emerald-700 transition cursor-pointer"
                    >
                      ตอนนี้
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">เวลาออกงาน (HH:MM)</label>
                  <Controller
                    name="clockOut"
                    control={attControl}
                    render={({ field }) => (
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        value={field.value || ''}
                        onChange={(e) => field.onChange(normalizeTimeTyping(e.target.value))}
                        onBlur={(e) => {
                          field.onChange(padTimeHHMM(e.target.value));
                          field.onBlur();
                        }}
                        placeholder="เช่น 18:00"
                        className={`w-full h-[44px] px-3.5 bg-white border rounded-xl text-sm font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 transition ${
                          attErrors.clockOut
                            ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500'
                            : 'border-slate-200 focus:ring-indigo-500/20 focus:border-indigo-500'
                        }`}
                      />
                    )}
                  />
                  {attErrors.clockOut && (
                    <p className="text-xs text-rose-600 font-bold mt-1">{attErrors.clockOut.message}</p>
                  )}
                  <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                    {CLOCK_OUT_PRESETS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setAttValue('clockOut', t, { shouldValidate: true })}
                        className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-xs font-mono font-bold text-slate-600 tabular-nums transition cursor-pointer"
                      >
                        {t}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setAttValue('clockOut', getCurrentTimeHHMM(), { shouldValidate: true })}
                      className="px-2 py-0.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-xs font-bold text-sky-700 transition cursor-pointer"
                    >
                      ตอนนี้
                    </button>
                  </div>
                </div>
              </div>

              {/* Computed hours preview */}
              <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                <span className="font-bold text-slate-500 flex items-center gap-1.5">
                  <Timer className="w-4 h-4 text-indigo-500" />
                  ชั่วโมงทำงานที่คำนวณได้
                </span>
                <span className="font-black text-indigo-700 text-sm tabular-nums">
                  {previewModalHours > 0 ? formatHoursLabel(previewModalHours) : 'ยังไม่ครบเข้า-ออก'}
                </span>
              </div>

              {/* Note */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">หมายเหตุ (ไม่บังคับ)</label>
                <input
                  type="text"
                  {...attRegister('note')}
                  placeholder="เช่น ออกงานหน้างานนอกสถานที่, ลาป่วยช่วงบ่าย"
                  className={`w-full h-[44px] px-3.5 bg-white border rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 transition ${
                    attErrors.note
                      ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500'
                      : 'border-slate-200 focus:ring-indigo-500/20 focus:border-indigo-500'
                  }`}
                />
                {attErrors.note && (
                  <p className="text-xs text-rose-600 font-bold mt-1">{attErrors.note.message}</p>
                )}
              </div>
              </div>

              <div className="px-4 py-3 sm:px-6 sm:py-3.5 border-t border-slate-100 bg-white flex items-center sm:justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={editModalMeta.isSaving}
                  onClick={() => setEditModalMeta((prev) => ({ ...prev, isOpen: false }))}
                  className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={editModalMeta.isSaving}
                  className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white border border-transparent shadow-sm text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {editModalMeta.isSaving ? (
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4 shrink-0" />
                  )}
                  <span>{editModalMeta.isSaving ? 'กำลังบันทึก...' : 'บันทึกเวลา'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ), document.body)}

      {/* MODAL 2: 1-Click Payroll Sync Modal (react-hook-form + Zod) */}
      {payrollModalMeta.isOpen && payrollModalMeta.record && typeof document !== 'undefined' && document.body && createPortal((
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-md backdrop-animate-in"
            onClick={() => !payrollModalMeta.isSaving && setPayrollModalMeta((prev) => ({ ...prev, isOpen: false }))}
          />
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white w-full max-w-md rounded-2xl sm:rounded-3xl shadow-2xl relative z-10 overflow-hidden border border-slate-100 flex flex-col max-h-[90dvh] modal-animate-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">ส่งลงค่าจ้างรายวัน</h3>
                  <p className="text-xs text-slate-500">เชื่อมข้อมูลลงสมุดค่าจ้างอัตโนมัติ (ไม่นับซ้ำ)</p>
                </div>
              </div>
              <button
                type="button"
                disabled={payrollModalMeta.isSaving}
                onClick={() => setPayrollModalMeta((prev) => ({ ...prev, isOpen: false }))}
                aria-label="ปิดหน้าต่าง"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleWageSubmit(onSubmitPayrollSync)} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 custom-scrollbar">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-bold">พนักงาน</span>
                  <span className="font-black text-slate-900">
                    {payrollModalMeta.staff
                      ? `${getStaffDisplayName(payrollModalMeta.staff)}${payrollModalMeta.staff.nickname ? ` (${payrollModalMeta.staff.nickname})` : ''}`
                      : payrollModalMeta.record.staff_name_snapshot}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-bold">วันที่ทำงาน</span>
                  <span className="font-bold text-indigo-700 tabular-nums">{formatDateTH(payrollModalMeta.record.work_date)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-bold">สถานะ / เวลา</span>
                  <span className="font-bold text-slate-800 tabular-nums">
                    {(STATUS_MAP[payrollModalMeta.record.status] || STATUS_MAP.present).label}
                    {payrollModalMeta.record.clock_in ? ` · ${payrollModalMeta.record.clock_in}` : ''}
                    {payrollModalMeta.record.clock_out ? `-${payrollModalMeta.record.clock_out}` : ''}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  ยอดค่าจ้างรายวัน (บาท) *
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  {...wageRegister('amountPerDay')}
                  placeholder="เช่น 500"
                  className={`w-full h-[46px] px-4 bg-white border rounded-xl text-base font-black text-slate-900 tabular-nums focus:outline-none focus:ring-2 transition ${
                    wageErrors.amountPerDay
                      ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500'
                      : 'border-slate-200 focus:ring-emerald-500/20 focus:border-emerald-500'
                  }`}
                />
                {wageErrors.amountPerDay && (
                  <p className="text-xs text-rose-600 font-bold mt-1">{wageErrors.amountPerDay.message}</p>
                )}
                {Number(payrollModalMeta.staff?.default_daily_wage) > 0 && (
                  <p className="text-xs text-emerald-700 font-semibold mt-1 tabular-nums">
                    {payrollModalMeta.record.status === 'half_day'
                      ? `คำนวณครึ่งวันจากเรทมาตรฐาน ฿${Number(payrollModalMeta.staff.default_daily_wage).toLocaleString()}/วัน`
                      : `ดึงจากเรทค่าจ้างมาตรฐาน ฿${Number(payrollModalMeta.staff.default_daily_wage).toLocaleString()}/วัน`}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">หมายเหตุรายการค่าจ้าง</label>
                <input
                  type="text"
                  {...wageRegister('note')}
                  placeholder="ระบุหมายเหตุ..."
                  className={`w-full h-[42px] px-3.5 bg-white border rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 transition ${
                    wageErrors.note
                      ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500'
                      : 'border-slate-200 focus:ring-indigo-500/20 focus:border-indigo-500'
                  }`}
                />
                {wageErrors.note && (
                  <p className="text-xs text-rose-600 font-bold mt-1">{wageErrors.note.message}</p>
                )}
              </div>
              </div>

              <div className="px-4 py-3 sm:px-6 sm:py-3.5 border-t border-slate-100 bg-white flex items-center sm:justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={payrollModalMeta.isSaving}
                  onClick={() => setPayrollModalMeta((prev) => ({ ...prev, isOpen: false }))}
                  className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={payrollModalMeta.isSaving}
                  className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white border border-transparent shadow-sm text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {payrollModalMeta.isSaving ? (
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4 shrink-0" />
                  )}
                  {payrollModalMeta.isSaving ? (
                    <span>กำลังบันทึก...</span>
                  ) : (
                    <>
                      <span className="sm:hidden">ยืนยันส่ง</span>
                      <span className="hidden sm:inline">ยืนยันส่งลงค่าจ้าง</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      ), document.body)}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={deleteConfirm.isOpen}
        type="danger"
        title="ยืนยันการลบบันทึกเวลาทำงาน"
        message={
          deleteConfirm.record
            ? `ต้องการลบบันทึกเวลาวันที่ ${formatDateTH(deleteConfirm.record.work_date)} ของ ${deleteConfirm.record.staff_name_snapshot || 'พนักงาน'} ใช่หรือไม่?`
            : ''
        }
        confirmText="ลบบันทึก"
        cancelText="ยกเลิก"
        isLoading={deleteConfirm.isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleteConfirm.isDeleting && setDeleteConfirm({ isOpen: false, isDeleting: false, record: null })}
      />

      {toast.show && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast((prev) => ({ ...prev, show: false }))}
        />
      )}
    </div>
  );
}
