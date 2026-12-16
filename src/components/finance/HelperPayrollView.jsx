import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Users,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Plus,
  Wallet,
  Copy,
  CheckCircle2,
  Trash2,
  ExternalLink,
  AlertTriangle,
  X,
  Check,
  Briefcase,
  Printer,
  Receipt,
  Upload,
  Image as ImageIcon,
  CheckSquare,
  Square
} from 'lucide-react';
import ModernDateTimePicker from '../common/ModernDateTimePicker';
import Toast from '../common/Toast';
import ConfirmDialog from '../common/ConfirmDialog';
import StatusDropdown from '../common/StatusDropdown';
import { printPayrollVoucher } from './PayrollVoucherPrintSheet';
import { loadStaffLocalFirst } from '../../services/syncService.js';
import {
  getMonthBoundsDateStr,
  mergeProjectWageItems,
  mergeWorkAssignmentWageItems,
  detectSameDayWageOverlap,
  computeHelperStatement,
  generateNextVoucherNo,
  buildHelperLineSummaryText,
  addHelperDailyWages,
  addHelperAdvance,
  toggleDailyWagePaidStatus,
  toggleProjectWagePaidStatus,
  toggleWorkAssignmentPaidStatus,
  deleteHelperLedgerEntry,
  settleHelperBalance
} from '../../services/helperPayrollService.js';
import {
  dailyWageFormSchema,
  advanceFormSchema,
  voucherSettlementFormSchema
} from '../../schemas/payrollAndAttendanceSchema.js';
import { formatDate, processImageUrl, getNowDateString } from '../../utils/formatters';
import { uploadTutorialImageToDrive } from '../../utils/tutorialMedia.js';

const MONTHS_TH = [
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

const MONTHS_SHORT_TH = [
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

const formatCurrency = (amount) => {
  const num = Number(amount) || 0;
  return num.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
};

const shiftYearMonth = (ym, deltaMonths) => {
  const safeYm = /^\d{4}-\d{2}$/.test(String(ym || ''))
    ? String(ym)
    : getNowDateString().slice(0, 7);
  const [y, m] = safeYm.split('-').map(Number);
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const formatYearMonthLabel = (ym) => {
  if (!/^\d{4}-\d{2}$/.test(String(ym || ''))) return ym || '';
  const [y, m] = String(ym).split('-').map(Number);
  return `${MONTHS_TH[m - 1] || ''} ${y + 543}`;
};

const formatPayrollDate = (dateStr) => {
  if (!dateStr) return '-';
  const s = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const formatted = formatDate(`${s}T00:00:00`);
    const datePart = formatted ? formatted.split(' ')[0] : '';
    const [y, m, d] = s.split('-').map(Number);
    const shortMonth = MONTHS_SHORT_TH[(m || 1) - 1] || '';
    const shortYear = String((y || 2026) + 543).slice(-2);
    return shortMonth ? `${d} ${shortMonth} ${shortYear} (${datePart})` : datePart || s;
  }
  const full = formatDate(s);
  return full ? full.split(' ')[0] : s;
};

const formatShortChipDate = (dateStr) => {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '-';
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${d} ${MONTHS_SHORT_TH[(m || 1) - 1] || ''} ${y + 543}`;
};

const getStaffDisplayName = (staff) => {
  if (!staff) return 'ทีมงาน';
  const primary = String(staff.name || staff.full_name || staff.nickname || staff.username || 'ทีมงาน').trim();
  const nick = String(staff.nickname || '').trim();
  if (nick && nick !== primary && !primary.includes(`(${nick})`)) {
    return `${primary} (${nick})`;
  }
  return primary;
};

const getStaffInitial = (staff) => {
  const label = String(staff?.nickname || staff?.name || staff?.full_name || staff?.username || '?').trim();
  return label ? label.charAt(0).toUpperCase() : '?';
};

// Remember avatar URLs that failed to load in this session so tab switches/re-renders never flicker
const FAILED_AVATAR_URLS = new Set();

function HelperAvatar({ staff, sizeClass = 'w-9 h-9 text-xs' }) {
  const resolvedSrc = useMemo(
    () => processImageUrl(staff?.avatar_url || staff?.profile_image_url || ''),
    [staff?.avatar_url, staff?.profile_image_url]
  );
  const [failed, setFailed] = useState(() => Boolean(resolvedSrc && FAILED_AVATAR_URLS.has(resolvedSrc)));
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(Boolean(resolvedSrc && FAILED_AVATAR_URLS.has(resolvedSrc)));
    setLoaded(false);
  }, [resolvedSrc]);

  const showImg = Boolean(resolvedSrc) && !failed;

  return (
    <div
      className={`relative ${sizeClass} rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100 flex items-center justify-center font-black shrink-0 overflow-hidden select-none`}
    >
      <span>{getStaffInitial(staff)}</span>
      {showImg && (
        <img
          src={resolvedSrc}
          alt={getStaffDisplayName(staff)}
          loading="lazy"
          decoding="async"
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-150 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => {
            if (resolvedSrc) FAILED_AVATAR_URLS.add(resolvedSrc);
            setFailed(true);
          }}
        />
      )}
    </div>
  );
}

const getStaffDefaultDailyWage = (staff) => {
  const val = Number(staff?.default_daily_wage ?? staff?.defaultDailyWage ?? 0);
  return Number.isFinite(val) && val > 0 ? val : 0;
};

const getItemSelectionKey = (ev) => `${ev.kind}:${ev.id}`;

const isSelectableUnpaid = (ev) =>
  Boolean(
    ev &&
      (ev.kind === 'DAILY_WAGE' || ev.kind === 'PROJECT_WAGE' || ev.kind === 'WORK_ASSIGNMENT') &&
      ev.payoutStatus === 'unpaid' &&
      !ev.settlementId
  );

const uploadSlipToDrive = async (file, folderId, scriptUrl, staffId = '') => {
  const cleanFolderId = String(folderId || '').trim();
  const cleanUrl = String(scriptUrl || '').trim();
  if (!cleanUrl || !cleanFolderId) {
    throw new Error('กรุณาตั้งค่าโฟลเดอร์จัดเก็บสลิปในหน้าตั้งค่าก่อน');
  }

  const shortId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 8)
      : Date.now().toString(36);

  const uploaded = await uploadTutorialImageToDrive(file, cleanFolderId, cleanUrl, 'payroll', {
    entityId: staffId || 'payroll',
    part: 'slip',
    itemId: shortId
  });

  if (!uploaded?.url) {
    throw new Error('ไม่ได้รับลิงก์รูปสลิปหลังอัปโหลด');
  }

  return { url: uploaded.url, localPreview: uploaded.url };
};

function HelperPayrollView({
  activities = [],
  staffList = [],
  helperLedger = [],
  remoteProjectWages = [],
  remoteWorkWages = [],
  onRefreshPayroll,
  onOpenProjectModal,
  shopInfo = {},
  slipsDriveFolderId = '',
  driveUploadUrl = '',
  externalPeriod = null
}) {
  const todayStr = useMemo(() => getNowDateString(), []);
  const thisMonthYm = useMemo(() => todayStr.slice(0, 7), [todayStr]);
  const lastMonthYm = useMemo(() => shiftYearMonth(thisMonthYm, -1), [thisMonthYm]);

  // --- Staff Fallback Loader (with live f2u_staff_updated sync) ---
  const [fallbackStaff, setFallbackStaff] = useState([]);
  useEffect(() => {
    if (Array.isArray(staffList) && staffList.length > 0) return undefined;
    let active = true;
    const reloadStaff = () => {
      loadStaffLocalFirst((loaded) => {
        if (active && Array.isArray(loaded)) {
          setFallbackStaff(loaded);
        }
      }).catch(() => {});
    };
    reloadStaff();
    window.addEventListener('f2u_staff_updated', reloadStaff);
    return () => {
      active = false;
      window.removeEventListener('f2u_staff_updated', reloadStaff);
    };
  }, [staffList]);

  // --- Period Filter State ---
  // 'month' | 'range' | 'all'
  const [periodMode, setPeriodMode] = useState('month');
  const [selectedYm, setSelectedYm] = useState(thisMonthYm);
  const [customRange, setCustomRange] = useState(() => {
    const bounds = getMonthBoundsDateStr(thisMonthYm);
    return { start: bounds.startDate, end: bounds.endDate };
  });

  const isExternalPeriod = Boolean(externalPeriod);

  const { startDate, endDate, periodLabel } = useMemo(() => {
    if (externalPeriod) {
      return {
        startDate: externalPeriod.startDate || '',
        endDate: externalPeriod.endDate || '',
        periodLabel: externalPeriod.label || 'ทั้งหมดทุกงวด'
      };
    }
    if (periodMode === 'all') {
      return { startDate: '', endDate: '', periodLabel: 'ทั้งหมดทุกงวด' };
    }
    if (periodMode === 'range') {
      const s = customRange.start || '';
      const e = customRange.end || '';
      const label =
        s && e
          ? `${formatShortChipDate(s)} - ${formatShortChipDate(e)}`
          : s
            ? `ตั้งแต่ ${formatShortChipDate(s)}`
            : e
              ? `ถึง ${formatShortChipDate(e)}`
              : 'ช่วงวันที่ที่เลือก';
      return { startDate: s, endDate: e, periodLabel: label };
    }
    const bounds = getMonthBoundsDateStr(selectedYm);
    return {
      startDate: bounds.startDate,
      endDate: bounds.endDate,
      periodLabel: formatYearMonthLabel(selectedYm)
    };
  }, [externalPeriod, periodMode, selectedYm, customRange]);

  // --- Optimistic Overrides for Project Expense Paid Status ---
  const [projectExpenseOverrides, setProjectExpenseOverrides] = useState({});

  const projectWageItems = useMemo(() => {
    const merged = mergeProjectWageItems(remoteProjectWages, activities);
    const overrideIds = Object.keys(projectExpenseOverrides);
    if (overrideIds.length === 0) return merged;
    return merged.map((item) => {
      const patch = projectExpenseOverrides[item.id];
      if (!patch) return item;
      return {
        ...item,
        payoutStatus: patch.payoutStatus,
        settlementId: patch.settlementId
      };
    });
  }, [remoteProjectWages, activities, projectExpenseOverrides]);

  // --- Optimistic Overrides for Work Assignment Paid Status ---
  const [workAssignmentOverrides, setWorkAssignmentOverrides] = useState({});

  const workAssignmentWageItems = useMemo(() => {
    const merged = mergeWorkAssignmentWageItems(remoteWorkWages);
    const overrideIds = Object.keys(workAssignmentOverrides);
    if (overrideIds.length === 0) return merged;
    return merged.map((item) => {
      const patch = workAssignmentOverrides[item.id];
      if (!patch) return item;
      return {
        ...item,
        payoutStatus: patch.payoutStatus,
        settlementId: patch.settlementId
      };
    });
  }, [remoteWorkWages, workAssignmentOverrides]);

  // Combine prop/fallback staff + any snapshot staff referenced in ledger/wages
  const allStaffMembers = useMemo(() => {
    const base = Array.isArray(staffList) && staffList.length > 0 ? staffList : fallbackStaff;
    const byId = new Map();
    for (const s of base || []) {
      if (!s || !s.id) continue;
      byId.set(String(s.id), s);
    }
    for (const entry of helperLedger || []) {
      const sid = String(entry?.staff_id || entry?.staffId || '').trim();
      if (sid && !byId.has(sid)) {
        byId.set(sid, {
          id: sid,
          name: entry.staff_name_snapshot || `ทีมงาน #${sid}`,
          nickname: '',
          role_label: 'ทีมงานพาร์ทไทม์',
          avatar_url: ''
        });
      }
    }
    for (const pw of projectWageItems || []) {
      const sid = String(pw?.staffId || pw?.helper_staff_id || '').trim();
      if (sid && !byId.has(sid)) {
        byId.set(sid, {
          id: sid,
          name: `ทีมงาน #${sid}`,
          nickname: '',
          role_label: 'ทีมงานพาร์ทไทม์',
          avatar_url: ''
        });
      }
    }
    for (const ww of workAssignmentWageItems || []) {
      const sid = String(ww?.staffId || ww?.assignee_staff_id || '').trim();
      if (sid && !byId.has(sid)) {
        byId.set(sid, {
          id: sid,
          name: `ทีมงาน #${sid}`,
          nickname: '',
          role_label: 'ทีมงานพาร์ทไทม์',
          avatar_url: ''
        });
      }
    }
    return Array.from(byId.values());
  }, [staffList, fallbackStaff, helperLedger, projectWageItems, workAssignmentWageItems]);

  // --- Compute Statements for Every Helper ---
  const staffSummaries = useMemo(() => {
    return allStaffMembers.map((staff) => {
      const statement = computeHelperStatement({
        staffId: staff.id,
        projectWageItems,
        workAssignmentWageItems,
        ledgerEntries: helperLedger,
        startDate,
        endDate
      });
      const hasActivity =
        statement.timeline.length > 0 ||
        statement.priorCarryOver !== 0 ||
        statement.closingBalance !== 0;
      return {
        staff,
        statement,
        hasActivity
      };
    });
  }, [allStaffMembers, projectWageItems, workAssignmentWageItems, helperLedger, startDate, endDate]);

  const activeHelperSummaries = useMemo(
    () => staffSummaries.filter((s) => s.hasActivity),
    [staffSummaries]
  );

  const [showAllStaff, setShowAllStaff] = useState(true);
  const [staffSearchQuery, setStaffSearchQuery] = useState('');
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  // Keep selectedStaffId valid and sensible
  useEffect(() => {
    if (staffSummaries.length === 0) return;
    const exists = staffSummaries.some((s) => String(s.staff.id) === String(selectedStaffId));
    if (!selectedStaffId || !exists) {
      const preferred = activeHelperSummaries[0] || staffSummaries[0];
      if (preferred) setSelectedStaffId(String(preferred.staff.id));
    }
  }, [staffSummaries, activeHelperSummaries, selectedStaffId]);

  const displayedHelperSummaries = useMemo(() => {
    let base = showAllStaff
      ? staffSummaries
      : staffSummaries.filter((s) => s.hasActivity);
    const q = staffSearchQuery.trim().toLowerCase();
    if (q) {
      base = base.filter(({ staff }) => {
        const hay = `${staff.name || ''} ${staff.nickname || ''} ${staff.username || ''} ${staff.id || ''} ${staff.role_label || ''}`.toLowerCase();
        return hay.includes(q);
      });
    }
    return base;
  }, [staffSummaries, showAllStaff, staffSearchQuery]);

  const openStaffStatementModal = (staffId) => {
    setSelectedStaffId(String(staffId));
    setIsDetailModalOpen(true);
  };

  const selectedBundle = useMemo(() => {
    return (
      staffSummaries.find((s) => String(s.staff.id) === String(selectedStaffId)) ||
      activeHelperSummaries[0] ||
      staffSummaries[0] ||
      null
    );
  }, [staffSummaries, activeHelperSummaries, selectedStaffId]);

  // Overall board totals across all helpers in current period
  const boardTotals = useMemo(() => {
    let totalEarned = 0;
    let totalDaily = 0;
    let totalDailyCount = 0;
    let totalProject = 0;
    let totalProjectCount = 0;
    let totalWorkAssignments = 0;
    let totalWorkAssignmentCount = 0;
    let totalPaidOut = 0;
    let totalPayable = 0;
    let totalOverAdvance = 0;
    for (const { statement } of staffSummaries) {
      totalEarned += statement.earnedTotal || 0;
      totalDaily += statement.dailyTotal || 0;
      totalDailyCount += statement.dailyCount || 0;
      totalProject += statement.projectTotal || 0;
      totalProjectCount += statement.projectCount || 0;
      totalWorkAssignments += statement.workAssignmentTotal || 0;
      totalWorkAssignmentCount += statement.workAssignmentCount || 0;
      totalPaidOut +=
        (statement.paidDirectlyTotal || 0) +
        (statement.advanceTotal || 0) +
        (statement.settlementTotal || 0);
      if (statement.closingBalance > 0) totalPayable += statement.closingBalance;
      else if (statement.closingBalance < 0) totalOverAdvance += Math.abs(statement.closingBalance);
    }
    return {
      totalEarned,
      totalDaily,
      totalDailyCount,
      totalProject,
      totalProjectCount,
      totalWorkAssignments,
      totalWorkAssignmentCount,
      totalPaidOut,
      totalPayable,
      totalOverAdvance
    };
  }, [staffSummaries]);

  // --- Breakdown Filter Tab ---
  // 'all' | 'daily' | 'project' | 'work' | 'deduction'
  const [breakdownTab, setBreakdownTab] = useState('all');

  const filteredTimeline = useMemo(() => {
    const timeline = selectedBundle?.statement?.timeline || [];
    if (breakdownTab === 'daily') return timeline.filter((e) => e.kind === 'DAILY_WAGE');
    if (breakdownTab === 'project') return timeline.filter((e) => e.kind === 'PROJECT_WAGE');
    if (breakdownTab === 'work') return timeline.filter((e) => e.kind === 'WORK_ASSIGNMENT');
    if (breakdownTab === 'deduction') {
      return timeline.filter((e) => e.kind === 'ADVANCE' || e.kind === 'SETTLEMENT');
    }
    return timeline;
  }, [selectedBundle, breakdownTab]);

  // --- Multi-Select Batch Disbursement State ---
  const [selectedItemKeys, setSelectedItemKeys] = useState([]);

  useEffect(() => {
    setSelectedItemKeys([]);
  }, [selectedStaffId, startDate, endDate]);

  const selectableInView = useMemo(
    () => filteredTimeline.filter(isSelectableUnpaid),
    [filteredTimeline]
  );

  const selectedWorkItems = useMemo(() => {
    if (selectedItemKeys.length === 0) return [];
    const keySet = new Set(selectedItemKeys);
    const timeline = selectedBundle?.statement?.timeline || [];
    return timeline.filter((ev) => isSelectableUnpaid(ev) && keySet.has(getItemSelectionKey(ev)));
  }, [selectedItemKeys, selectedBundle]);

  const selectedWorkTotal = useMemo(
    () => selectedWorkItems.reduce((sum, ev) => sum + (Number(ev.amount) || 0), 0),
    [selectedWorkItems]
  );

  const allSelectableInViewSelected = useMemo(() => {
    if (selectableInView.length === 0) return false;
    const keySet = new Set(selectedItemKeys);
    return selectableInView.every((ev) => keySet.has(getItemSelectionKey(ev)));
  }, [selectableInView, selectedItemKeys]);

  const handleToggleSelectItem = (ev) => {
    if (!isSelectableUnpaid(ev)) return;
    const key = getItemSelectionKey(ev);
    setSelectedItemKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleToggleSelectAllUnpaid = () => {
    if (selectableInView.length === 0) return;
    if (allSelectableInViewSelected) {
      const viewKeySet = new Set(selectableInView.map(getItemSelectionKey));
      setSelectedItemKeys((prev) => prev.filter((k) => !viewKeySet.has(k)));
    } else {
      const next = new Set(selectedItemKeys);
      for (const ev of selectableInView) {
        next.add(getItemSelectionKey(ev));
      }
      setSelectedItemKeys(Array.from(next));
    }
  };

  // --- Feedback UI States (Toast & ConfirmDialog) ---
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
  const showToast = useCallback((message, type = 'success') => {
    setToast({ show: true, message, type });
  }, []);

  const [confirmDialog, setConfirmDialog] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'ยืนยัน',
    type: 'danger',
    onConfirm: null
  });
  const [isConfirmLoading, setIsConfirmLoading] = useState(false);

  // --- Slip Lightbox State ---
  const [slipPreviewUrl, setSlipPreviewUrl] = useState(null);

  // =========================================================================
  // MODAL 1: ADD FULL-DAY WAGES (React Hook Form + Zod + Auto-Fill Default Wage)
  // =========================================================================
  const [isDailyModalOpen, setIsDailyModalOpen] = useState(false);
  const [isSavingDaily, setIsSavingDaily] = useState(false);

  const dailyFormHook = useForm({
    resolver: zodResolver(dailyWageFormSchema),
    defaultValues: {
      staffId: '',
      dates: [],
      amountPerDay: '',
      note: '',
      paidImmediately: false
    }
  });

  const watchedDailyStaffId = dailyFormHook.watch('staffId');
  const watchedDailyDates = dailyFormHook.watch('dates') || [];
  const watchedDailyRate = dailyFormHook.watch('amountPerDay');
  const watchedDailyPaidImmediately = dailyFormHook.watch('paidImmediately');

  const openDailyModal = (prefillStaffId) => {
    const sid = String(prefillStaffId || selectedBundle?.staff?.id || allStaffMembers[0]?.id || '');
    const targetStaff = allStaffMembers.find((s) => String(s.id) === sid);
    const defaultWage = getStaffDefaultDailyWage(targetStaff);
    dailyFormHook.reset({
      staffId: sid,
      dates: [todayStr],
      amountPerDay: defaultWage > 0 ? String(defaultWage) : '',
      note: '',
      paidImmediately: false
    });
    setIsDailyModalOpen(true);
  };

  const handleAddQueuedDate = (dateVal) => {
    const cleaned = String(dateVal || '').trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) return;
    const current = dailyFormHook.getValues('dates') || [];
    if (current.includes(cleaned)) return;
    dailyFormHook.setValue('dates', [...current, cleaned].sort(), { shouldValidate: true });
  };

  const handleRemoveQueuedDate = (dateVal) => {
    const current = dailyFormHook.getValues('dates') || [];
    dailyFormHook.setValue(
      'dates',
      current.filter((d) => d !== dateVal),
      { shouldValidate: true }
    );
  };

  const dailyOverlapWarnings = useMemo(() => {
    if (!isDailyModalOpen || !watchedDailyStaffId || watchedDailyDates.length === 0) return [];
    const warnings = [];
    for (const d of watchedDailyDates) {
      const check = detectSameDayWageOverlap({
        staffId: watchedDailyStaffId,
        dateStr: d,
        addingType: 'DAILY_WAGE',
        projectWageItems,
        ledgerEntries: helperLedger
      });
      if (check.hasOverlap && check.message) {
        warnings.push({ date: d, type: check.type, message: check.message });
      }
    }
    return warnings;
  }, [isDailyModalOpen, watchedDailyStaffId, watchedDailyDates, projectWageItems, helperLedger]);

  const handleSubmitDailyWages = dailyFormHook.handleSubmit(async (data) => {
    setIsSavingDaily(true);
    try {
      const targetStaff = allStaffMembers.find((s) => String(s.id) === String(data.staffId));
      await addHelperDailyWages({
        staffId: data.staffId,
        staffName: getStaffDisplayName(targetStaff),
        dates: data.dates,
        amountPerDay: data.amountPerDay,
        note: data.note,
        paidImmediately: Boolean(data.paidImmediately)
      });
      setSelectedStaffId(String(data.staffId));
      await onRefreshPayroll?.();
      setIsDailyModalOpen(false);
      const hasOutOfPeriodDate = data.dates.some(
        (d) => (startDate && d < startDate) || (endDate && d > endDate)
      );
      const baseMsg = `บันทึกค่าจ้างเหมาทั้งวัน ${data.dates.length} วัน (รวม ฿${formatCurrency(
        data.amountPerDay * data.dates.length
      )}) เรียบร้อย`;
      showToast(
        hasOutOfPeriodDate
          ? `${baseMsg} (วันที่ที่เลือกอยู่นอกงวด "${periodLabel}" กดเปลี่ยนเดือนด้านบนเพื่อดูรายการ)`
          : baseMsg,
        'success'
      );
    } catch (err) {
      showToast(err?.message || 'ไม่สามารถบันทึกค่าจ้างได้', 'error');
    } finally {
      setIsSavingDaily(false);
    }
  });

  // =========================================================================
  // MODAL 2: CASH ADVANCE / MID-MONTH INSTALLMENT (React Hook Form + Zod)
  // =========================================================================
  const [isAdvanceModalOpen, setIsAdvanceModalOpen] = useState(false);
  const [isSavingAdvance, setIsSavingAdvance] = useState(false);

  const advanceFormHook = useForm({
    resolver: zodResolver(advanceFormSchema),
    defaultValues: {
      staffId: '',
      dateStr: todayStr,
      amount: '',
      note: '',
      voucherNo: '',
      slipUrl: ''
    }
  });

  const openAdvanceModal = () => {
    const sid = String(selectedBundle?.staff?.id || allStaffMembers[0]?.id || '');
    advanceFormHook.reset({
      staffId: sid,
      dateStr: todayStr,
      amount: '',
      note: '',
      voucherNo: '',
      slipUrl: ''
    });
    setIsAdvanceModalOpen(true);
  };

  const handleSubmitAdvance = advanceFormHook.handleSubmit(async (data) => {
    setIsSavingAdvance(true);
    try {
      const targetStaff = allStaffMembers.find((s) => String(s.id) === String(data.staffId));
      await addHelperAdvance({
        staffId: data.staffId,
        staffName: getStaffDisplayName(targetStaff),
        dateStr: data.dateStr,
        amount: data.amount,
        note: data.note,
        voucherNo: data.voucherNo,
        slipUrl: data.slipUrl
      });
      setSelectedStaffId(String(data.staffId));
      await onRefreshPayroll?.();
      setIsAdvanceModalOpen(false);
      showToast(`บันทึกเบิกล่วงหน้า ฿${formatCurrency(data.amount)} เรียบร้อย`, 'success');
    } catch (err) {
      showToast(err?.message || 'ไม่สามารถบันทึกยอดเบิกล่วงหน้าได้', 'error');
    } finally {
      setIsSavingAdvance(false);
    }
  });

  // =========================================================================
  // MODAL 3: ERP PAYMENT VOUCHER / BATCH & FULL SETTLEMENT (RHF + Zod + Slip)
  // =========================================================================
  const [isSettleModalOpen, setIsSettleModalOpen] = useState(false);
  const [isSavingSettle, setIsSavingSettle] = useState(false);
  const [settleContext, setSettleContext] = useState({
    mode: 'full', // 'full' | 'batch'
    itemsToSettle: [],
    voucherNoEdited: false,
    slipLocalPreview: '',
    isUploadingSlip: false,
    completedVoucher: null
  });
  const slipFileInputRef = useRef(null);

  const settleFormHook = useForm({
    resolver: zodResolver(voucherSettlementFormSchema),
    defaultValues: {
      voucherNo: '',
      settlementDate: todayStr,
      amountToSettle: 0,
      note: '',
      slipUrl: ''
    }
  });

  const watchedSettleAmount = settleFormHook.watch('amountToSettle');
  const watchedSettleSlipUrl = settleFormHook.watch('slipUrl');

  const openSettleModal = ({ mode = 'full', items = null, amount = null } = {}) => {
    if (!selectedBundle) return;
    const isBatch = mode === 'batch';
    const itemsToSettle = isBatch
      ? Array.isArray(items)
        ? items
        : selectedWorkItems
      : selectedBundle.statement.settleableWorkItems;

    const amountToSettle = isBatch
      ? amount !== null && amount !== undefined
        ? Number(amount) || 0
        : itemsToSettle.reduce((sum, it) => sum + (Number(it.amount) || 0), 0)
      : Number(selectedBundle.statement.closingBalance) || 0;

    if (amountToSettle <= 0) return;

    const nextVoucherNo = generateNextVoucherNo(helperLedger, todayStr);
    const defaultNote = isBatch
      ? `จ่ายค่าจ้างที่เลือก ${itemsToSettle.length} รายการ (งวด ${periodLabel})`
      : `โอนเคลียร์ค่าจ้างงวด ${periodLabel}`;

    settleFormHook.reset({
      voucherNo: nextVoucherNo,
      settlementDate: todayStr,
      amountToSettle,
      note: defaultNote,
      slipUrl: ''
    });

    setSettleContext({
      mode: isBatch ? 'batch' : 'full',
      itemsToSettle,
      voucherNoEdited: false,
      slipLocalPreview: '',
      isUploadingSlip: false,
      completedVoucher: null
    });
    setIsSettleModalOpen(true);
  };

  const handleSettleSlipFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('กรุณาเลือกไฟล์รูปภาพ (JPG, PNG, WebP)', 'error');
      return;
    }

    setSettleContext((prev) => ({ ...prev, isUploadingSlip: true }));
    try {
      const { url, localPreview } = await uploadSlipToDrive(
        file,
        slipsDriveFolderId,
        driveUploadUrl,
        selectedBundle?.staff?.id || ''
      );
      settleFormHook.setValue('slipUrl', url, { shouldValidate: true });
      setSettleContext((prev) => ({
        ...prev,
        slipLocalPreview: localPreview,
        isUploadingSlip: false
      }));
      showToast('อัปโหลดสลิปโอนเงินเรียบร้อย', 'success');
    } catch (err) {
      setSettleContext((prev) => ({ ...prev, isUploadingSlip: false }));
      showToast(err?.message || 'อัปโหลดสลิปไม่สำเร็จ', 'error');
    }
  };

  const handleRemoveSettleSlip = () => {
    settleFormHook.setValue('slipUrl', '', { shouldValidate: false });
    setSettleContext((prev) => ({ ...prev, slipLocalPreview: '' }));
  };

  const handleSubmitSettlement = settleFormHook.handleSubmit(async (data) => {
    if (!selectedBundle) return;
    const { staff, statement } = selectedBundle;
    if (settleContext.isUploadingSlip) {
      showToast('กรุณารออัปโหลดสลิปให้เสร็จก่อนบันทึก', 'error');
      return;
    }

    setIsSavingSettle(true);
    try {
      const settledRow = await settleHelperBalance({
        staffId: staff.id,
        staffName: getStaffDisplayName(staff),
        settlementDate: data.settlementDate,
        amountToSettle: Number(data.amountToSettle),
        note: data.note,
        voucherNo: data.voucherNo,
        slipUrl: data.slipUrl,
        settleableWorkItems: settleContext.itemsToSettle
      });

      const projPatches = {};
      const workPatches = {};
      for (const item of settleContext.itemsToSettle || []) {
        if (item.kind === 'PROJECT_WAGE') {
          projPatches[item.id] = {
            payoutStatus: 'paid',
            settlementId: settledRow?.id || 'settled'
          };
        } else if (item.kind === 'WORK_ASSIGNMENT') {
          workPatches[item.id] = {
            payoutStatus: 'paid',
            settlementId: settledRow?.id || 'settled'
          };
        }
      }
      if (Object.keys(projPatches).length > 0) {
        setProjectExpenseOverrides((prev) => ({ ...prev, ...projPatches }));
      }
      if (Object.keys(workPatches).length > 0) {
        setWorkAssignmentOverrides((prev) => ({ ...prev, ...workPatches }));
      }

      setSelectedItemKeys([]);
      await onRefreshPayroll?.();

      setSettleContext((prev) => ({
        ...prev,
        completedVoucher: {
          staff,
          voucherNo: data.voucherNo,
          voucherDate: data.settlementDate,
          periodLabel,
          items: prev.itemsToSettle,
          statement: prev.mode === 'full' ? statement : null,
          amountPaid: Number(data.amountToSettle),
          note: data.note,
          slipUrl: data.slipUrl
        }
      }));

      showToast(
        `บันทึกใบสำคัญจ่าย ${data.voucherNo} (฿${formatCurrency(data.amountToSettle)}) เรียบร้อย`,
        'success'
      );
    } catch (err) {
      showToast(err?.message || 'ไม่สามารถบันทึกการจ่ายเงินได้', 'error');
    } finally {
      setIsSavingSettle(false);
    }
  });

  // Close custom modals on Escape
  useEffect(() => {
    if (!isDetailModalOpen && !isDailyModalOpen && !isAdvanceModalOpen && !isSettleModalOpen && !slipPreviewUrl) return;
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (slipPreviewUrl) setSlipPreviewUrl(null);
      else if (isDailyModalOpen && !isSavingDaily) setIsDailyModalOpen(false);
      else if (isAdvanceModalOpen && !isSavingAdvance) setIsAdvanceModalOpen(false);
      else if (isSettleModalOpen && !isSavingSettle && !settleContext.isUploadingSlip) {
        setIsSettleModalOpen(false);
      } else if (isDetailModalOpen) {
        setIsDetailModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isDetailModalOpen,
    slipPreviewUrl,
    isDailyModalOpen,
    isAdvanceModalOpen,
    isSettleModalOpen,
    isSavingDaily,
    isSavingAdvance,
    isSavingSettle,
    settleContext.isUploadingSlip
  ]);

  // --- Copy LINE Summary ---
  const handleCopyLineSummary = async () => {
    if (!selectedBundle) return;
    const text = buildHelperLineSummaryText({
      staffName: getStaffDisplayName(selectedBundle.staff),
      periodLabel,
      statement: selectedBundle.statement
    });
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast(`คัดลอกสรุปส่ง LINE ของ ${getStaffDisplayName(selectedBundle.staff)} แล้ว`, 'success');
    } catch {
      showToast('ไม่สามารถคัดลอกข้อความไปยังคลิปบอร์ดได้', 'error');
    }
  };

  // --- Print Full Period Statement A4 ---
  const handlePrintPeriodStatement = () => {
    if (!selectedBundle) return;
    const { staff, statement } = selectedBundle;
    const allWorkItems = [
      ...(statement.dailyItems || []),
      ...(statement.projectItems || []),
      ...(statement.workAssignmentItems || [])
    ].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    const ok = printPayrollVoucher({
      shopInfo,
      staff,
      voucherNo: '',
      voucherDate: todayStr,
      periodLabel,
      items: allWorkItems,
      statement,
      amountPaid: Math.max(0, statement.closingBalance),
      note: `ใบสรุปยอดค่าจ้างประจำงวด ${periodLabel}`
    });
    if (!ok) {
      showToast('ไม่สามารถเปิดหน้าต่างพิมพ์เอกสารได้', 'error');
    }
  };

  // --- Print Specific Voucher Row (SETTLEMENT / ADVANCE) A4 ---
  const handlePrintRowVoucher = (ev) => {
    if (!selectedBundle || !ev) return;
    const { staff } = selectedBundle;

    let linkedItems = [];
    if (ev.kind === 'SETTLEMENT') {
      const sid = String(staff.id);
      const linkedDaily = (helperLedger || [])
        .filter(
          (row) =>
            String(row.staff_id || row.staffId) === sid &&
            row.entry_type === 'DAILY_WAGE' &&
            String(row.settlement_id || row.settlementId || '') === String(ev.id)
        )
        .map((row) => ({
          id: String(row.id),
          kind: 'DAILY_WAGE',
          date: row.entry_date || row.date || '',
          amount: Number(row.amount) || 0,
          note: row.note || ''
        }));

      const linkedProjects = (projectWageItems || [])
        .filter(
          (p) =>
            String(p.staffId || p.helper_staff_id) === sid &&
            String(p.settlementId || p.settlement_id || '') === String(ev.id)
        )
        .map((p) => ({
          id: String(p.id),
          kind: 'PROJECT_WAGE',
          date: p.date || '',
          amount: Number(p.amount) || 0,
          projectId: p.projectId || '',
          projectName: p.projectName || '',
          customerName: p.customerName || '',
          note: p.detail || ''
        }));

      const linkedWorkAssignments = (workAssignmentWageItems || [])
        .filter(
          (w) =>
            String(w.staffId || w.assignee_staff_id) === sid &&
            String(w.settlementId || w.settlement_id || '') === String(ev.id)
        )
        .map((w) => ({
          id: String(w.id),
          kind: 'WORK_ASSIGNMENT',
          date: w.date || '',
          amount: Number(w.amount) || 0,
          projectId: w.projectId || '',
          projectName: w.projectName || '',
          taskCode: w.taskCode || '',
          title: w.title || '',
          note: w.title || ''
        }));

      linkedItems = [...linkedDaily, ...linkedProjects, ...linkedWorkAssignments];
    }

    const ok = printPayrollVoucher({
      shopInfo,
      staff,
      voucherNo: ev.voucherNo || (ev.kind === 'ADVANCE' ? 'ADVANCE' : ''),
      voucherDate: ev.date || todayStr,
      periodLabel,
      items: linkedItems,
      statement: null,
      amountPaid: ev.amount,
      note: ev.note || (ev.kind === 'ADVANCE' ? 'เบิกล่วงหน้า / จ่ายเป็นงวด' : 'โอนเคลียร์ยอดค่าจ้างสุทธิ'),
      slipUrl: ev.slipUrl || ''
    });

    if (!ok) {
      showToast('ไม่สามารถเปิดหน้าต่างพิมพ์ใบสำคัญจ่ายได้', 'error');
    }
  };

  // --- 1-Click Paid Status Toggle ---
  const [togglingRowId, setTogglingRowId] = useState(null);

  const handleToggleRowPaid = async (ev) => {
    if (!ev || ev.settlementId || togglingRowId) return;
    const nextPaid = ev.payoutStatus !== 'paid';
    setTogglingRowId(ev.id);
    try {
      if (ev.kind === 'DAILY_WAGE') {
        await toggleDailyWagePaidStatus(ev.id, nextPaid);
      } else if (ev.kind === 'PROJECT_WAGE') {
        await toggleProjectWagePaidStatus(ev.id, nextPaid);
        setProjectExpenseOverrides((prev) => ({
          ...prev,
          [ev.id]: { payoutStatus: nextPaid ? 'paid' : 'unpaid', settlementId: null }
        }));
      } else if (ev.kind === 'WORK_ASSIGNMENT') {
        await toggleWorkAssignmentPaidStatus(ev.id, nextPaid);
        setWorkAssignmentOverrides((prev) => ({
          ...prev,
          [ev.id]: { payoutStatus: nextPaid ? 'paid' : 'unpaid', settlementId: null }
        }));
      }
      if (nextPaid) {
        const key = getItemSelectionKey(ev);
        setSelectedItemKeys((prev) => prev.filter((k) => k !== key));
      }
      await onRefreshPayroll?.();
      showToast(
        nextPaid
          ? `เปลี่ยนสถานะเป็น "จ่ายแล้ว" (หักออกจากยอดค้างโอนอัตโนมัติ)`
          : `เปลี่ยนสถานะกลับเป็น "รอจ่ายสิ้นงวด"`,
        'success'
      );
    } catch (err) {
      showToast(err?.message || 'เปลี่ยนสถานะการจ่ายไม่สำเร็จ', 'error');
    } finally {
      setTogglingRowId(null);
    }
  };

  // --- Delete Ledger Entry ---
  const handleRequestDeleteEntry = (ev) => {
    if (!ev || ev.kind === 'PROJECT_WAGE' || ev.kind === 'WORK_ASSIGNMENT') return;
    const kindName =
      ev.kind === 'DAILY_WAGE'
        ? 'ค่าจ้างเหมาทั้งวัน'
        : ev.kind === 'ADVANCE'
          ? 'รายการเบิกล่วงหน้า'
          : 'รายการโอนเคลียร์ยอดสุทธิ';

    const extraNotice =
      ev.kind === 'SETTLEMENT'
        ? ' (รายการค่าจ้างที่ถูกผูกเคลียร์ไว้กับรอบนี้จะถูกปลดล็อกกลับเป็น "รอจ่าย" อัตโนมัติ)'
        : '';

    setConfirmDialog({
      isOpen: true,
      title: `ยืนยันการลบ${kindName}`,
      message: `ต้องการลบ${kindName} วันที่ ${formatShortChipDate(ev.date)} จำนวน ฿${formatCurrency(ev.amount)} หรือไม่?${extraNotice}`,
      confirmText: 'ลบรายการ',
      type: 'danger',
      onConfirm: async () => {
        setIsConfirmLoading(true);
        try {
          await deleteHelperLedgerEntry(ev);
          if (ev.kind === 'SETTLEMENT') {
            setProjectExpenseOverrides((prev) => {
              const next = { ...prev };
              for (const [expId, val] of Object.entries(next)) {
                if (val?.settlementId === ev.id) {
                  next[expId] = { payoutStatus: 'unpaid', settlementId: null };
                }
              }
              return next;
            });
            setWorkAssignmentOverrides((prev) => {
              const next = { ...prev };
              for (const [workId, val] of Object.entries(next)) {
                if (val?.settlementId === ev.id) {
                  next[workId] = { payoutStatus: 'unpaid', settlementId: null };
                }
              }
              return next;
            });
          }
          await onRefreshPayroll?.();
          showToast('ลบรายการเรียบร้อยแล้ว', 'success');
        } catch (err) {
          showToast(err?.message || 'ลบรายการไม่สำเร็จ', 'error');
        } finally {
          setIsConfirmLoading(false);
          setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        }
      }
    });
  };

  const staffDropdownOptions = useMemo(
    () =>
      allStaffMembers.map((s) => {
        const defWage = getStaffDefaultDailyWage(s);
        return {
          value: String(s.id),
          label: `${getStaffDisplayName(s)}${s.role_label ? ` · ${s.role_label}` : ''}${
            defWage > 0 ? ` (฿${formatCurrency(defWage)}/วัน)` : ''
          }`
        };
      }),
    [allStaffMembers]
  );

  const selectedStatement = selectedBundle?.statement || null;
  const selectedStaff = selectedBundle?.staff || null;
  const selectedStaffDefaultWage = getStaffDefaultDailyWage(selectedStaff);
  const totalDeductedInPeriod = selectedStatement
    ? selectedStatement.paidDirectlyTotal +
      selectedStatement.advanceTotal +
      selectedStatement.settlementTotal
    : 0;

  const dailyErrors = dailyFormHook.formState.errors;
  const advanceErrors = advanceFormHook.formState.errors;
  const settleErrors = settleFormHook.formState.errors;

  return (
    <div className="space-y-5">
      {/* =====================================================================
          1. TOP HEADER & 5-CARD PAYROLL KPI SUMMARY
         ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Title & Synced Period Badge */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 border border-indigo-100">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                  บัญชีค่าจ้างทีมงาน & พาร์ทไทม์
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200/80 text-xs font-bold">
                  <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                  <span>งวด: {periodLabel}</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">
                รวมค่าจ้างเหมาทั้งวัน · รายโปรเจกต์ · รายชิ้นงาน · ออกใบสำคัญจ่ายแนบสลิปและพิมพ์ A4
              </p>
            </div>
          </div>

          {/* Internal Period Filter (only when used standalone without externalPeriod) */}
          {!isExternalPeriod && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex flex-wrap items-center bg-slate-100 p-1 rounded-xl border border-slate-200/90 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setPeriodMode('month');
                    setSelectedYm(thisMonthYm);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    periodMode === 'month' && selectedYm === thisMonthYm
                      ? 'bg-white text-indigo-700 shadow-2xs ring-1 ring-black/5'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  เดือนนี้
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPeriodMode('month');
                    setSelectedYm(lastMonthYm);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    periodMode === 'month' && selectedYm === lastMonthYm
                      ? 'bg-white text-indigo-700 shadow-2xs ring-1 ring-black/5'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  เดือนที่แล้ว
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (periodMode !== 'range') {
                      const bounds = getMonthBoundsDateStr(selectedYm);
                      setCustomRange((prev) => ({
                        start: prev.start || bounds.startDate,
                        end: prev.end || bounds.endDate
                      }));
                    }
                    setPeriodMode('range');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    periodMode === 'range'
                      ? 'bg-white text-indigo-700 shadow-2xs ring-1 ring-black/5'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  เลือกช่วงวันที่
                </button>
                <button
                  type="button"
                  onClick={() => setPeriodMode('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    periodMode === 'all'
                      ? 'bg-white text-indigo-700 shadow-2xs ring-1 ring-black/5'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ทั้งหมด
                </button>
              </div>

              {/* Fast < prev month / next month > switcher in monthly mode */}
              {periodMode === 'month' && (
                <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-0.5 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setSelectedYm((prev) => shiftYearMonth(prev, -1))}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                    title="เดือนก่อนหน้า"
                    aria-label="เดือนก่อนหน้า"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-[145px]">
                    <ModernDateTimePicker
                      value={selectedYm}
                      onChange={(e) => {
                        if (e?.target?.value) setSelectedYm(e.target.value);
                      }}
                      pickerType="month"
                      hasTime={false}
                      compact={true}
                      className="border-0 bg-transparent shadow-none py-1 px-2 hover:border-0"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedYm((prev) => shiftYearMonth(prev, 1))}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                    title="เดือนถัดไป"
                    aria-label="เดือนถัดไป"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Custom Date Range Pickers (standalone mode only) */}
        {!isExternalPeriod && periodMode === 'range' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">ตั้งแต่วันที่</label>
              <ModernDateTimePicker
                value={customRange.start}
                onChange={(e) =>
                  setCustomRange((prev) => ({ ...prev, start: e?.target?.value || '' }))
                }
                hasTime={false}
                compact={true}
                placeholder="เลือกวันเริ่มต้น..."
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">ถึงวันที่</label>
              <ModernDateTimePicker
                value={customRange.end}
                onChange={(e) =>
                  setCustomRange((prev) => ({ ...prev, end: e?.target?.value || '' }))
                }
                hasTime={false}
                compact={true}
                placeholder="เลือกวันสิ้นสุด..."
              />
            </div>
          </div>
        )}

        {/* 5-Card Payroll Summary KPI Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
          {/* 1. ทั้งหมด */}
          <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5">
            <div className="text-xs font-bold text-slate-500">ทั้งหมด</div>
            <div className="mt-1 text-lg sm:text-xl font-black text-slate-900 tabular-nums tracking-tight">
              ฿{formatCurrency(boardTotals.totalEarned)}
            </div>
            <div className="mt-0.5 text-xs font-semibold text-slate-500 tabular-nums">
              {activeHelperSummaries.length} คนมีรายการ
            </div>
          </div>

          {/* 2. รายวัน */}
          <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-3.5">
            <div className="text-xs font-bold text-indigo-600">รายวัน</div>
            <div className="mt-1 text-lg sm:text-xl font-black text-indigo-950 tabular-nums tracking-tight">
              ฿{formatCurrency(boardTotals.totalDaily)}
            </div>
            <div className="mt-0.5 text-xs font-semibold text-indigo-700/80 tabular-nums">
              {boardTotals.totalDailyCount} วัน
            </div>
          </div>

          {/* 3. รายโปรเจกต์ */}
          <div className="rounded-xl border border-sky-200/70 bg-sky-50/40 p-3.5">
            <div className="text-xs font-bold text-sky-600">รายโปรเจกต์</div>
            <div className="mt-1 text-lg sm:text-xl font-black text-sky-950 tabular-nums tracking-tight">
              ฿{formatCurrency(boardTotals.totalProject)}
            </div>
            <div className="mt-0.5 text-xs font-semibold text-sky-700/80 tabular-nums">
              {boardTotals.totalProjectCount} งาน
              {boardTotals.totalWorkAssignmentCount > 0
                ? ` · ชิ้นงาน ${boardTotals.totalWorkAssignmentCount} (฿${formatCurrency(boardTotals.totalWorkAssignments)})`
                : ''}
            </div>
          </div>

          {/* 4. จ่ายแล้ว */}
          <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-3.5">
            <div className="text-xs font-bold text-emerald-700">จ่ายแล้ว</div>
            <div className="mt-1 text-lg sm:text-xl font-black text-emerald-900 tabular-nums tracking-tight">
              ฿{formatCurrency(boardTotals.totalPaidOut)}
            </div>
            <div className="mt-0.5 text-xs font-semibold text-emerald-700/80">
              จ่ายแยก / เบิก / เคลียร์
            </div>
          </div>

          {/* 5. ค่าจ้างรอจ่าย */}
          <div
            className={`col-span-2 sm:col-span-1 rounded-xl border p-3.5 ${
              boardTotals.totalPayable > 0
                ? 'border-amber-200 bg-amber-50/70'
                : 'border-emerald-200 bg-emerald-50/60'
            }`}
          >
            <div
              className={`text-xs font-bold ${
                boardTotals.totalPayable > 0 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              ค่าจ้างรอจ่าย
            </div>
            <div
              className={`mt-1 text-lg sm:text-xl font-black tabular-nums tracking-tight ${
                boardTotals.totalPayable > 0 ? 'text-amber-900' : 'text-emerald-700'
              }`}
            >
              {boardTotals.totalPayable > 0
                ? `฿${formatCurrency(boardTotals.totalPayable)}`
                : 'เคลียร์ครบ ✓'}
            </div>
            <div className="mt-0.5 text-xs font-semibold">
              {boardTotals.totalOverAdvance > 0 ? (
                <span className="text-violet-700 tabular-nums">
                  เบิกเกินสะสม -฿{formatCurrency(boardTotals.totalOverAdvance)}
                </span>
              ) : boardTotals.totalPayable > 0 ? (
                <span className="text-amber-700/90">ยอดค้างโอนสุทธิในงวด</span>
              ) : (
                <span className="text-emerald-700/80">ไม่มียอดค้างโอน</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          2. CLEAN ERP STAFF PAYROLL TABLE (Click row to open Statement Modal)
         ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {/* Table Toolbar */}
        <div className="p-4 sm:px-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-black text-slate-800">
              ตารางสรุปค่าจ้างรายบุคคล
            </h3>
            <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
              แสดง {displayedHelperSummaries.length} / {staffSummaries.length} คน
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={staffSearchQuery}
              onChange={(e) => setStaffSearchQuery(e.target.value)}
              placeholder="ค้นหาชื่อพนักงาน..."
              className="w-full sm:w-48 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
            />
            <button
              type="button"
              onClick={() => setShowAllStaff((prev) => !prev)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                !showAllStaff
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {showAllStaff
                ? `เฉพาะคนที่มีรายการ (${activeHelperSummaries.length})`
                : `แสดงทุกคน (${staffSummaries.length})`}
            </button>
            <button
              type="button"
              onClick={() => openDailyModal(selectedStaff?.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-2xs transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>ลงค่าจ้างทั้งวัน</span>
            </button>
          </div>
        </div>

        {displayedHelperSummaries.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-2.5">
            <p className="text-sm font-bold text-slate-600">
              {staffSearchQuery.trim()
                ? `ไม่พบรายชื่อที่ตรงกับ "${staffSearchQuery.trim()}"`
                : `ยังไม่มีรายการค่าจ้างในงวด ${periodLabel}`}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {!showAllStaff && (
                <button
                  type="button"
                  onClick={() => setShowAllStaff(true)}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold transition cursor-pointer"
                >
                  แสดงรายชื่อพนักงานทั้งหมด ({staffSummaries.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => openDailyModal()}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer"
              >
                📅 + ลงค่าจ้างทั้งวัน
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop ERP Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[920px] text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200/80 text-xs font-bold text-slate-600 tracking-normal">
                    <th className="py-3 px-4">พนักงาน / ตำแหน่ง</th>
                    <th className="py-3 px-3 text-right">เรท/วัน</th>
                    <th className="py-3 px-3 text-right">เหมาทั้งวัน</th>
                    <th className="py-3 px-3 text-right">รายโปรเจกต์</th>
                    <th className="py-3 px-3 text-right">จ่ายแยก / เบิกแล้ว</th>
                    <th className="py-3 px-3 text-right">คงเหลือต้องโอน</th>
                    <th className="py-3 px-4 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {displayedHelperSummaries.map(({ staff, statement }) => {
                    const defWage = getStaffDefaultDailyWage(staff);
                    const bal = statement.closingBalance;
                    const deducted =
                      statement.paidDirectlyTotal + statement.advanceTotal + statement.settlementTotal;

                    return (
                      <tr
                        key={staff.id}
                        onClick={() => openStaffStatementModal(staff.id)}
                        className="hover:bg-indigo-50/40 transition-colors cursor-pointer group"
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <HelperAvatar staff={staff} />
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 group-hover:text-indigo-700 transition truncate">
                                {getStaffDisplayName(staff)}
                              </div>
                              <div className="text-xs text-slate-500 truncate">
                                {staff.role_label || staff.role || 'ทีมงาน'} · <span className="font-mono">{staff.id}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-xs font-semibold text-slate-600">
                          {defWage > 0 ? `฿${formatCurrency(defWage)}` : <span className="text-slate-400">-</span>}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums">
                          <div className="font-bold text-slate-800">฿{formatCurrency(statement.dailyTotal)}</div>
                          <div className="text-xs text-slate-500">{statement.dailyCount} วัน</div>
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums">
                          <div className="font-bold text-slate-800">฿{formatCurrency(statement.projectTotal)}</div>
                          <div className="text-xs text-slate-500">
                            {statement.projectCount} งาน
                            {(statement.workAssignmentCount || 0) > 0 && (
                              <span className="ml-1 text-fuchsia-700 font-semibold">
                                · ชิ้นงาน ฿{formatCurrency(statement.workAssignmentTotal)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums">
                          <div className={`font-bold ${deducted > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                            {deducted > 0 ? `-฿${formatCurrency(deducted)}` : '฿0'}
                          </div>
                          {statement.priorCarryOver !== 0 && (
                            <div
                              className={`text-xs font-bold ${
                                statement.priorCarryOver > 0 ? 'text-amber-700' : 'text-violet-700'
                              }`}
                            >
                              ยกมา {statement.priorCarryOver > 0 ? '+' : '-'}฿{formatCurrency(Math.abs(statement.priorCarryOver))}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums">
                          {bal > 0 ? (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-black bg-amber-50 text-amber-800 border border-amber-200">
                              ค้างโอน ฿{formatCurrency(bal)}
                            </span>
                          ) : bal < 0 ? (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-black bg-violet-50 text-violet-700 border border-violet-200">
                              เบิกเกิน -฿{formatCurrency(Math.abs(bal))}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              เคลียร์ครบ ✓
                            </span>
                          )}
                        </td>
                        <td
                          className="py-3.5 px-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openDailyModal(staff.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-xs font-bold transition cursor-pointer"
                              title="ลงค่าจ้างเหมาทั้งวัน"
                            >
                              + รายวัน
                            </button>
                            <button
                              type="button"
                              onClick={() => openStaffStatementModal(staff.id)}
                              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-2xs transition cursor-pointer"
                            >
                              เปิดดู / เบิกจ่าย
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50/90 border-t border-slate-200 text-xs font-black text-slate-800 tabular-nums">
                    <td className="py-3 px-4">รวมทั้งหมด ({displayedHelperSummaries.length} คน)</td>
                    <td className="py-3 px-3 text-right text-slate-400">-</td>
                    <td className="py-3 px-3 text-right">
                      ฿{formatCurrency(displayedHelperSummaries.reduce((s, r) => s + r.statement.dailyTotal, 0))}
                    </td>
                    <td className="py-3 px-3 text-right">
                      ฿{formatCurrency(displayedHelperSummaries.reduce((s, r) => s + r.statement.projectTotal, 0))}
                    </td>
                    <td className="py-3 px-3 text-right text-rose-600">
                      -฿{formatCurrency(
                        displayedHelperSummaries.reduce(
                          (s, r) =>
                            s +
                            r.statement.paidDirectlyTotal +
                            r.statement.advanceTotal +
                            r.statement.settlementTotal,
                          0
                        )
                      )}
                    </td>
                    <td className="py-3 px-3 text-right text-amber-800">
                      ฿{formatCurrency(boardTotals.totalPayable)}
                    </td>
                    <td className="py-3 px-4" />
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile Compact List */}
            <div className="md:hidden divide-y divide-slate-100">
              {displayedHelperSummaries.map(({ staff, statement }) => {
                const bal = statement.closingBalance;
                return (
                  <div
                    key={staff.id}
                    onClick={() => openStaffStatementModal(staff.id)}
                    className="p-3.5 hover:bg-slate-50 transition cursor-pointer space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-black text-sm text-slate-900 truncate">
                          {getStaffDisplayName(staff)}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {staff.role_label || staff.role || 'ทีมงาน'}
                        </div>
                      </div>
                      {bal > 0 ? (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-50 text-amber-800 border border-amber-200 tabular-nums shrink-0">
                          ค้าง ฿{formatCurrency(bal)}
                        </span>
                      ) : bal < 0 ? (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-violet-50 text-violet-700 border border-violet-200 tabular-nums shrink-0">
                          เบิกเกิน -฿{formatCurrency(Math.abs(bal))}
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                          เคลียร์ครบ ✓
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                      <span>
                        รายวัน {statement.dailyCount} วัน (฿{formatCurrency(statement.dailyTotal)}) · โปรเจกต์{' '}
                        {statement.projectCount} งาน (฿{formatCurrency(statement.projectTotal)})
                        {(statement.workAssignmentCount || 0) > 0
                          ? ` · ชิ้นงาน ${statement.workAssignmentCount} งาน (฿${formatCurrency(statement.workAssignmentTotal)})`
                          : ''}
                      </span>
                      <span className="text-indigo-600 font-bold shrink-0 ml-2">เปิดดู ›</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* =====================================================================
          3. SELECTED HELPER STATEMENT MODAL (Clean Focus View + Batch ERP Actions)
         ===================================================================== */}
      {isDetailModalOpen && selectedStaff && selectedStatement && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-md"
            onClick={() => setIsDetailModalOpen(false)}
          />
          <div
            className="bg-white w-full max-w-5xl rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 relative z-10 overflow-hidden flex flex-col max-h-[92dvh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Modal Header */}
            <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base sm:text-xl font-black text-slate-900 truncate">
                    สเตตเมนต์ค่าจ้าง: {getStaffDisplayName(selectedStaff)}
                  </h3>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                    งวด: {periodLabel}
                  </span>
                  {selectedStaffDefaultWage > 0 && (
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 tabular-nums">
                      เรทประจำตัว: ฿{formatCurrency(selectedStaffDefaultWage)}/วัน
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  {selectedStaff.role_label || selectedStaff.role || 'ทีมงาน'}
                  {selectedStaff.phone ? ` · โทร. ${selectedStaff.phone}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDetailModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer shrink-0"
                aria-label="ปิดหน้าต่างสเตตเมนต์"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Modal Content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 custom-scrollbar space-y-5">
              {/* Action Buttons Bar */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openDailyModal(selectedStaff.id)}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-2xs transition active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>📅 + ลงค่าจ้างทั้งวัน</span>
                </button>

                <button
                  type="button"
                  onClick={openAdvanceModal}
                  className="px-3.5 py-2 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200 text-xs sm:text-sm font-bold transition active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>💸 เบิกล่วงหน้า / จ่ายเป็นงวด</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyLineSummary}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs sm:text-sm font-bold transition active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-4 h-4 text-slate-600 shrink-0" />
                  <span>คัดลอกสรุปส่ง LINE</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintPeriodStatement}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs sm:text-sm font-bold transition active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-slate-600 shrink-0" />
                  <span>พิมพ์ใบสรุปงวด A4</span>
                </button>

                <button
                  type="button"
                  disabled={selectedStatement.closingBalance <= 0}
                  onClick={() => openSettleModal({ mode: 'full' })}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 ${
                    selectedStatement.closingBalance > 0
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs active:scale-98 cursor-pointer'
                      : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                  }`}
                >
                  <span>✅ โอนเคลียร์ยอดสุทธิ</span>
                </button>
              </div>

          {/* 4 Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {/* KPI 1: จ้างเหมาทั้งวัน */}
            <div className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600">จ้างเหมาทั้งวัน</span>
                <Calendar className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="my-2 text-2xl font-black text-slate-900 tabular-nums">
                ฿{formatCurrency(selectedStatement.dailyTotal)}
              </div>
              <div className="text-xs font-semibold text-slate-600 pt-2 border-t border-slate-200/70 tabular-nums">
                {selectedStatement.dailyCount} วัน · ฿{formatCurrency(selectedStatement.dailyTotal)}
              </div>
            </div>

            {/* KPI 2: จ้างรายโปรเจกต์ */}
            <div className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600">จ้างรายโปรเจกต์</span>
                <Briefcase className="w-4 h-4 text-teal-600" />
              </div>
              <div className="my-2 text-2xl font-black text-slate-900 tabular-nums">
                ฿{formatCurrency(selectedStatement.projectTotal)}
              </div>
              <div className="text-xs font-semibold text-slate-600 pt-2 border-t border-slate-200/70 tabular-nums">
                {selectedStatement.projectCount} งาน · ฿{formatCurrency(selectedStatement.projectTotal)}
                {(selectedStatement.workAssignmentCount || 0) > 0 && (
                  <span className="block text-fuchsia-700 font-bold mt-0.5">
                    ชิ้นงาน {selectedStatement.workAssignmentCount} งาน · ฿{formatCurrency(selectedStatement.workAssignmentTotal)}
                  </span>
                )}
              </div>
            </div>

            {/* KPI 3: จ่ายแยก / เบิกล่วงหน้า + Carry-over */}
            <div className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600">จ่ายแยก / เบิกล่วงหน้า</span>
                <Wallet className="w-4 h-4 text-violet-600" />
              </div>
              <div className="my-2 text-2xl font-black text-rose-600 tabular-nums">
                -฿{formatCurrency(totalDeductedInPeriod)}
              </div>
              <div className="pt-2 border-t border-slate-200/70 space-y-1">
                <div className="text-xs text-slate-600 font-medium tabular-nums">
                  จ่ายแยก ฿{formatCurrency(selectedStatement.paidDirectlyTotal)} · เบิก ฿{formatCurrency(selectedStatement.advanceTotal)}
                  {selectedStatement.settlementTotal > 0
                    ? ` · เคลียร์แล้ว ฿${formatCurrency(selectedStatement.settlementTotal)}`
                    : ''}
                </div>
                {selectedStatement.priorCarryOver > 0 && (
                  <div className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg inline-block tabular-nums">
                    ยอดยกมาจากก่อนหน้า: +฿{formatCurrency(selectedStatement.priorCarryOver)}
                  </div>
                )}
                {selectedStatement.priorCarryOver < 0 && (
                  <div className="text-xs font-bold text-violet-700 bg-violet-50 border border-violet-200 px-2 py-0.5 rounded-lg inline-block tabular-nums">
                    เบิกเกินยกมาหัก: -฿{formatCurrency(Math.abs(selectedStatement.priorCarryOver))}
                  </div>
                )}
              </div>
            </div>

            {/* KPI 4: คงเหลือต้องโอนสุทธิ */}
            <div
              className={`rounded-2xl border p-4 flex flex-col justify-between ${
                selectedStatement.closingBalance > 0
                  ? 'border-amber-300 bg-amber-50/60'
                  : selectedStatement.closingBalance < 0
                    ? 'border-violet-200 bg-violet-50/60'
                    : 'border-emerald-200 bg-emerald-50/60'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-xs font-bold ${
                    selectedStatement.closingBalance > 0
                      ? 'text-amber-900'
                      : selectedStatement.closingBalance < 0
                        ? 'text-violet-900'
                        : 'text-emerald-900'
                  }`}
                >
                  คงเหลือต้องโอนสุทธิ
                </span>
                <CheckCircle2
                  className={`w-4 h-4 ${
                    selectedStatement.closingBalance > 0
                      ? 'text-amber-600'
                      : selectedStatement.closingBalance < 0
                        ? 'text-violet-600'
                        : 'text-emerald-600'
                  }`}
                />
              </div>
              <div
                className={`my-2 text-2xl font-black tabular-nums ${
                  selectedStatement.closingBalance > 0
                    ? 'text-amber-900'
                    : selectedStatement.closingBalance < 0
                      ? 'text-violet-700'
                      : 'text-emerald-700'
                }`}
              >
                {selectedStatement.closingBalance >= 0
                  ? `฿${formatCurrency(selectedStatement.closingBalance)}`
                  : `-฿${formatCurrency(Math.abs(selectedStatement.closingBalance))}`}
              </div>
              <div className="pt-2 border-t border-black/5 text-xs font-bold">
                {selectedStatement.closingBalance > 0 ? (
                  <span className="text-amber-800">
                    รอโอนเคลียร์ ({selectedStatement.settleableWorkItems.length} รายการเปิดอยู่)
                  </span>
                ) : selectedStatement.closingBalance < 0 ? (
                  <span className="text-violet-700 tabular-nums">
                    เบิกเกินยกไปหักต่อ -฿{formatCurrency(Math.abs(selectedStatement.closingBalance))}
                  </span>
                ) : (
                  <span className="text-emerald-700">เคลียร์ครบถ้วน ไม่มียอดค้าง ✓</span>
                )}
              </div>
            </div>
          </div>

          {/* Chronological Breakdown Filter Tabs + Quick Select Unpaid Toggle */}
          <div className="space-y-3 pt-1">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h4 className="text-sm font-black text-slate-800">
                  รายการเคลื่อนไหวตามลำดับเวลา ({filteredTimeline.length} รายการ)
                </h4>
                {selectableInView.length > 0 && (
                  <button
                    type="button"
                    onClick={handleToggleSelectAllUnpaid}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      allSelectableInViewSelected
                        ? 'bg-indigo-50 text-indigo-700 border-indigo-300'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {allSelectableInViewSelected ? (
                      <CheckSquare className="w-3.5 h-3.5 text-indigo-600" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    <span>เลือกทั้งหมดที่รอจ่าย ({selectableInView.length})</span>
                  </button>
                )}
              </div>

              <div className="inline-flex flex-wrap items-center bg-slate-100 p-1 rounded-xl border border-slate-200/80 gap-1">
                {[
                  { id: 'all', label: `ทั้งหมด (${selectedStatement.timeline.length})` },
                  { id: 'daily', label: `เหมาทั้งวัน (${selectedStatement.dailyCount})` },
                  { id: 'project', label: `รายโปรเจกต์ (${selectedStatement.projectCount})` },
                  { id: 'work', label: `รายชิ้นงาน (${selectedStatement.workAssignmentCount || 0})` },
                  {
                    id: 'deduction',
                    label: `เบิกล่วงหน้า/โอนเคลียร์ (${selectedStatement.advanceCount + selectedStatement.settlementCount})`
                  }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setBreakdownTab(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      breakdownTab === tab.id
                        ? 'bg-white text-indigo-700 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Multi-Select Batch Disbursement Action Bar */}
            {selectedWorkItems.length > 0 && (
              <div className="rounded-2xl bg-indigo-50 border border-indigo-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-indigo-950">
                  <Receipt className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span className="tabular-nums">
                    เลือกไว้ <strong>{selectedWorkItems.length}</strong> รายการ · รวม{' '}
                    <strong className="text-indigo-700">฿{formatCurrency(selectedWorkTotal)}</strong>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      openSettleModal({
                        mode: 'batch',
                        items: selectedWorkItems,
                        amount: selectedWorkTotal
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs transition active:scale-98 cursor-pointer tabular-nums"
                  >
                    <span>🧾 ออกใบเบิกจ่ายที่เลือก (฿{formatCurrency(selectedWorkTotal)})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedItemKeys([])}
                    className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 text-xs font-bold transition cursor-pointer"
                  >
                    ล้างที่เลือก
                  </button>
                </div>
              </div>
            )}

            {/* Prior Carry-Over Row Banner (when applicable) */}
            {breakdownTab === 'all' && selectedStatement.priorCarryOver !== 0 && (
              <div
                className={`px-4 py-2.5 rounded-xl border flex items-center justify-between text-xs font-bold ${
                  selectedStatement.priorCarryOver > 0
                    ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                    : 'bg-violet-50/70 border-violet-200 text-violet-900'
                }`}
              >
                <span>
                  {selectedStatement.priorCarryOver > 0
                    ? '📌 ยอดค้างจ่ายยกมาจากก่อนงวดนี้'
                    : '📌 ยอดเบิกล่วงหน้าเกินยกมาหักในงวดนี้'}
                </span>
                <span className="tabular-nums font-black text-sm">
                  {selectedStatement.priorCarryOver > 0 ? '+' : '-'}฿
                  {formatCurrency(Math.abs(selectedStatement.priorCarryOver))}
                </span>
              </div>
            )}

            {/* Breakdown Rows */}
            {filteredTimeline.length === 0 ? (
              <div className="py-10 text-center bg-slate-50/60 rounded-2xl border border-dashed border-slate-200 text-xs sm:text-sm text-slate-500 font-medium">
                ไม่มีรายการในหมวดที่เลือกสำหรับงวดนี้
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200/90 rounded-2xl overflow-hidden bg-white">
                {filteredTimeline.map((ev) => {
                  const isEarning =
                    ev.kind === 'DAILY_WAGE' ||
                    ev.kind === 'PROJECT_WAGE' ||
                    ev.kind === 'WORK_ASSIGNMENT';
                  const isVoucherRow = ev.kind === 'SETTLEMENT' || ev.kind === 'ADVANCE';
                  const canSelect = isSelectableUnpaid(ev);
                  const isChecked = canSelect && selectedItemKeys.includes(getItemSelectionKey(ev));
                  const matchedProject =
                    (ev.kind === 'PROJECT_WAGE' || ev.kind === 'WORK_ASSIGNMENT') && ev.projectId
                      ? activities.find((a) => String(a.id) === String(ev.projectId))
                      : null;

                  let typeBadgeClass = 'bg-indigo-50 text-indigo-700 border-indigo-200';
                  let typeBadgeLabel = 'เหมาทั้งวัน';
                  if (ev.kind === 'PROJECT_WAGE') {
                    typeBadgeClass = 'bg-teal-50 text-teal-700 border-teal-200';
                    typeBadgeLabel = 'รายโปรเจกต์';
                  } else if (ev.kind === 'WORK_ASSIGNMENT') {
                    typeBadgeClass = 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200';
                    typeBadgeLabel = 'ชิ้นงาน';
                  } else if (ev.kind === 'ADVANCE') {
                    typeBadgeClass = 'bg-violet-50 text-violet-700 border-violet-200';
                    typeBadgeLabel = 'เบิกล่วงหน้า';
                  } else if (ev.kind === 'SETTLEMENT') {
                    typeBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                    typeBadgeLabel = 'โอนเคลียร์ยอด';
                  }

                  return (
                    <div
                      key={`${ev.kind}-${ev.id}`}
                      className={`p-3.5 sm:px-4 sm:py-3.5 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isChecked ? 'bg-indigo-50/50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      {/* Left: Optional Checkbox + Date + Badges + Detail */}
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {canSelect && (
                          <button
                            type="button"
                            onClick={() => handleToggleSelectItem(ev)}
                            className="-ml-2 -mt-1 p-2 min-w-10 min-h-10 flex items-center justify-center rounded-xl text-slate-400 hover:text-indigo-600 hover:bg-indigo-50/70 transition shrink-0 cursor-pointer"
                            aria-label="เลือกรายการนี้เพื่อออกใบเบิกจ่าย"
                            title="ติ๊กเลือกเพื่อรวมออกใบเบิกจ่าย"
                          >
                            {isChecked ? (
                              <CheckSquare className="w-5 h-5 text-indigo-600" />
                            ) : (
                              <Square className="w-5 h-5" />
                            )}
                          </button>
                        )}

                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-700 tabular-nums">
                              {formatPayrollDate(ev.date)}
                            </span>

                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border ${typeBadgeClass}`}
                            >
                              {typeBadgeLabel}
                            </span>

                            {isVoucherRow && ev.voucherNo && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-slate-100 text-slate-800 border border-slate-300">
                                {ev.voucherNo}
                              </span>
                            )}

                            {ev.kind === 'WORK_ASSIGNMENT' && ev.taskCode && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-violet-50 text-violet-700 border border-violet-200">
                                [{ev.taskCode}]
                              </span>
                            )}

                            {(ev.kind === 'PROJECT_WAGE' || ev.kind === 'WORK_ASSIGNMENT') && ev.projectId && (
                              matchedProject && onOpenProjectModal ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenProjectModal(matchedProject)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 transition cursor-pointer"
                                  title="คลิกเปิดดูรายละเอียดโปรเจกต์"
                                >
                                  <span>[{ev.projectId}]</span>
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                  [{ev.projectId}]
                                </span>
                              )
                            )}

                            {ev.hasSameDayMix && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                ⚡ วันเดียว 2 รูปแบบ
                              </span>
                            )}
                          </div>

                          <div className="text-sm font-semibold text-slate-800 leading-snug">
                            {ev.kind === 'PROJECT_WAGE' ? (
                              <span>
                                {ev.projectName ? `${ev.projectName}` : 'งานโปรเจกต์'}
                                {ev.note ? ` — ${ev.note}` : ''}
                                {ev.customerName ? (
                                  <span className="text-xs text-slate-500 font-medium ml-1.5">
                                    (ลูกค้า: {ev.customerName})
                                  </span>
                                ) : null}
                              </span>
                            ) : ev.kind === 'WORK_ASSIGNMENT' ? (
                              <span>
                                {ev.title || ev.note || 'ค่าจ้างรายชิ้นงาน'}
                                {ev.projectName ? (
                                  <span className="text-xs text-slate-500 font-medium ml-1.5">
                                    ({ev.projectName})
                                  </span>
                                ) : null}
                                {ev.quantity > 0 ? (
                                  <span className="text-xs text-fuchsia-700 font-semibold ml-1.5 tabular-nums">
                                    · {ev.quantity} {ev.unitLabel || 'ชิ้น'}
                                  </span>
                                ) : null}
                              </span>
                            ) : (
                              <span>
                                {ev.note ||
                                  (ev.kind === 'DAILY_WAGE'
                                    ? 'ค่าจ้างเหมาเต็มวัน'
                                    : ev.kind === 'ADVANCE'
                                      ? 'เบิกล่วงหน้าระหว่างงวด'
                                      : 'โอนเคลียร์ยอดค่าจ้างสุทธิ')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Amount + Status / Voucher Actions + Delete */}
                      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                        <span
                          className={`font-black text-sm sm:text-base tabular-nums ${
                            isEarning ? 'text-slate-900' : 'text-rose-600'
                          }`}
                        >
                          {isEarning ? '+' : '-'}฿{formatCurrency(ev.amount)}
                        </span>

                        {/* Paid / Unpaid 1-Click Toggle or Settled Badge */}
                        {isEarning && (
                          ev.settlementId ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              ✅ เคลียร์ยอดแล้ว
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={togglingRowId === ev.id}
                              onClick={() => handleToggleRowPaid(ev)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer disabled:opacity-50 ${
                                ev.payoutStatus === 'paid'
                                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                                  : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                              }`}
                              title="คลิกเพื่อสลับสถานะ รอจ่าย ⇄ จ่ายแล้ว"
                            >
                              {togglingRowId === ev.id ? (
                                <span className="inline-block w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                              ) : null}
                              <span>
                                {ev.payoutStatus === 'paid' ? '✅ จ่ายแล้ว' : '⏳ รอจ่าย'}
                              </span>
                            </button>
                          )
                        )}

                        {/* Voucher Row Actions: View Slip + Print A4 */}
                        {isVoucherRow && (
                          <div className="inline-flex items-center gap-1.5">
                            {ev.slipUrl && (
                              <button
                                type="button"
                                onClick={() => setSlipPreviewUrl(ev.slipUrl)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 transition cursor-pointer"
                                title="ดูรูปสลิปโอนเงิน"
                              >
                                <span>🖼️ ดูสลิป</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handlePrintRowVoucher(ev)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition cursor-pointer"
                              title="พิมพ์ใบสำคัญจ่าย A4"
                            >
                              <span>🖨️ พิมพ์ A4</span>
                            </button>
                          </div>
                        )}

                        {/* Delete Button for employee_payroll entries */}
                        {ev.kind !== 'PROJECT_WAGE' && ev.kind !== 'WORK_ASSIGNMENT' && (
                          <button
                            type="button"
                            onClick={() => handleRequestDeleteEntry(ev)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="ลบรายการนี้"
                            aria-label="ลบรายการนี้"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
            </div>

            {/* Modal Footer */}
            <div className="px-4 py-3 sm:px-6 sm:py-3.5 border-t border-slate-100 bg-white flex items-center sm:justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsDetailModalOpen(false)}
                className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer"
              >
                <span className="sm:hidden">ปิด</span>
                <span className="hidden sm:inline">ปิดหน้าต่าง</span>
              </button>
              {selectedStatement.closingBalance > 0 && (
                <button
                  type="button"
                  onClick={() => openSettleModal({ mode: 'full' })}
                  className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white border border-transparent shadow-sm text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer tabular-nums"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span className="sm:hidden">โอนเคลียร์ ฿{formatCurrency(selectedStatement.closingBalance)}</span>
                  <span className="hidden sm:inline">โอนเคลียร์ยอดสุทธิ ฿{formatCurrency(selectedStatement.closingBalance)}</span>
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* =====================================================================
          MODAL 1: ADD FULL-DAY WAGES (RHF + ZOD + AUTO-FILL DEFAULT WAGE)
         ===================================================================== */}
      {isDailyModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4">
            <div
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
              onClick={!isSavingDaily ? () => setIsDailyModalOpen(false) : undefined}
            />
            <div
              className="bg-white w-full max-w-lg rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-100 relative z-10 overflow-hidden flex flex-col max-h-[90dvh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 sm:px-6 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-slate-900">
                    📅 ลงค่าจ้างเหมาทั้งวัน
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    เลือกได้ครั้งละ 1 วัน หรือหลายวันพร้อมกันในรอบเดียว
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDailyModalOpen(false)}
                  disabled={isSavingDaily}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitDailyWages} noValidate className="flex flex-col flex-1 min-h-0 overflow-hidden">
                <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 custom-scrollbar">
                {/* Helper Selector */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    พนักงาน / ทีมงาน *
                  </label>
                  <Controller
                    control={dailyFormHook.control}
                    name="staffId"
                    render={({ field }) => (
                      <StatusDropdown
                        value={field.value}
                        onChange={(val) => {
                          field.onChange(val);
                          const nextStaff = allStaffMembers.find(
                            (s) => String(s.id) === String(val)
                          );
                          const nextDefault = getStaffDefaultDailyWage(nextStaff);
                          dailyFormHook.setValue(
                            'amountPerDay',
                            nextDefault > 0 ? String(nextDefault) : '',
                            { shouldValidate: false }
                          );
                        }}
                        options={staffDropdownOptions}
                        showDot={false}
                        leftIcon={Users}
                        placeholder="เลือกพนักงาน..."
                        className="w-full"
                      />
                    )}
                  />
                  {dailyErrors.staffId?.message && (
                    <p className="text-xs font-bold text-rose-600 mt-1">{dailyErrors.staffId.message}</p>
                  )}
                </div>

                {/* Multi-date Picker Queue */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700">
                      วันที่มาทำงาน ({watchedDailyDates.length} วัน) *
                    </label>
                    <div className="flex items-center gap-2">
                      {!watchedDailyDates.includes(todayStr) && (
                        <button
                          type="button"
                          onClick={() => handleAddQueuedDate(todayStr)}
                          className="text-xs font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                        >
                          + วันนี้
                        </button>
                      )}
                      {watchedDailyDates.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            dailyFormHook.setValue('dates', [], { shouldValidate: true })
                          }
                          className="text-xs font-bold text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          ล้างวันที่ทั้งหมด
                        </button>
                      )}
                    </div>
                  </div>

                  <ModernDateTimePicker
                    value=""
                    onChange={(e) => handleAddQueuedDate(e?.target?.value)}
                    hasTime={false}
                    placeholder={
                      watchedDailyDates.length > 0
                        ? `+ คลิกเลือกวันที่เพิ่ม (เลือกไว้ ${watchedDailyDates.length} วัน)...`
                        : 'คลิกปฏิทินเพื่อเลือกวันที่ทำงาน...'
                    }
                  />

                  {watchedDailyDates.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {watchedDailyDates.map((d) => (
                        <span
                          key={d}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-bold"
                        >
                          <span>{formatShortChipDate(d)}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveQueuedDate(d)}
                            className="p-0.5 rounded-full hover:bg-indigo-200/70 text-indigo-600 transition cursor-pointer"
                            title="เอาวันนี้ออก"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  {dailyErrors.dates?.message && (
                    <p className="text-xs font-bold text-rose-600">{dailyErrors.dates.message}</p>
                  )}
                </div>

                {/* Live Same-Day Overlap Warning (Soft Warning — Non-Blocking) */}
                {dailyOverlapWarnings.length > 0 && (
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-black text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>⚡ แจ้งเตือนรายการซ้อนในวันเดียวกัน (สามารถบันทึกต่อได้)</span>
                    </div>
                    <ul className="space-y-1 text-xs text-amber-800 font-medium pl-5 list-disc">
                      {dailyOverlapWarnings.map((w) => (
                        <li key={`${w.date}-${w.type}`}>{w.message}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Daily Rate & Note */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      เรทค่าจ้างต่อวัน (บาท) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      placeholder="เช่น 500"
                      {...dailyFormHook.register('amountPerDay')}
                      className={`w-full px-3.5 py-2.5 bg-white border rounded-xl text-sm font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 tabular-nums ${
                        dailyErrors.amountPerDay ? 'border-rose-400' : 'border-slate-200 focus:border-indigo-500'
                      }`}
                    />
                    {dailyErrors.amountPerDay?.message && (
                      <p className="text-xs font-bold text-rose-600 mt-1">
                        {dailyErrors.amountPerDay.message}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      หมายเหตุงานที่ทำ
                    </label>
                    <input
                      type="text"
                      placeholder="เช่น ช่วยจัดดอกไม้หน้าร้าน"
                      {...dailyFormHook.register('note')}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                    {dailyErrors.note?.message && (
                      <p className="text-xs font-bold text-rose-600 mt-1">{dailyErrors.note.message}</p>
                    )}
                  </div>
                </div>

                {/* Paid Immediately Toggle */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    สถานะการจ่ายเงิน
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => dailyFormHook.setValue('paidImmediately', false)}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        !watchedDailyPaidImmediately
                          ? 'bg-amber-50 border-amber-300 text-amber-900 ring-1 ring-amber-300/40'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      ⏳ รอจ่ายสิ้นงวด
                    </button>
                    <button
                      type="button"
                      onClick={() => dailyFormHook.setValue('paidImmediately', true)}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        watchedDailyPaidImmediately
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800 ring-1 ring-emerald-300/40'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      ✅ จ่ายทันทีแล้ว
                    </button>
                  </div>
                </div>

                {/* Live Total Preview */}
                {watchedDailyDates.length > 0 && Number(watchedDailyRate) > 0 && (
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>
                      รวม {watchedDailyDates.length} วัน × ฿{formatCurrency(watchedDailyRate)}
                    </span>
                    <span className="text-base font-black text-indigo-700 tabular-nums">
                      ฿{formatCurrency(watchedDailyDates.length * Number(watchedDailyRate))}
                    </span>
                  </div>
                )}
                </div>

                <div className="px-4 py-3 sm:px-6 sm:py-3.5 border-t border-slate-100 bg-white flex items-center sm:justify-end gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsDailyModalOpen(false)}
                    disabled={isSavingDaily}
                    className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingDaily}
                    className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white border border-transparent shadow-sm text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSavingDaily ? (
                      <span className="w-4 h-4 shrink-0 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <Check className="w-4 h-4 shrink-0" />
                    )}
                    <span>บันทึกค่าจ้าง</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* =====================================================================
          MODAL 2: RECORD CASH ADVANCE / MID-MONTH INSTALLMENT (RHF + ZOD)
         ===================================================================== */}
      {isAdvanceModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4">
            <div
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
              onClick={!isSavingAdvance ? () => setIsAdvanceModalOpen(false) : undefined}
            />
            <div
              className="bg-white w-full max-w-md rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-100 relative z-10 overflow-hidden flex flex-col max-h-[90dvh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 sm:px-6 border-b border-slate-100 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-slate-900">
                    💸 เบิกล่วงหน้า / จ่ายเป็นงวด
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    หักออกจากยอดค้างโอนของพนักงานโดยไม่นับซ้ำเป็นรายจ่ายร้าน
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAdvanceModalOpen(false)}
                  disabled={isSavingAdvance}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitAdvance} noValidate className="flex flex-col flex-1 min-h-0 overflow-hidden">
                <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 custom-scrollbar">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    ผู้เบิก *
                  </label>
                  <Controller
                    control={advanceFormHook.control}
                    name="staffId"
                    render={({ field }) => (
                      <StatusDropdown
                        value={field.value}
                        onChange={field.onChange}
                        options={staffDropdownOptions}
                        showDot={false}
                        leftIcon={Users}
                        placeholder="เลือกพนักงาน..."
                        className="w-full"
                      />
                    )}
                  />
                  {advanceErrors.staffId?.message && (
                    <p className="text-xs font-bold text-rose-600 mt-1">
                      {advanceErrors.staffId.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    วันที่เบิก / โอนให้ *
                  </label>
                  <Controller
                    control={advanceFormHook.control}
                    name="dateStr"
                    render={({ field }) => (
                      <ModernDateTimePicker
                        value={field.value}
                        onChange={(e) => field.onChange(e?.target?.value || '')}
                        hasTime={false}
                        placeholder="เลือกวันที่เบิก..."
                      />
                    )}
                  />
                  {advanceErrors.dateStr?.message && (
                    <p className="text-xs font-bold text-rose-600 mt-1">
                      {advanceErrors.dateStr.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    จำนวนเงินที่เบิก (บาท) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    placeholder="เช่น 1000"
                    {...advanceFormHook.register('amount')}
                    className={`w-full px-3.5 py-2.5 bg-white border rounded-xl text-sm font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/20 tabular-nums ${
                      advanceErrors.amount ? 'border-rose-400' : 'border-slate-200 focus:border-violet-500'
                    }`}
                  />
                  {advanceErrors.amount?.message && (
                    <p className="text-xs font-bold text-rose-600 mt-1">
                      {advanceErrors.amount.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    หมายเหตุ
                  </label>
                  <input
                    type="text"
                    placeholder="เช่น เบิกกลางเดือน / โอนงวดแรก"
                    {...advanceFormHook.register('note')}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500"
                  />
                  {advanceErrors.note?.message && (
                    <p className="text-xs font-bold text-rose-600 mt-1">
                      {advanceErrors.note.message}
                    </p>
                  )}
                </div>
                </div>

                <div className="px-4 py-3 sm:px-6 sm:py-3.5 border-t border-slate-100 bg-white flex items-center sm:justify-end gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsAdvanceModalOpen(false)}
                    disabled={isSavingAdvance}
                    className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingAdvance}
                    className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white border border-transparent shadow-sm text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSavingAdvance ? (
                      <span className="w-4 h-4 shrink-0 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <Check className="w-4 h-4 shrink-0" />
                    )}
                    <span>บันทึกยอดเบิก</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* =====================================================================
          MODAL 3: ERP PAYMENT VOUCHER / SETTLEMENT MODAL (RHF + ZOD + SLIP + A4)
         ===================================================================== */}
      {isSettleModalOpen &&
        selectedStaff &&
        selectedStatement &&
        createPortal(
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4">
            <div
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
              onClick={
                !isSavingSettle && !settleContext.isUploadingSlip
                  ? () => setIsSettleModalOpen(false)
                  : undefined
              }
            />
            <div
              className="bg-white w-full max-w-lg rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-100 relative z-10 overflow-hidden flex flex-col max-h-[92dvh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 sm:px-6 border-b border-slate-100 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-slate-900">
                    {settleContext.completedVoucher
                      ? '✅ ออกใบสำคัญจ่ายเรียบร้อย'
                      : settleContext.mode === 'batch'
                        ? '🧾 ออกใบเบิกจ่ายตามรายการที่เลือก'
                        : '✅ ออกใบสำคัญจ่าย & โอนเคลียร์ยอดสุทธิ'}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {getStaffDisplayName(selectedStaff)} · งวด {periodLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSettleModalOpen(false)}
                  disabled={isSavingSettle || settleContext.isUploadingSlip}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {settleContext.completedVoucher ? (
                <div className="p-6 space-y-5 text-center">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full inline-block">
                      {settleContext.completedVoucher.voucherNo}
                    </div>
                    <h4 className="text-xl font-black text-slate-900 tabular-nums">
                      ฿{formatCurrency(settleContext.completedVoucher.amountPaid)}
                    </h4>
                    <p className="text-xs text-slate-500 font-medium">
                      บันทึกการโอนจ่ายให้ {getStaffDisplayName(settleContext.completedVoucher.staff)}{' '}
                      และปิดรายการค่าจ้าง {settleContext.completedVoucher.items.length} รายการแล้ว
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        const ok = printPayrollVoucher({
                          shopInfo,
                          ...settleContext.completedVoucher
                        });
                        if (!ok) showToast('ไม่สามารถเปิดหน้าต่างพิมพ์เอกสารได้', 'error');
                      }}
                      className="w-full sm:w-auto h-11 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white border border-transparent shadow-sm text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <Printer className="w-4 h-4 shrink-0" />
                      <span>พิมพ์ใบสำคัญจ่าย A4</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsSettleModalOpen(false)}
                      className="w-full sm:w-auto h-11 px-5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                    >
                      ปิดหน้าต่าง
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmitSettlement}
                  noValidate
                  className="flex flex-col flex-1 min-h-0 overflow-hidden"
                >
                  <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 custom-scrollbar">
                  {/* Amount Summary Card */}
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-emerald-800">
                        {settleContext.mode === 'batch'
                          ? 'ยอดรวมตามรายการที่เลือก'
                          : 'ยอดโอนสุทธิที่ต้องเคลียร์'}
                      </div>
                      <div className="text-xs text-emerald-700 font-medium mt-0.5">
                        ปิดรายการค่าจ้าง {settleContext.itemsToSettle.length} รายการ
                      </div>
                    </div>
                    <div className="text-2xl font-black text-emerald-700 tabular-nums">
                      ฿{formatCurrency(watchedSettleAmount)}
                    </div>
                  </div>

                  {/* Voucher No + Transfer Date */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        เลขที่ใบสำคัญจ่าย *
                      </label>
                      <Controller
                        control={settleFormHook.control}
                        name="voucherNo"
                        render={({ field }) => (
                          <input
                            type="text"
                            placeholder="เช่น PAY-2612-001"
                            value={field.value}
                            onChange={(e) => {
                              field.onChange(e.target.value);
                              setSettleContext((prev) => ({ ...prev, voucherNoEdited: true }));
                            }}
                            className={`w-full px-3.5 py-2.5 bg-white border rounded-xl text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 ${
                              settleErrors.voucherNo
                                ? 'border-rose-400'
                                : 'border-slate-200 focus:border-emerald-500'
                            }`}
                          />
                        )}
                      />
                      {settleErrors.voucherNo?.message && (
                        <p className="text-xs font-bold text-rose-600 mt-1">
                          {settleErrors.voucherNo.message}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        วันที่โอนเงิน *
                      </label>
                      <Controller
                        control={settleFormHook.control}
                        name="settlementDate"
                        render={({ field }) => (
                          <ModernDateTimePicker
                            value={field.value}
                            onChange={(e) => {
                              const nextDate = e?.target?.value || '';
                              field.onChange(nextDate);
                              if (nextDate && !settleContext.voucherNoEdited) {
                                const autoNo = generateNextVoucherNo(helperLedger, nextDate);
                                settleFormHook.setValue('voucherNo', autoNo, {
                                  shouldValidate: true
                                });
                              }
                            }}
                            hasTime={false}
                            placeholder="เลือกวันที่โอน..."
                          />
                        )}
                      />
                      {settleErrors.settlementDate?.message && (
                        <p className="text-xs font-bold text-rose-600 mt-1">
                          {settleErrors.settlementDate.message}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Amount (editable if needed, defaults to exact batch sum / closingBalance) */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      จำนวนเงินโอนสุทธิ (บาท) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      {...settleFormHook.register('amountToSettle')}
                      className={`w-full px-3.5 py-2.5 bg-white border rounded-xl text-sm font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 tabular-nums ${
                        settleErrors.amountToSettle
                          ? 'border-rose-400'
                          : 'border-slate-200 focus:border-emerald-500'
                      }`}
                    />
                    {settleErrors.amountToSettle?.message && (
                      <p className="text-xs font-bold text-rose-600 mt-1">
                        {settleErrors.amountToSettle.message}
                      </p>
                    )}
                  </div>

                  {/* Optional Note */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      หมายเหตุการโอน (ถ้ามี)
                    </label>
                    <input
                      type="text"
                      placeholder="เช่น โอนกสิกรไทย ปิดยอดสิ้นเดือน"
                      {...settleFormHook.register('note')}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    />
                    {settleErrors.note?.message && (
                      <p className="text-xs font-bold text-rose-600 mt-1">
                        {settleErrors.note.message}
                      </p>
                    )}
                  </div>

                  {/* Transfer Slip Upload */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">
                      แนบสลิปโอนเงิน (JPG / PNG / WebP)
                    </label>
                    <input
                      ref={slipFileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleSettleSlipFileChange}
                      className="hidden"
                    />

                    {settleContext.slipLocalPreview || watchedSettleSlipUrl ? (
                      <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                        <img
                          src={
                            settleContext.slipLocalPreview ||
                            processImageUrl(watchedSettleSlipUrl)
                          }
                          alt="ตัวอย่างสลิปโอนเงิน"
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-16 h-20 object-cover rounded-xl border border-slate-200 bg-white shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>แนบสลิปเรียบร้อยแล้ว</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => slipFileInputRef.current?.click()}
                              disabled={settleContext.isUploadingSlip}
                              className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold transition cursor-pointer"
                            >
                              เปลี่ยนรูป
                            </button>
                            <button
                              type="button"
                              onClick={handleRemoveSettleSlip}
                              disabled={settleContext.isUploadingSlip}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-bold transition cursor-pointer"
                            >
                              ลบสลิป
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={settleContext.isUploadingSlip}
                        onClick={() => slipFileInputRef.current?.click()}
                        className="w-full py-3.5 px-4 rounded-2xl border-2 border-dashed border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 transition flex items-center justify-center gap-2 text-xs font-bold text-slate-600 cursor-pointer disabled:opacity-60"
                      >
                        {settleContext.isUploadingSlip ? (
                          <>
                            <span className="w-4 h-4 border-2 border-emerald-600/30 border-t-emerald-600 rounded-full animate-spin" />
                            <span>กำลังย่อรูปและอัปโหลดสลิป...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="w-4 h-4 text-slate-400" />
                            <span>คลิกเพื่อเลือกรูปสลิปโอนเงิน (ไม่บังคับ)</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  </div>

                  <div className="px-4 py-3 sm:px-6 sm:py-3.5 border-t border-slate-100 bg-white flex items-center sm:justify-end gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsSettleModalOpen(false)}
                      disabled={isSavingSettle || settleContext.isUploadingSlip}
                      className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingSettle || settleContext.isUploadingSlip}
                      className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white border border-transparent shadow-sm text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed tabular-nums"
                    >
                      {isSavingSettle ? (
                        <span className="w-4 h-4 shrink-0 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <Check className="w-4 h-4 shrink-0" />
                      )}
                      <span>ยืนยันจ่าย ฿{formatCurrency(watchedSettleAmount)}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* =====================================================================
          SLIP LIGHTBOX MODAL (CUSTOM BACKDROP BLUR)
         ===================================================================== */}
      {slipPreviewUrl &&
        createPortal(
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-slate-900/75 backdrop-blur-sm"
              onClick={() => setSlipPreviewUrl(null)}
            />
            <div
              className="relative z-10 max-w-2xl w-full bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90dvh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-black text-slate-900">
                  <ImageIcon className="w-4 h-4 text-sky-600" />
                  <span>หลักฐานการโอนเงิน (สลิป)</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSlipPreviewUrl(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                  aria-label="ปิดหน้าต่างสลิป"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-4 bg-slate-50 flex items-center justify-center overflow-auto">
                <img
                  src={processImageUrl(slipPreviewUrl)}
                  alt="หลักฐานการโอนเงิน"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="max-h-[72dvh] w-auto object-contain rounded-2xl border border-slate-200 bg-white shadow-sm"
                />
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Confirm Dialog */}
      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        type={confirmDialog.type}
        isLoading={isConfirmLoading}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => {
          if (!isConfirmLoading) {
            setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
          }
        }}
      />

      {/* Toast Notification */}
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

export default React.memo(HelperPayrollView);
