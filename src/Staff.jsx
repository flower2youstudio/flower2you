import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import HeaderFilterPortal from './components/common/HeaderFilterPortal';
import {
  Users,
  UserCheck,
  UserPlus,
  ShieldCheck,
  Truck,
  Sparkles,
  Wallet,
  Search,
  Phone,
  Mail,
  KeyRound,
  Edit,
  Trash2,
  X,
  Check,
  Eye,
  Calendar,
  AlertCircle,
  Copy,
  Briefcase,
  Lock,
  Camera,
  CheckCircle2,
  XCircle,
  ExternalLink,
  RotateCcw,
  Filter,
  ChevronDown,
  ShieldAlert,
  UserX,
  User,
  Loader2,
  Clock
} from 'lucide-react';
import { db } from './services/db';
import {
  loadStaffLocalFirst,
  saveStaffSync,
  deleteStaffSync,
  suspendStaffUserSync,
  unbanStaffUserSync,
  createStaffResetTokenSync
} from './services/syncService';
import Toast from './components/common/Toast';
import ConfirmDialog from './components/common/ConfirmDialog';
import ModernDateTimePicker from './components/common/ModernDateTimePicker';
import StatusDropdown from './components/common/StatusDropdown';
import SuspendStaffModal from './components/modals/SuspendStaffModal';
import PasswordResetLinkModal from './components/modals/PasswordResetLinkModal';
import StaffAttendanceTab from './components/staff/StaffAttendanceTab';
import { formatDate, processImageUrl } from './utils/formatters';
import { resolveRolePermissions } from './utils/rolePermissions';
import {
  getMonthBoundsDateStr,
  mergeProjectWageItems,
  mergeWorkAssignmentWageItems,
  detectSameDayWageOverlap,
  computeHelperStatement,
  buildHelperLineSummaryText,
  loadHelperPayrollBundleLocalFirst,
  addHelperDailyWages,
  addHelperAdvance,
  toggleDailyWagePaidStatus,
  toggleProjectWagePaidStatus,
  toggleWorkAssignmentPaidStatus,
  settleHelperBalance
} from './services/helperPayrollService';
import { useStickyFilter } from './hooks/useStickyFilter';
import { useModalCloseGuard } from './hooks/useModalCloseGuard';
import { useMediaQuery } from './hooks/useMediaQuery';
import { sanitizeUserError } from './utils/sanitizeUserError';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { staffFormSchema } from './schemas/staffSchema';
import { uploadTutorialImageToDrive } from './utils/tutorialMedia.js';

const THAI_MONTHS_FULL = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

function getLocalTodayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getRelativeYearMonthStr(monthOffset = 0) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatYearMonthTH(ym) {
  const [yStr, mStr] = String(ym || '').split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m || m < 1 || m > 12) return ym || '';
  return `${THAI_MONTHS_FULL[m - 1]} ${y + 543}`;
}

function extractPickerDateStr(e) {
  const raw = typeof e === 'string' ? e : e?.target?.value ?? '';
  return String(raw).slice(0, 10);
}

function formatDateOnlyTH(dateStr) {
  if (!dateStr) return 'ไม่ระบุวันที่';
  const clean = String(dateStr).slice(0, 10);
  const formatted = formatDate(`${clean}T00:00:00`);
  return formatted ? formatted.split(' ')[0] : clean;
}

const GOOGLE_DRIVE_UPLOAD_URL = import.meta.env.VITE_GOOGLE_APPS_SCRIPT_URL || '';

const ROLE_DEFINITIONS = [
  {
    name: 'admin',
    code: '11',
    label: 'ผู้ดูแลระบบ',
    color: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    badge: 'bg-indigo-600 text-white',
    desc: 'สิทธิ์สูงสุด เข้าถึงข้อมูลการเงิน จัดการร้าน และแก้ไขระบบทั้งหมด'
  },
  {
    name: 'technician',
    code: '21',
    label: 'ช่างจัดดอกไม้',
    color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    badge: 'bg-emerald-600 text-white',
    desc: 'จัดทำดอกไม้ ดูคิวงาน สเปกจัดฉาก และจัดการสต็อกดอกไม้'
  },
  {
    name: 'driver',
    code: '31',
    label: 'พนักงานจัดส่ง',
    color: 'bg-amber-50 text-amber-700 border-amber-200',
    badge: 'bg-amber-600 text-white',
    desc: 'ขนส่ง ติดตั้งหน้างาน นำทางจุดโหลดของ (Loading Dock) และส่งมอบงาน'
  },
  {
    name: 'accountant',
    code: '41',
    label: 'ฝ่ายบัญชีและการเงิน',
    color: 'bg-sky-50 text-sky-700 border-sky-200',
    badge: 'bg-sky-600 text-white',
    desc: 'ตรวจสอบสลิป ค่าใช้จ่าย สรุปงบกำไรขาดทุน และออกเอกสารใบเสนอราคา'
  }
];

function StaffAvatar({
  src,
  name,
  nickname,
  username,
  className = 'w-10 h-10 text-sm rounded-full ring-2 ring-slate-100',
  fallbackClassName = 'bg-slate-900 text-white font-bold'
}) {
  const resolvedSrc = processImageUrl(src || '');
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [resolvedSrc]);

  const initial = (nickname || name || username || 'U').charAt(0).toUpperCase();

  return (
    <div className={`flex items-center justify-center shrink-0 overflow-hidden shadow-sm ${className} ${fallbackClassName}`}>
      {resolvedSrc && !hasError ? (
        <img
          src={resolvedSrc}
          alt={name || username || 'Staff'}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
          onError={() => setHasError(true)}
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
}

function Staff({
  activities = [],
  currentUser = null,
  isCreateOpen = false,
  onCloseCreate,
  onRefresh,
  profilesDriveFolderId = '',
  helperLedger: helperLedgerProp = null,
  remoteProjectWages: remoteProjectWagesProp = null,
  remoteWorkWages: remoteWorkWagesProp = null,
  onRefreshHelperPayroll
}) {
  const { isFilterStuck, filterSentinelRef } = useStickyFilter();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [activeStaffTab, setActiveStaffTab] = useState('directory');
  const [staffList, setStaffList] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [copiedCode, setCopiedCode] = useState(null);
  const [suspendModal, setSuspendModal] = useState({
    isOpen: false,
    staff: null,
    isProcessing: false
  });

  // Dynamic Custom Roles from Settings / LocalStorage / Supabase
  const [customRoles, setCustomRoles] = useState(() => {
    try {
      const saved = localStorage.getItem('f2u_role_permissions');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return null;
  });

  useEffect(() => {
    const handlePermissionsUpdated = (e) => {
      if (e.detail) setCustomRoles(e.detail);
    };
    window.addEventListener('f2u_permissions_updated', handlePermissionsUpdated);
    return () => window.removeEventListener('f2u_permissions_updated', handlePermissionsUpdated);
  }, []);

  const activeRoleDefinitions = useMemo(() => {
    if (!customRoles) return ROLE_DEFINITIONS;
    const merged = [...ROLE_DEFINITIONS];
    Object.entries(customRoles).forEach(([roleKey, roleData]) => {
      const existingIndex = merged.findIndex(r => r.name === roleKey);
      if (existingIndex >= 0) {
        merged[existingIndex] = {
          ...merged[existingIndex],
          label: roleData.label || merged[existingIndex].label,
          code: roleData.code || merged[existingIndex].code,
          desc: roleData.description || merged[existingIndex].desc
        };
      } else {
        merged.push({
          name: roleKey,
          code: roleData.code || '51',
          label: roleData.label || roleKey,
          color: 'bg-purple-50 text-purple-700 border-purple-200',
          badge: 'bg-purple-600 text-white',
          desc: roleData.description || 'บทบาทที่กำหนดขึ้นเอง'
        });
      }
    });
    return merged;
  }, [customRoles]);

  const viewerPerms = useMemo(
    () => resolveRolePermissions(currentUser, customRoles),
    [currentUser, customRoles]
  );

  // Edit / Create Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isViewOnly, setIsViewOnly] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState(null);
  const [editingStaffExtra, setEditingStaffExtra] = useState({
    banned_until: null,
    is_banned_permanent: false,
    ban_reason: ''
  });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    watch,
    control,
    formState: { errors, isDirty }
  } = useForm({
    resolver: zodResolver(staffFormSchema),
    defaultValues: {
      username: '',
      password: '',
      confirmPassword: '',
      staff_code: '',
      name: '',
      nickname: '',
      role: 'technician',
      phone: '',
      email: '',
      citizen_id: '',
      birth_date: '',
      address: '',
      emergency_contact: '',
      avatar_url: '',
      default_daily_wage: 0,
      is_active: true
    }
  });

  const watchedRole = watch('role') || 'technician';
  const watchedStaffCode = watch('staff_code') || '';
  const watchedUsername = watch('username') || '';
  const watchedName = watch('name') || '';
  const watchedNickname = watch('nickname') || '';
  const watchedAvatarUrl = watch('avatar_url') || '';

  const avatarFileInputRef = useRef(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [resetLinkData, setResetLinkData] = useState(null);
  const [isGeneratingResetLink, setIsGeneratingResetLink] = useState(false);

  useEffect(() => {
    setAvatarError(false);
  }, [watchedAvatarUrl]);
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
  const [deleteConfirm, setDeleteConfirm] = useState({ isOpen: false, staff: null });

  const showToast = (message, type = 'success') => {
    setToast({ show: true, message, type });
  };

  // Upload Avatar File directly via OS picker + Google Drive 'profiles' folder
  const handleUploadAvatarFile = async (file) => {
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('กรุณาเลือกไฟล์รูปภาพเท่านั้น (JPG, PNG, WebP)', 'error');
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      showToast('ขนาดไฟล์รูปภาพต้องไม่เกิน 50MB', 'error');
      return;
    }

    const previousAvatarUrl = getValues('avatar_url') || '';
    const targetFolderId = (profilesDriveFolderId || '').trim();
    if (!targetFolderId) {
      setValue('avatar_url', previousAvatarUrl, { shouldDirty: false });
      showToast('ยังไม่ได้ตั้งค่าโฟลเดอร์ Google Drive สำหรับรูปโปรไฟล์ในหน้าตั้งค่าระบบ', 'error');
      if (avatarFileInputRef.current) avatarFileInputRef.current.value = '';
      return;
    }

    let previewUrl = '';
    setIsUploadingAvatar(true);
    try {
      previewUrl = URL.createObjectURL(file);

      // Immediately preview via form state
      setValue('avatar_url', previewUrl, { shouldDirty: true });

      const shortId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID().replace(/-/g, '').slice(0, 8)
          : Date.now().toString(36);

      const uploaded = await uploadTutorialImageToDrive(
        file,
        targetFolderId,
        GOOGLE_DRIVE_UPLOAD_URL,
        'staff',
        {
          entityId: editingStaffId || watchedStaffCode || 'staff',
          part: 'avatar',
          itemId: shortId
        }
      );

      setValue('avatar_url', uploaded.url, { shouldDirty: true });
      showToast('อัปโหลดรูปโปรไฟล์ไปยัง Google Drive สำเร็จ', 'success');
    } catch (err) {
      setValue('avatar_url', previousAvatarUrl, { shouldDirty: false });
      console.error('Error uploading staff avatar:', err);
      showToast('เกิดข้อผิดพลาดในการอัปโหลดรูปภาพ: ' + sanitizeUserError(err, 'กรุณาลองใหม่อีกครั้ง'), 'error');
    } finally {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setIsUploadingAvatar(false);
      if (avatarFileInputRef.current) avatarFileInputRef.current.value = '';
    }
  };

  // Generate 15-minute One-Time Password Reset Link + QR Modal
  const handleGenerateResetLink = async (staffTarget = null) => {
    if (isGeneratingResetLink) return;
    const targetId = staffTarget?.id || staffTarget?.staff_code || editingStaffId;
    if (!targetId) return;

    setIsGeneratingResetLink(true);
    try {
      const tokenResult = await createStaffResetTokenSync(targetId, {
        ttlMinutes: 15,
        username: staffTarget?.username || watchedUsername || '',
        fullName: staffTarget?.name || staffTarget?.full_name || watchedName || '',
        nickname: staffTarget?.nickname || watchedNickname || ''
      });
      setResetLinkData(tokenResult);
    } catch (err) {
      showToast('สร้างลิงก์ตั้งรหัสผ่านไม่สำเร็จ: ' + sanitizeUserError(err, 'เกิดข้อผิดพลาด'), 'error');
    } finally {
      setIsGeneratingResetLink(false);
    }
  };

  // Detail Modal State
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [detailModalTab, setDetailModalTab] = useState('profile');

  // Helper Payroll & Dossier Section 5 State (Finance / Admin RBAC-gated)
  const [localLedger, setLocalLedger] = useState(null);
  const [localRemoteWages, setLocalRemoteWages] = useState(null);
  const [localRemoteWorkWages, setLocalRemoteWorkWages] = useState(null);
  const [expenseStatusOverrides, setExpenseStatusOverrides] = useState({});
  const [workWageStatusOverrides, setWorkWageStatusOverrides] = useState({});
  const [dossierPeriodMode, setDossierPeriodMode] = useState('this_month');
  const [dossierCustomStart, setDossierCustomStart] = useState(
    () => getMonthBoundsDateStr(getRelativeYearMonthStr(0)).startDate
  );
  const [dossierCustomEnd, setDossierCustomEnd] = useState(
    () => getMonthBoundsDateStr(getRelativeYearMonthStr(0)).endDate
  );
  const [activeQuickAction, setActiveQuickAction] = useState(null);
  const [dailyWageForm, setDailyWageForm] = useState(() => ({
    date: getLocalTodayDateStr(),
    amount: '',
    note: '',
    paidImmediately: false
  }));
  const [advanceForm, setAdvanceForm] = useState(() => ({
    date: getLocalTodayDateStr(),
    amount: '',
    note: ''
  }));
  const [settleForm, setSettleForm] = useState(() => ({
    date: getLocalTodayDateStr(),
    note: ''
  }));
  const [isSubmittingPayroll, setIsSubmittingPayroll] = useState(false);
  const [togglingWageId, setTogglingWageId] = useState(null);

  useEffect(() => {
    if (Array.isArray(helperLedgerProp)) {
      setLocalLedger(helperLedgerProp);
    }
  }, [helperLedgerProp]);

  useEffect(() => {
    if (Array.isArray(remoteProjectWagesProp)) {
      setLocalRemoteWages(remoteProjectWagesProp);
    }
  }, [remoteProjectWagesProp]);

  useEffect(() => {
    if (Array.isArray(remoteWorkWagesProp)) {
      setLocalRemoteWorkWages(remoteWorkWagesProp);
    }
  }, [remoteWorkWagesProp]);

  useEffect(() => {
    if (!viewerPerms.canManageCash) return undefined;
    let cancelled = false;

    const syncPayrollBundle = () => {
      loadHelperPayrollBundleLocalFirst(({ ledgerEntries, remoteProjectWages, remoteWorkWages }) => {
        if (cancelled) return;
        setLocalLedger(ledgerEntries || []);
        setLocalRemoteWages(remoteProjectWages || []);
        setLocalRemoteWorkWages(remoteWorkWages || []);
      });
    };

    if (
      !Array.isArray(helperLedgerProp) ||
      !Array.isArray(remoteProjectWagesProp) ||
      !Array.isArray(remoteWorkWagesProp)
    ) {
      syncPayrollBundle();
    }

    const handlePayrollUpdated = () => {
      syncPayrollBundle();
    };

    window.addEventListener('f2u_helper_payroll_updated', handlePayrollUpdated);
    window.addEventListener('f2u_work_hub_updated', handlePayrollUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('f2u_helper_payroll_updated', handlePayrollUpdated);
      window.removeEventListener('f2u_work_hub_updated', handlePayrollUpdated);
    };
  }, [viewerPerms.canManageCash, helperLedgerProp, remoteProjectWagesProp, remoteWorkWagesProp]);

  const effectiveLedger = useMemo(
    () => (Array.isArray(localLedger) ? localLedger : Array.isArray(helperLedgerProp) ? helperLedgerProp : []),
    [localLedger, helperLedgerProp]
  );

  const effectiveRemoteWages = useMemo(
    () =>
      Array.isArray(localRemoteWages)
        ? localRemoteWages
        : Array.isArray(remoteProjectWagesProp)
          ? remoteProjectWagesProp
          : [],
    [localRemoteWages, remoteProjectWagesProp]
  );

  const effectiveRemoteWorkWages = useMemo(
    () =>
      Array.isArray(localRemoteWorkWages)
        ? localRemoteWorkWages
        : Array.isArray(remoteWorkWagesProp)
          ? remoteWorkWagesProp
          : [],
    [localRemoteWorkWages, remoteWorkWagesProp]
  );

  const patchedActivitiesForPayroll = useMemo(() => {
    if (!viewerPerms.canManageCash) return [];
    if (Object.keys(expenseStatusOverrides).length === 0) return activities;
    return (activities || []).map((act) => {
      if (!act || !Array.isArray(act.expenses)) return act;
      let touched = false;
      const nextExpenses = act.expenses.map((ex) => {
        const ov = ex?.id ? expenseStatusOverrides[String(ex.id)] : null;
        if (!ov) return ex;
        touched = true;
        return {
          ...ex,
          payoutStatus: ov.payoutStatus,
          payout_status: ov.payoutStatus,
          settlementId: ov.settlementId,
          settlement_id: ov.settlementId
        };
      });
      return touched ? { ...act, expenses: nextExpenses } : act;
    });
  }, [activities, expenseStatusOverrides, viewerPerms.canManageCash]);

  const mergedProjectWageItems = useMemo(() => {
    if (!viewerPerms.canManageCash) return [];
    return mergeProjectWageItems(effectiveRemoteWages, patchedActivitiesForPayroll);
  }, [viewerPerms.canManageCash, effectiveRemoteWages, patchedActivitiesForPayroll]);

  const mergedWorkAssignmentWageItems = useMemo(() => {
    if (!viewerPerms.canManageCash) return [];
    const merged = mergeWorkAssignmentWageItems(effectiveRemoteWorkWages);
    if (Object.keys(workWageStatusOverrides).length === 0) return merged;
    return merged.map((item) => {
      const ov = workWageStatusOverrides[String(item.id)];
      if (!ov) return item;
      return {
        ...item,
        payoutStatus: ov.payoutStatus,
        settlementId: ov.settlementId
      };
    });
  }, [viewerPerms.canManageCash, effectiveRemoteWorkWages, workWageStatusOverrides]);

  const selectedStaffTargetId = selectedStaff?.id || selectedStaff?.staff_code || '';

  useEffect(() => {
    setDetailModalTab('profile');
    setActiveQuickAction(null);
    const today = getLocalTodayDateStr();
    setDailyWageForm({ date: today, amount: '', note: '', paidImmediately: false });
    setAdvanceForm({ date: today, amount: '', note: '' });
    setSettleForm({ date: today, note: '' });
  }, [selectedStaffTargetId, isDetailModalOpen]);

  const dossierDateRange = useMemo(() => {
    if (dossierPeriodMode === 'this_month') {
      const ym = getRelativeYearMonthStr(0);
      const { startDate, endDate } = getMonthBoundsDateStr(ym);
      return { startDate, endDate, periodLabel: `เดือนนี้ (${formatYearMonthTH(ym)})` };
    }
    if (dossierPeriodMode === 'last_month') {
      const ym = getRelativeYearMonthStr(-1);
      const { startDate, endDate } = getMonthBoundsDateStr(ym);
      return { startDate, endDate, periodLabel: `เดือนที่แล้ว (${formatYearMonthTH(ym)})` };
    }
    if (dossierPeriodMode === 'custom') {
      let s = dossierCustomStart || '';
      let e = dossierCustomEnd || '';
      if (s && e && s > e) {
        const tmp = s;
        s = e;
        e = tmp;
      }
      const label =
        s || e
          ? `${s ? formatDateOnlyTH(s) : 'เริ่มต้น'} - ${e ? formatDateOnlyTH(e) : 'ปัจจุบัน'}`
          : 'ทุกช่วงเวลา';
      return { startDate: s, endDate: e, periodLabel: label };
    }
    return { startDate: '', endDate: '', periodLabel: 'ทั้งหมดทุกงวด' };
  }, [dossierPeriodMode, dossierCustomStart, dossierCustomEnd]);

  const dossierStatement = useMemo(() => {
    if (!viewerPerms.canManageCash || !isDetailModalOpen || !selectedStaffTargetId) {
      return null;
    }
    return computeHelperStatement({
      staffId: selectedStaffTargetId,
      projectWageItems: mergedProjectWageItems,
      workAssignmentWageItems: mergedWorkAssignmentWageItems,
      ledgerEntries: effectiveLedger,
      startDate: dossierDateRange.startDate,
      endDate: dossierDateRange.endDate
    });
  }, [
    viewerPerms.canManageCash,
    isDetailModalOpen,
    selectedStaffTargetId,
    mergedProjectWageItems,
    mergedWorkAssignmentWageItems,
    effectiveLedger,
    dossierDateRange.startDate,
    dossierDateRange.endDate
  ]);

  const dailyOverlapWarning = useMemo(() => {
    if (
      !viewerPerms.canManageCash ||
      activeQuickAction !== 'daily' ||
      !selectedStaffTargetId ||
      !dailyWageForm.date
    ) {
      return { hasOverlap: false, message: '' };
    }
    return detectSameDayWageOverlap({
      staffId: selectedStaffTargetId,
      dateStr: dailyWageForm.date,
      addingType: 'DAILY_WAGE',
      projectWageItems: mergedProjectWageItems,
      ledgerEntries: effectiveLedger
    });
  }, [
    viewerPerms.canManageCash,
    activeQuickAction,
    selectedStaffTargetId,
    dailyWageForm.date,
    mergedProjectWageItems,
    effectiveLedger
  ]);

  const handleSubmitDailyWage = async (e) => {
    if (e) e.preventDefault();
    if (!viewerPerms.canManageCash || !selectedStaffTargetId || isSubmittingPayroll) return;
    const amt = Number(dailyWageForm.amount);
    if (!dailyWageForm.date) {
      showToast('กรุณาเลือกวันที่ทำงาน', 'error');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      showToast('กรุณาระบุจำนวนเงินค่าจ้างให้มากกว่า 0 บาท', 'error');
      return;
    }
    setIsSubmittingPayroll(true);
    try {
      const staffDisplayName =
        selectedStaff?.name || selectedStaff?.nickname || selectedStaff?.username || '';
      await addHelperDailyWages({
        staffId: selectedStaffTargetId,
        staffName: staffDisplayName,
        dates: [dailyWageForm.date],
        amountPerDay: amt,
        note: dailyWageForm.note,
        paidImmediately: Boolean(dailyWageForm.paidImmediately)
      });
      if (typeof onRefreshHelperPayroll === 'function') onRefreshHelperPayroll();
      showToast('บันทึกค่าจ้างรายวันเรียบร้อย', 'success');
      setDailyWageForm({
        date: getLocalTodayDateStr(),
        amount: '',
        note: '',
        paidImmediately: false
      });
      setActiveQuickAction(null);
    } catch (err) {
      showToast(err?.message || 'ไม่สามารถบันทึกค่าจ้างรายวันได้', 'error');
    } finally {
      setIsSubmittingPayroll(false);
    }
  };

  const handleSubmitAdvance = async (e) => {
    if (e) e.preventDefault();
    if (!viewerPerms.canManageCash || !selectedStaffTargetId || isSubmittingPayroll) return;
    const amt = Number(advanceForm.amount);
    if (!advanceForm.date) {
      showToast('กรุณาเลือกวันที่เบิกล่วงหน้า', 'error');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      showToast('กรุณาระบุจำนวนเงินเบิกล่วงหน้าให้มากกว่า 0 บาท', 'error');
      return;
    }
    setIsSubmittingPayroll(true);
    try {
      const staffDisplayName =
        selectedStaff?.name || selectedStaff?.nickname || selectedStaff?.username || '';
      await addHelperAdvance({
        staffId: selectedStaffTargetId,
        staffName: staffDisplayName,
        dateStr: advanceForm.date,
        amount: amt,
        note: advanceForm.note
      });
      if (typeof onRefreshHelperPayroll === 'function') onRefreshHelperPayroll();
      showToast('บันทึกยอดเบิกล่วงหน้าเรียบร้อย', 'success');
      setAdvanceForm({
        date: getLocalTodayDateStr(),
        amount: '',
        note: ''
      });
      setActiveQuickAction(null);
    } catch (err) {
      showToast(err?.message || 'ไม่สามารถบันทึกยอดเบิกล่วงหน้าได้', 'error');
    } finally {
      setIsSubmittingPayroll(false);
    }
  };

  const handleCopyLineSummary = async () => {
    if (!viewerPerms.canManageCash || !dossierStatement || !selectedStaff) return;
    const baseName = selectedStaff.name || selectedStaff.username || 'ทีมงาน';
    const staffLabel = selectedStaff.nickname ? `${baseName} (${selectedStaff.nickname})` : baseName;
    const summaryText = buildHelperLineSummaryText({
      staffName: staffLabel,
      periodLabel: dossierDateRange.periodLabel,
      statement: dossierStatement
    });
    try {
      await navigator.clipboard.writeText(summaryText);
      showToast('คัดลอกสรุปค่าจ้างสำหรับส่ง LINE เรียบร้อย', 'success');
    } catch {
      showToast('ไม่สามารถคัดลอกข้อความไปยังคลิปบอร์ดได้', 'error');
    }
  };

  const handleConfirmSettleBalance = async (e) => {
    if (e) e.preventDefault();
    if (!viewerPerms.canManageCash || !selectedStaffTargetId || !dossierStatement || isSubmittingPayroll) {
      return;
    }
    if (dossierStatement.closingBalance <= 0) {
      showToast('ไม่มียอดคงเหลือค้างโอนในงวดนี้', 'error');
      return;
    }
    setIsSubmittingPayroll(true);
    try {
      const staffDisplayName =
        selectedStaff?.name || selectedStaff?.nickname || selectedStaff?.username || '';
      const settlementRow = await settleHelperBalance({
        staffId: selectedStaffTargetId,
        staffName: staffDisplayName,
        settlementDate: settleForm.date || getLocalTodayDateStr(),
        amountToSettle: dossierStatement.closingBalance,
        note: settleForm.note || `โอนเคลียร์ยอดค่าจ้าง (${dossierDateRange.periodLabel})`,
        settleableWorkItems: dossierStatement.settleableWorkItems
      });
      const settledProjectIds = (dossierStatement.settleableWorkItems || [])
        .filter((i) => i.kind === 'PROJECT_WAGE')
        .map((i) => String(i.id));
      if (settledProjectIds.length > 0) {
        setExpenseStatusOverrides((prev) => {
          const next = { ...prev };
          settledProjectIds.forEach((pid) => {
            next[pid] = { payoutStatus: 'paid', settlementId: settlementRow?.id || 'settled' };
          });
          return next;
        });
      }
      const settledWorkIds = (dossierStatement.settleableWorkItems || [])
        .filter((i) => i.kind === 'WORK_ASSIGNMENT')
        .map((i) => String(i.id));
      if (settledWorkIds.length > 0) {
        setWorkWageStatusOverrides((prev) => {
          const next = { ...prev };
          settledWorkIds.forEach((wid) => {
            next[wid] = { payoutStatus: 'paid', settlementId: settlementRow?.id || 'settled' };
          });
          return next;
        });
      }
      if (typeof onRefreshHelperPayroll === 'function') onRefreshHelperPayroll();
      showToast(`โอนเคลียร์ยอด ฿${dossierStatement.closingBalance.toLocaleString()} เรียบร้อย`, 'success');
      setSettleForm({ date: getLocalTodayDateStr(), note: '' });
      setActiveQuickAction(null);
    } catch (err) {
      showToast(err?.message || 'ไม่สามารถบันทึกการโอนเคลียร์ยอดได้', 'error');
    } finally {
      setIsSubmittingPayroll(false);
    }
  };

  const handleToggleWageItemPaid = async (item) => {
    if (!viewerPerms.canManageCash || !item?.id || item.settlementId || togglingWageId) return;
    const nextPaid = item.payoutStatus !== 'paid';
    const toggleKey = `${item.kind}:${item.id}`;
    setTogglingWageId(toggleKey);
    try {
      if (item.kind === 'DAILY_WAGE') {
        await toggleDailyWagePaidStatus(item.id, nextPaid);
      } else if (item.kind === 'PROJECT_WAGE') {
        await toggleProjectWagePaidStatus(item.id, nextPaid);
        setExpenseStatusOverrides((prev) => ({
          ...prev,
          [String(item.id)]: { payoutStatus: nextPaid ? 'paid' : 'unpaid', settlementId: null }
        }));
      } else if (item.kind === 'WORK_ASSIGNMENT') {
        await toggleWorkAssignmentPaidStatus(item.id, nextPaid);
        setWorkWageStatusOverrides((prev) => ({
          ...prev,
          [String(item.id)]: { payoutStatus: nextPaid ? 'paid' : 'unpaid', settlementId: null }
        }));
      }
      if (typeof onRefreshHelperPayroll === 'function') onRefreshHelperPayroll();
      showToast(
        nextPaid ? 'อัปเดตสถานะเป็น "จ่ายแล้ว" เรียบร้อย' : 'เปลี่ยนสถานะกลับเป็น "รอจ่าย" เรียบร้อย',
        'success'
      );
    } catch (err) {
      showToast(err?.message || 'ไม่สามารถเปลี่ยนสถานะการจ่ายเงินได้', 'error');
    } finally {
      setTogglingWageId(null);
    }
  };

  // Initial Load & Live Cross-Device Staff Sync
  useEffect(() => {
    let cancelled = false;
    loadStaffLocalFirst((staff) => {
      if (!cancelled && Array.isArray(staff) && staff.length > 0) {
        setStaffList(staff);
      }
    });

    const handleStaffRealtime = async () => {
      try {
        const rows = await db.staff.toArray();
        if (!cancelled && Array.isArray(rows)) {
          setStaffList(rows);
        }
      } catch (err) {
        console.warn('Staff realtime sync reload notice:', err);
      }
    };
    window.addEventListener('f2u:staff-realtime', handleStaffRealtime);
    return () => {
      cancelled = true;
      window.removeEventListener('f2u:staff-realtime', handleStaffRealtime);
    };
  }, []);

  // Listen to single header button trigger from App.jsx
  useEffect(() => {
    if (isCreateOpen) {
      handleOpenCreateModal();
      if (onCloseCreate) onCloseCreate();
    }
  }, [isCreateOpen]);

  const {
    requestClose: requestCloseModal,
    isConfirmOpen: isModalCloseConfirmOpen,
    closeConfirmDialog: modalCloseConfirmDialog,
  } = useModalCloseGuard({
    isOpen: isModalOpen,
    onClose: () => setIsModalOpen(false),
    shouldConfirm: !isViewOnly,
    dirty: isDirty,
    listenEscape: false,
  });

  // Keyboard shortcut: close modals on Escape
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (
          e.defaultPrevented ||
          resetLinkData ||
          isModalCloseConfirmOpen ||
          suspendModal.isOpen ||
          deleteConfirm.isOpen
        ) {
          return;
        }
        if (isDetailModalOpen && activeQuickAction) setActiveQuickAction(null);
        else if (isDetailModalOpen) setIsDetailModalOpen(false);
        else if (isModalOpen) requestCloseModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isModalOpen,
    isDetailModalOpen,
    activeQuickAction,
    isModalCloseConfirmOpen,
    resetLinkData,
    suspendModal.isOpen,
    deleteConfirm.isOpen,
    requestCloseModal
  ]);

  // Helper to generate staff code automatically
  const generateSuggestedStaffCode = (roleName) => {
    const yearStr = String(new Date().getFullYear()).slice(-2); // e.g. '26'
    const roleDef = activeRoleDefinitions.find(r => r.name === roleName) || activeRoleDefinitions[1] || { code: '21' };
    const roleCode = roleDef.code;

    // Find highest sequence of this year
    let maxSeq = 0;
    staffList.forEach(s => {
      const code = s.id || s.staff_code || '';
      if (code.length >= 7 && code.startsWith(yearStr)) {
        const seq = parseInt(code.slice(4), 10);
        if (!isNaN(seq) && seq > maxSeq) {
          maxSeq = seq;
        }
      }
    });

    const nextSeq = String(maxSeq + 1).padStart(3, '0');
    return `${yearStr}${roleCode}${nextSeq}`;
  };

  // Open Create Modal
  const handleOpenCreateModal = () => {
    const defaultRole = 'technician';
    const suggestedCode = generateSuggestedStaffCode(defaultRole);

    setIsViewOnly(false);
    setEditingStaffId(null);
    setEditingStaffExtra({
      banned_until: null,
      is_banned_permanent: false,
      ban_reason: ''
    });
    reset({
      username: '',
      password: '',
      confirmPassword: '',
      staff_code: suggestedCode,
      name: '',
      nickname: '',
      role: defaultRole,
      phone: '',
      email: '',
      citizen_id: '',
      birth_date: '',
      address: '',
      emergency_contact: '',
      avatar_url: '',
      default_daily_wage: 0,
      is_active: true
    });
    setAvatarError(false);
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (staff, startLocked = true) => {
    const staffId = staff.id || staff.staff_code || staff.username;
    setIsViewOnly(Boolean(startLocked));
    setEditingStaffId(staffId);
    setEditingStaffExtra({
      banned_until: staff.banned_until || null,
      is_banned_permanent: !!staff.is_banned_permanent,
      ban_reason: staff.ban_reason || ''
    });
    reset({
      username: staff.username || '',
      password: '',
      confirmPassword: '',
      staff_code: staff.id || staff.staff_code || '',
      name: staff.name || '',
      nickname: staff.nickname || '',
      role: staff.role || 'technician',
      phone: staff.phone || '',
      email: staff.email || '',
      citizen_id: staff.citizen_id || '',
      birth_date: staff.birth_date || '',
      address: staff.address || '',
      emergency_contact: staff.emergency_contact || '',
      avatar_url: staff.avatar_url || staff.profile_image_url || staff.image || '',
      default_daily_wage: Number(staff.default_daily_wage) || 0,
      is_active: staff.is_active !== undefined ? staff.is_active : true
    });
    setAvatarError(false);
    setIsModalOpen(true);
  };

  // Change Role and update suggested staff code if user hasn't typed custom code
  const handleRoleChange = (newRole) => {
    setValue('role', newRole, { shouldDirty: true, shouldValidate: true });
    const isDefaultFormat = !watchedStaffCode || /^\d{7,8}$/.test(watchedStaffCode);
    if (isDefaultFormat && !editingStaffId) {
      setValue('staff_code', generateSuggestedStaffCode(newRole), { shouldDirty: true, shouldValidate: true });
    }
  };

  // Save Staff (React Hook Form onSubmit)
  const onSubmitStaff = async (formData) => {
    if (isViewOnly || isUploadingAvatar) return;
    // Check duplicate username on create
    if (!editingStaffId) {
      const exists = staffList.some(
        s => s.username.toLowerCase() === formData.username.trim().toLowerCase()
      );
      if (exists) {
        showToast(`ชื่อผู้ใช้ "${formData.username}" มีอยู่ในระบบแล้ว กรุณาใช้ชื่ออื่น`, 'error');
        return;
      }
    }

    setIsSaving(true);
    try {
      const isCreatingNew = !editingStaffId;
      const roleDef = activeRoleDefinitions.find(r => r.name === formData.role) || activeRoleDefinitions[1] || { code: '21', label: 'พนักงาน' };
      const finalStaffCode = (formData.staff_code || '').trim() || generateSuggestedStaffCode(formData.role);
      const payload = {
        id: editingStaffId || finalStaffCode, // ID IS THE STAFF CODE DIRECTLY
        isUpdate: Boolean(editingStaffId),
        username: formData.username.trim(),
        staff_code: finalStaffCode,
        name: (formData.name || '').trim() || formData.username.trim(),
        nickname: (formData.nickname || '').trim(),
        role: formData.role,
        role_code: roleDef.code,
        role_label: roleDef.label,
        phone: (formData.phone || '').trim(),
        email: (formData.email || '').trim(),
        citizen_id: (formData.citizen_id || '').trim(),
        birth_date: formData.birth_date || null,
        address: (formData.address || '').trim(),
        emergency_contact: (formData.emergency_contact || '').trim(),
        avatar_url: (formData.avatar_url || '').trim(),
        default_daily_wage: Math.max(0, Number(formData.default_daily_wage) || 0),
        is_active: formData.is_active
      };

      const saved = await saveStaffSync(payload);

      setStaffList(prev => {
        const idx = prev.findIndex(s => s.id === saved.id || s.username === saved.username);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [saved, ...prev];
      });

      setIsModalOpen(false);
      if (onRefresh) onRefresh();

      if (isCreatingNew) {
        try {
          const tokenData = await createStaffResetTokenSync(saved.id || finalStaffCode, {
            ttlMinutes: 15,
            username: payload.username,
            fullName: payload.name,
            nickname: payload.nickname
          });
          setResetLinkData(tokenData);
          showToast('สร้างบัญชีพนักงานและลิงก์ตั้งรหัสผ่านเรียบร้อย', 'success');
        } catch (tokenErr) {
          showToast('บันทึกข้อมูลพนักงานแล้ว แต่ไม่สามารถสร้างลิงก์ตั้งรหัสผ่านได้: ' + sanitizeUserError(tokenErr, 'กรุณาลองใหม่อีกครั้ง'), 'error');
        }
      } else {
        showToast('บันทึกข้อมูลพนักงานเรียบร้อย', 'success');
      }
    } catch (err) {
      showToast('บันทึกข้อมูลพนักงานไม่สำเร็จ: ' + sanitizeUserError(err, 'กรุณาลองใหม่อีกครั้ง'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Trigger Delete Confirmation Modal
  const promptDeleteStaff = (staff) => {
    if (staffList.length <= 1) {
      showToast('ไม่สามารถลบพนักงานคนสุดท้ายของร้านได้', 'error');
      return;
    }
    setDeleteConfirm({
      isOpen: true,
      staff
    });
  };

  // Confirmed Delete Staff
  const handleConfirmDeleteStaff = async () => {
    if (!deleteConfirm.staff) return;
    const staff = deleteConfirm.staff;

    try {
      await deleteStaffSync(staff.id, staff.username);
      setStaffList(prev => prev.filter(s => s.id !== staff.id && s.username !== staff.username));
      if (selectedStaff && (selectedStaff.id === staff.id || selectedStaff.username === staff.username)) {
        setIsDetailModalOpen(false);
      }
      setDeleteConfirm({ isOpen: false, staff: null });
      showToast('ลบพนักงานออกจากระบบเรียบร้อย', 'success');
      if (onRefresh) onRefresh();
    } catch (err) {
      showToast('ลบไม่สำเร็จ: ' + sanitizeUserError(err, 'กรุณาลองใหม่อีกครั้ง'), 'error');
    }
  };

  // Toggle Active Status
  const handleToggleActive = async (staff) => {
    const updated = {
      ...staff,
      is_active: !staff.is_active
    };
    try {
      await saveStaffSync(updated);
      setStaffList(prev => prev.map(s => (s.id === staff.id || s.username === staff.username ? updated : s)));
      showToast(updated.is_active ? `เปิดการใช้งานพนักงาน ${staff.name || staff.username}` : `พักการทำงานพนักงาน ${staff.name || staff.username}`, 'success');
    } catch (err) {
      showToast('ปรับสถานะไม่สำเร็จ: ' + sanitizeUserError(err, 'กรุณาลองใหม่อีกครั้ง'), 'error');
    }
  };

  // Trigger Suspend Modal
  const handleOpenSuspendModal = (staff) => {
    setSuspendModal({
      isOpen: true,
      staff,
      isProcessing: false
    });
  };

  // Confirm Suspend / Ban Staff
  const handleConfirmSuspend = async ({ staffId, username, bannedUntil, isPermanent, reason }) => {
    setSuspendModal(prev => ({ ...prev, isProcessing: true }));
    try {
      await suspendStaffUserSync({ staffId, username, bannedUntil, isPermanent, reason });
      setStaffList(prev => prev.map(s => {
        if (s.id === staffId || s.username === username) {
          return {
            ...s,
            is_active: false,
            banned_until: isPermanent ? null : bannedUntil,
            is_banned_permanent: isPermanent,
            ban_reason: reason
          };
        }
        return s;
      }));
      if (editingStaffId && (String(editingStaffId) === String(staffId) || String(editingStaffId) === String(username))) {
        setEditingStaffExtra({
          banned_until: isPermanent ? null : bannedUntil,
          is_banned_permanent: isPermanent,
          ban_reason: reason
        });
        setValue('is_active', false);
      }
      showToast(isPermanent ? `ระงับการใช้งานคุณ ${username} ถาวรแล้ว (เตะออกจากระบบทันที)` : `ระงับการใช้งานคุณ ${username} เรียบร้อย (เตะออกจากระบบทันที)`, 'success');
      setSuspendModal({ isOpen: false, staff: null, isProcessing: false });
      if (onRefresh) onRefresh();
    } catch (err) {
      showToast('เกิดข้อผิดพลาดในการระงับผู้ใช้: ' + sanitizeUserError(err, 'กรุณาลองใหม่อีกครั้ง'), 'error');
      setSuspendModal(prev => ({ ...prev, isProcessing: false }));
    }
  };

  // Confirm Unban Staff
  const handleConfirmUnban = async ({ staffId, username }) => {
    setSuspendModal(prev => ({ ...prev, isProcessing: true }));
    try {
      await unbanStaffUserSync({ staffId, username });
      setStaffList(prev => prev.map(s => {
        if (s.id === staffId || s.username === username) {
          return {
            ...s,
            is_active: true,
            banned_until: null,
            is_banned_permanent: false,
            ban_reason: null
          };
        }
        return s;
      }));
      if (editingStaffId && (String(editingStaffId) === String(staffId) || String(editingStaffId) === String(username))) {
        setEditingStaffExtra({
          banned_until: null,
          is_banned_permanent: false,
          ban_reason: ''
        });
        setValue('is_active', true);
      }
      showToast(`ปลดระงับการใช้งานคุณ ${username} เรียบร้อยแล้ว (สามารถเข้าใช้งานได้)`, 'success');
      setSuspendModal({ isOpen: false, staff: null, isProcessing: false });
      if (onRefresh) onRefresh();
    } catch (err) {
      showToast('เกิดข้อผิดพลาดในการปลดระงับ: ' + sanitizeUserError(err, 'กรุณาลองใหม่อีกครั้ง'), 'error');
      setSuspendModal(prev => ({ ...prev, isProcessing: false }));
    }
  };

  // Copy Staff Code
  const handleCopyCode = (code) => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  // Stats Counters
  const stats = useMemo(() => {
    const total = staffList.length;
    const admins = staffList.filter(s => s.role === 'admin').length;
    const technicians = staffList.filter(s => s.role === 'technician').length;
    const drivers = staffList.filter(s => s.role === 'driver').length;
    const accountants = staffList.filter(s => s.role === 'accountant').length;
    const active = staffList.filter(s => s.is_active !== false).length;
    const inactive = staffList.filter(s => s.is_active === false).length;
    return { total, admins, technicians, drivers, accountants, active, inactive };
  }, [staffList]);

  // Filtered Staff (Zero legacy mock entries)
  const filteredStaff = useMemo(() => {
    return staffList.filter(staff => {
      // 🛡️ Filter out legacy mock accounts (e.g. staff-1, staff-2, staff-3, staff-4)
      if (staff.id && String(staff.id).startsWith('staff-')) return false;

      const q = searchQuery.toLowerCase().trim();
      const matchSearch = !q ||
        (staff.name && staff.name.toLowerCase().includes(q)) ||
        (staff.nickname && staff.nickname.toLowerCase().includes(q)) ||
        (staff.username && staff.username.toLowerCase().includes(q)) ||
        (staff.id && staff.id.toLowerCase().includes(q)) ||
        (staff.staff_code && staff.staff_code.toLowerCase().includes(q)) ||
        (staff.phone && staff.phone.includes(q)) ||
        (staff.email && staff.email.toLowerCase().includes(q));

      const matchRole = roleFilter === 'all' || staff.role === roleFilter;

      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && staff.is_active !== false) ||
        (statusFilter === 'inactive' && staff.is_active === false);

      return matchSearch && matchRole && matchStatus;
    }).sort((a, b) => {
      // Sort by staff_code descending (latest staff first)
      const codeA = a.id || a.staff_code || '';
      const codeB = b.id || b.staff_code || '';
      return codeB.localeCompare(codeA, undefined, { numeric: true });
    });
  }, [staffList, searchQuery, roleFilter, statusFilter]);

  // Find role label and badge style
  const getRoleInfo = (roleName) => {
    return activeRoleDefinitions.find(r => r.name === roleName) || {
      name: roleName,
      code: '99',
      label: roleName || 'พนักงาน',
      color: 'bg-slate-50 text-slate-700 border-slate-200',
      badge: 'bg-slate-600 text-white',
      desc: 'พนักงานทั่วไปในระบบ'
    };
  };

  return (
    <div className="flex flex-col gap-6 pb-24 md:pb-12 max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 pt-4">
      {/* Top Segmented Switcher: Staff Directory vs Time Attendance */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="inline-flex items-center p-1 rounded-2xl bg-slate-100/90 border border-slate-200/80 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveStaffTab('directory')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
              activeStaffTab === 'directory'
                ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-slate-200/60'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>รายชื่อพนักงาน</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveStaffTab('attendance')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
              activeStaffTab === 'attendance'
                ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-slate-200/60'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>เวลาเข้า-ออกงาน</span>
          </button>
        </div>
      </div>

      {activeStaffTab === 'attendance' ? (
        <StaffAttendanceTab
          staffList={staffList}
          currentUser={currentUser}
          canManagePayroll={viewerPerms.canManageCash}
          onRefreshPayroll={onRefreshHelperPayroll}
        />
      ) : (
        <>
      {/* 1. Header KPI Cards (Interactive Quick Filters) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4">
        {/* Total Staff */}
        <div
          onClick={() => { setRoleFilter('all'); setStatusFilter('all'); }}
          className={`p-4 sm:p-5 rounded-2xl border transition-all duration-200 cursor-pointer flex items-center justify-between select-none ${
            roleFilter === 'all' && statusFilter === 'all'
              ? 'bg-indigo-50/60 border-indigo-300 ring-2 ring-indigo-500/30 shadow-md scale-[1.01]'
              : 'bg-white border-slate-100 hover:border-indigo-200 hover:shadow-sm'
          }`}
          title="คลิกเพื่อดูพนักงานทั้งหมด"
        >
          <div className="flex items-center gap-3.5">
            <div className={`p-3 rounded-xl shrink-0 transition-colors ${
              roleFilter === 'all' && statusFilter === 'all' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-indigo-50 text-indigo-600'
            }`}>
              <Users className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-500 block">พนักงานทั้งหมด</span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-xl sm:text-2xl font-black text-slate-900">{stats.total}</span>
                <span className="text-xs text-slate-400">ท่าน</span>
              </div>
              <span className="text-xs text-emerald-600 font-bold block mt-0.5">
                พร้อมงาน {stats.active}/{stats.total}
              </span>
            </div>
          </div>
          {roleFilter === 'all' && statusFilter === 'all' && (
            <div className="w-2 h-2 rounded-full bg-indigo-600 shrink-0 self-start mt-1"></div>
          )}
        </div>

        {/* Admins */}
        <div
          onClick={() => setRoleFilter(roleFilter === 'admin' ? 'all' : 'admin')}
          className={`p-4 sm:p-5 rounded-2xl border transition-all duration-200 cursor-pointer flex items-center justify-between select-none ${
            roleFilter === 'admin'
              ? 'bg-purple-50/60 border-purple-300 ring-2 ring-purple-500/30 shadow-md scale-[1.01]'
              : 'bg-white border-slate-100 hover:border-purple-200 hover:shadow-sm'
          }`}
          title="คลิกเพื่อกรองเฉพาะผู้ดูแลระบบ"
        >
          <div className="flex items-center gap-3.5">
            <div className={`p-3 rounded-xl shrink-0 transition-colors ${
              roleFilter === 'admin' ? 'bg-purple-600 text-white shadow-sm' : 'bg-purple-50 text-purple-600'
            }`}>
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-500 block">ผู้ดูแลระบบ</span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-xl sm:text-2xl font-black text-purple-900">{stats.admins}</span>
                <span className="text-xs text-slate-400">ท่าน</span>
              </div>
              <span className="text-xs text-purple-600 font-bold block mt-0.5">
                รหัส 11
              </span>
            </div>
          </div>
          {roleFilter === 'admin' && (
            <div className="w-2 h-2 rounded-full bg-purple-600 shrink-0 self-start mt-1"></div>
          )}
        </div>

        {/* Technicians */}
        <div
          onClick={() => setRoleFilter(roleFilter === 'technician' ? 'all' : 'technician')}
          className={`p-4 sm:p-5 rounded-2xl border transition-all duration-200 cursor-pointer flex items-center justify-between select-none ${
            roleFilter === 'technician'
              ? 'bg-emerald-50/60 border-emerald-300 ring-2 ring-emerald-500/30 shadow-md scale-[1.01]'
              : 'bg-white border-slate-100 hover:border-emerald-200 hover:shadow-sm'
          }`}
          title="คลิกเพื่อกรองเฉพาะช่างจัดดอกไม้"
        >
          <div className="flex items-center gap-3.5">
            <div className={`p-3 rounded-xl shrink-0 transition-colors ${
              roleFilter === 'technician' ? 'bg-emerald-600 text-white shadow-sm' : 'bg-emerald-50 text-emerald-600'
            }`}>
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-500 block">ช่างจัดดอกไม้</span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-xl sm:text-2xl font-black text-emerald-900">{stats.technicians}</span>
                <span className="text-xs text-slate-400">ท่าน</span>
              </div>
              <span className="text-xs text-emerald-600 font-bold block mt-0.5">
                รหัส 21
              </span>
            </div>
          </div>
          {roleFilter === 'technician' && (
            <div className="w-2 h-2 rounded-full bg-emerald-600 shrink-0 self-start mt-1"></div>
          )}
        </div>

        {/* Drivers */}
        <div
          onClick={() => setRoleFilter(roleFilter === 'driver' ? 'all' : 'driver')}
          className={`p-4 sm:p-5 rounded-2xl border transition-all duration-200 cursor-pointer flex items-center justify-between select-none ${
            roleFilter === 'driver'
              ? 'bg-amber-50/60 border-amber-300 ring-2 ring-amber-500/30 shadow-md scale-[1.01]'
              : 'bg-white border-slate-100 hover:border-amber-200 hover:shadow-sm'
          }`}
          title="คลิกเพื่อกรองเฉพาะทีมจัดส่ง"
        >
          <div className="flex items-center gap-3.5">
            <div className={`p-3 rounded-xl shrink-0 transition-colors ${
              roleFilter === 'driver' ? 'bg-amber-600 text-white shadow-sm' : 'bg-amber-50 text-amber-600'
            }`}>
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-500 block">จัดส่ง & โลจิสติกส์</span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-xl sm:text-2xl font-black text-amber-900">{stats.drivers}</span>
                <span className="text-xs text-slate-400">ท่าน</span>
              </div>
              <span className="text-xs text-amber-600 font-bold block mt-0.5">
                รหัส 31
              </span>
            </div>
          </div>
          {roleFilter === 'driver' && (
            <div className="w-2 h-2 rounded-full bg-amber-600 shrink-0 self-start mt-1"></div>
          )}
        </div>

        {/* Accountants */}
        <div
          onClick={() => setRoleFilter(roleFilter === 'accountant' ? 'all' : 'accountant')}
          className={`p-4 sm:p-5 rounded-2xl border transition-all duration-200 cursor-pointer col-span-2 sm:col-span-1 flex items-center justify-between select-none ${
            roleFilter === 'accountant'
              ? 'bg-sky-50/60 border-sky-300 ring-2 ring-sky-500/30 shadow-md scale-[1.01]'
              : 'bg-white border-slate-100 hover:border-sky-200 hover:shadow-sm'
          }`}
          title="คลิกเพื่อกรองเฉพาะฝ่ายบัญชี"
        >
          <div className="flex items-center gap-3.5">
            <div className={`p-3 rounded-xl shrink-0 transition-colors ${
              roleFilter === 'accountant' ? 'bg-sky-600 text-white shadow-sm' : 'bg-sky-50 text-sky-600'
            }`}>
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-500 block">ฝ่ายบัญชี</span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-xl sm:text-2xl font-black text-sky-900">{stats.accountants}</span>
                <span className="text-xs text-slate-400">ท่าน</span>
              </div>
              <span className="text-xs text-sky-600 font-bold block mt-0.5">
                รหัส 41
              </span>
            </div>
          </div>
          {roleFilter === 'accountant' && (
            <div className="w-2 h-2 rounded-full bg-sky-600 shrink-0 self-start mt-1"></div>
          )}
        </div>
      </div>

      {/* 2. Header-Integrated Search & Filter */}
      <HeaderFilterPortal
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        placeholder="ค้นหาชื่อพนักงาน, ชื่อเล่น, รหัส, เบอร์โทร..."
        activeFilterCount={[roleFilter !== 'all', statusFilter !== 'all'].filter(Boolean).length}
        onReset={() => {
          setSearchQuery('');
          setRoleFilter('all');
          setStatusFilter('all');
        }}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <StatusDropdown
            size="sm"
            leftIcon={Briefcase}
            showDot={false}
            ariaLabel="กรองตามตำแหน่งงาน"
            value={roleFilter}
            onChange={(val) => setRoleFilter(val)}
            options={[
              { value: 'all', label: `ตำแหน่งทั้งหมด (${staffList.length})` },
              ...activeRoleDefinitions.map((r) => {
                const count = staffList.filter((s) => s.role === r.name).length;
                return { value: r.name, label: `${r.label} (${count})` };
              }),
            ]}
            className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-bold text-slate-700"
            title="กรองตามตำแหน่งงาน"
          />

          <StatusDropdown
            size="sm"
            showDot={false}
            ariaLabel="กรองตามสถานะงาน"
            value={statusFilter}
            onChange={(val) => setStatusFilter(val)}
            options={[
              { value: 'all', label: 'สถานะทั้งหมด' },
              { value: 'active', label: `พร้อมงาน (${stats.active})` },
              { value: 'inactive', label: `พักงาน (${stats.inactive})` },
            ]}
            className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-bold text-slate-700"
            title="กรองตามสถานะงาน"
          />
        </div>
      </HeaderFilterPortal>

      {isDesktop ? (
      /* 3. Staff Table Grid (Desktop) */
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-100 text-xs font-bold text-slate-600 tracking-normal">
                <th className="py-3.5 px-5">รหัสพนักงาน</th>
                <th className="py-3.5 px-4">พนักงาน & ชื่อผู้ใช้</th>
                <th className="py-3.5 px-4">ตำแหน่ง & สิทธิ์</th>
                <th className="py-3.5 px-4">เบอร์โทรศัพท์</th>
                <th className="py-3.5 px-4">อีเมล</th>
                <th className="py-3.5 px-4 text-center">สถานะ</th>
                <th className="py-3.5 px-5 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredStaff.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-slate-400 text-sm">
                    ไม่พบข้อมูลพนักงานที่ตรงกับเงื่อนไขการค้นหา
                  </td>
                </tr>
              ) : (
                filteredStaff.map((staff) => {
                  const role = getRoleInfo(staff.role);
                  return (
                    <tr
                      key={staff.id || staff.username}
                      className="hover:bg-slate-50/70 transition-colors group"
                    >
                      {/* รหัสพนักงาน */}
                      <td className="py-3.5 px-5 font-bold">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-black text-indigo-700 bg-indigo-50 border border-indigo-100 px-2.5 py-1 rounded-lg tracking-wider">
                            {staff.id || staff.staff_code || '-'}
                          </span>
                          {(staff.id || staff.staff_code) && (
                            <button
                              onClick={() => handleCopyCode(staff.id || staff.staff_code)}
                              className="p-1 text-slate-300 hover:text-indigo-600 transition"
                              title="คัดลอกรหัสพนักงาน"
                            >
                              {copiedCode === (staff.id || staff.staff_code) ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>

                      {/* ชื่อ & โปรไฟล์ */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <StaffAvatar
                            src={staff.avatar_url || staff.profile_image_url || staff.image}
                            name={staff.name}
                            nickname={staff.nickname}
                            username={staff.username}
                            className="w-10 h-10 text-sm rounded-full ring-2 ring-slate-100"
                          />
                          <div>
                            <div className="font-bold text-slate-900 flex items-center gap-2">
                              <span>{staff.name || staff.username}</span>
                              {staff.nickname && (
                                <span className="text-xs px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-bold">
                                  ({staff.nickname})
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-400 font-mono flex items-center gap-1">
                              <span>@{staff.username}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* ตำแหน่ง & สิทธิ์ */}
                      <td className="py-3.5 px-4">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold shadow-2xs">
                          <span className={`w-2 h-2 rounded-full ${role.badge}`} />
                          <span className={role.color.split(' ')[1]}>{role.label}</span>
                          <span className="text-xs text-slate-400 font-mono">({role.code})</span>
                        </div>
                      </td>

                      {/* เบอร์โทร */}
                      <td className="py-3.5 px-4 text-xs">
                        {staff.phone ? (
                          <a
                            href={`tel:${staff.phone}`}
                            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-indigo-600 font-medium transition"
                          >
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            <span>{staff.phone}</span>
                          </a>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>

                      {/* อีเมล */}
                      <td className="py-3.5 px-4 text-xs">
                        {staff.email ? (
                          <a
                            href={`mailto:${staff.email}`}
                            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-indigo-600 font-medium transition truncate max-w-[200px]"
                          >
                            <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{staff.email}</span>
                          </a>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>

                      {/* สถานะ */}
                      <td className="py-3.5 px-4 text-center">
                        {(() => {
                          const isSuspended = staff.is_banned_permanent || staff.is_active === false || (staff.banned_until && new Date(staff.banned_until) > new Date());
                          return (
                            <button
                              onClick={() => handleOpenSuspendModal(staff)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border transition cursor-pointer shadow-2xs ${
                                isSuspended
                                  ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              }`}
                              title="คลิกเพื่อจัดการระงับ/ปลดระงับผู้ใช้"
                            >
                              <span className={`w-2 h-2 rounded-full ${isSuspended ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500'}`} />
                              <span>{isSuspended ? (staff.is_banned_permanent ? 'ระงับถาวร' : 'ระงับการใช้งาน') : 'พร้อมทำงาน'}</span>
                            </button>
                          );
                        })()}
                      </td>

                      {/* จัดการ */}
                      <td className="py-3.5 px-5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStaff(staff);
                              setDetailModalTab('profile');
                              setIsDetailModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                            title="ดูประวัติและผลงาน"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(staff)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition cursor-pointer"
                            title="แก้ไขข้อมูลพนักงาน"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => promptDeleteStaff(staff)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer disabled:opacity-50"
                            title="ลบพนักงาน"
                            disabled={staffList.length <= 1}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      ) : (
      /* 4. Mobile Cards Grid */
      <div className="space-y-3">
        {filteredStaff.length === 0 ? (
          <div className="bg-white p-8 rounded-2xl border border-slate-100 text-center text-slate-400 text-sm">
            ไม่พบข้อมูลพนักงาน
          </div>
        ) : (
          filteredStaff.map((staff) => {
            const role = getRoleInfo(staff.role);
            return (
              <div
                key={staff.id || staff.username}
                className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <StaffAvatar
                      src={staff.avatar_url || staff.profile_image_url || staff.image}
                      name={staff.name}
                      nickname={staff.nickname}
                      username={staff.username}
                      className="w-12 h-12 text-base rounded-full ring-2 ring-slate-100"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">{staff.name || staff.username}</span>
                        {staff.nickname && (
                          <span className="text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-bold">
                            {staff.nickname}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
                          {staff.id || staff.staff_code}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-xs font-bold border ${role.color}`}>
                          {role.label}
                        </span>
                      </div>
                    </div>
                  </div>

                  {(() => {
                    const isSuspended = staff.is_banned_permanent || staff.is_active === false || (staff.banned_until && new Date(staff.banned_until) > new Date());
                    return (
                      <button
                        type="button"
                        onClick={() => handleOpenSuspendModal(staff)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border transition cursor-pointer ${
                          isSuspended
                            ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                        }`}
                        title="แตะเพื่อจัดการการระงับผู้ใช้"
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${isSuspended ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500'}`} />
                        <span>{isSuspended ? (staff.is_banned_permanent ? 'ระงับถาวร' : 'ถูกระงับ') : 'พร้อม'}</span>
                      </button>
                    );
                  })()}
                </div>

                {/* Contacts */}
                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-50">
                  {staff.phone ? (
                    <a
                      href={`tel:${staff.phone}`}
                      className="flex items-center gap-1.5 p-2 bg-slate-50 rounded-xl text-slate-700 font-bold"
                    >
                      <Phone className="w-3.5 h-3.5 text-indigo-500" />
                      <span className="truncate">{staff.phone}</span>
                    </a>
                  ) : (
                    <div className="p-2 bg-slate-50 rounded-xl text-slate-400 text-center">-</div>
                  )}

                  {staff.email ? (
                    <a
                      href={`mailto:${staff.email}`}
                      className="flex items-center gap-1.5 p-2 bg-slate-50 rounded-xl text-slate-700 font-bold truncate"
                    >
                      <Mail className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                      <span className="truncate">{staff.email}</span>
                    </a>
                  ) : (
                    <div className="p-2 bg-slate-50 rounded-xl text-slate-400 text-center">-</div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-50">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStaff(staff);
                      setDetailModalTab('profile');
                      setIsDetailModalOpen(true);
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>ดูรายละเอียด</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEditModal(staff)}
                    className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>แก้ไข</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => promptDeleteStaff(staff)}
                    disabled={staffList.length <= 1}
                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ลบ</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
      )}
        </>
      )}

      {/* 5. Create / Edit Staff Modal */}
      {modalCloseConfirmDialog}
      {isModalOpen && typeof document !== 'undefined' && document.body && createPortal((
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-md backdrop-animate-in"
          />

          <div
            role="dialog"
            aria-modal="true"
            className="bg-white w-full max-w-4xl rounded-2xl sm:rounded-3xl shadow-2xl relative z-10 overflow-hidden border border-slate-100 flex flex-col max-h-[92dvh] modal-animate-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header (Sticky) */}
            <div className="px-5 py-4 sm:px-8 sm:py-5 border-b border-slate-100 flex justify-between items-center bg-white sticky top-0 z-20 shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 sm:p-3 bg-indigo-50 text-indigo-600 rounded-xl sm:rounded-2xl shrink-0">
                  <Briefcase className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                <div>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                    <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                      {editingStaffId ? (isViewOnly ? 'รายละเอียดข้อมูลพนักงาน' : 'แก้ไขข้อมูลพนักงาน') : 'เพิ่มพนักงานใหม่'}
                    </h3>
                    {watchedStaffCode && (
                      <span className="bg-indigo-50 text-indigo-600 text-xs sm:text-xs px-2.5 py-0.5 sm:py-1 rounded-lg font-bold border border-indigo-100 w-fit">
                        {watchedStaffCode}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 font-medium">
                    {editingStaffId
                      ? (isViewOnly ? 'ล็อกป้องกันการแก้ไขโดยไม่ตั้งใจ กดปุ่มแก้ไขด้านล่างเพื่อปรับข้อมูล' : 'จัดการข้อมูลพนักงานและบัญชีผู้ใช้งาน')
                      : 'สร้างบัญชีพนักงานใหม่และกำหนดสิทธิ์เข้าใช้งานระบบ'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={requestCloseModal}
                aria-label="ปิดหน้าต่าง"
                className="p-2 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-xl transition-colors cursor-pointer active:scale-95"
              >
                <X className="w-5 h-5 sm:w-6 sm:h-6" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmit(onSubmitStaff)} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 sm:p-8 space-y-6 custom-scrollbar overscroll-contain">
                {/* Section 1: ข้อมูลพื้นฐาน & บัญชีเข้าสู่ระบบ */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-1 border-b border-slate-100">
                    <div className="w-2 h-2 rounded-full bg-indigo-600" />
                    <h4 className="text-sm font-bold text-slate-800 tracking-tight">
                      1. ข้อมูลพื้นฐาน &amp; บัญชีเข้าสู่ระบบ
                    </h4>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-5 sm:gap-6 items-center sm:items-start">
                    {/* Left Avatar Column */}
                    <div className="flex flex-col items-center gap-2 shrink-0">
                      <input
                        ref={avatarFileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={isViewOnly || isUploadingAvatar}
                        onChange={(e) => {
                          if (e.target.files?.[0]) {
                            handleUploadAvatarFile(e.target.files[0]);
                          }
                        }}
                      />
                      <div className="relative">
                        <div
                          onClick={() => {
                            if (!isViewOnly && !isUploadingAvatar) {
                              avatarFileInputRef.current?.click();
                            }
                          }}
                          title={!isViewOnly ? 'คลิกเพื่อเลือกรูปภาพจากเครื่อง' : 'รูปถ่ายพนักงาน'}
                          className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 border-dashed border-slate-200 bg-slate-50 relative flex items-center justify-center overflow-hidden shadow-inner transition ${
                            !isViewOnly && !isUploadingAvatar ? 'cursor-pointer hover:border-indigo-400 group' : ''
                          }`}
                        >
                          {(() => {
                            const resolvedSrc = processImageUrl(watchedAvatarUrl);
                            if (resolvedSrc && !avatarError) {
                              return (
                                <img
                                  src={resolvedSrc}
                                  alt="Avatar Preview"
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                  onError={() => setAvatarError(true)}
                                />
                              );
                            }
                            return <User className="w-10 h-10 text-slate-300" />;
                          })()}
                          {isUploadingAvatar && (
                            <div className="absolute inset-0 bg-indigo-950/60 backdrop-blur-xs flex items-center justify-center text-white z-20">
                              <Loader2 className="w-6 h-6 animate-spin" />
                            </div>
                          )}
                        </div>
                        {!isViewOnly && (
                          <button
                            type="button"
                            disabled={isUploadingAvatar}
                            onClick={() => avatarFileInputRef.current?.click()}
                            className="absolute bottom-0 right-0 p-2 bg-violet-600 hover:bg-violet-700 text-white rounded-full shadow-md transition-all active:scale-95 cursor-pointer z-10 disabled:opacity-50"
                            title="อัปโหลดรูปภาพจากเครื่อง"
                          >
                            <Camera className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <span className="text-xs text-slate-400 font-medium">
                        {!isViewOnly ? 'คลิกเพื่ออัปโหลดรูปภาพ' : 'รูปถ่ายพนักงาน'}
                      </span>
                    </div>

                    {/* Right Account Credentials Card */}
                    <div className="flex-1 w-full bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
                      <fieldset
                        disabled={isViewOnly}
                        className="block min-w-0 border-0 p-0 m-0 [&_input:disabled]:bg-slate-100 [&_input:disabled]:text-slate-500 [&_input:disabled]:cursor-not-allowed"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                              <span>รหัสพนักงาน (Staff Code)</span>
                              <span className="text-xs text-indigo-600 font-normal">รูปแบบ YY+PP+NNN</span>
                            </label>
                            <input
                              type="text"
                              {...register('staff_code')}
                              placeholder="เช่น 2611001"
                              className="w-full h-[46px] px-4 py-3 bg-white border border-slate-200 rounded-xl text-base font-bold font-mono text-indigo-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
                            />
                            {errors.staff_code && (
                              <p className="text-xs text-rose-600 font-bold mt-1">{errors.staff_code.message}</p>
                            )}
                          </div>

                          <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1.5">
                              ชื่อผู้ใช้ (Username) *
                            </label>
                            <input
                              type="text"
                              {...register('username')}
                              placeholder="เช่น aom, dream, staff01"
                              className={`w-full h-[46px] px-4 py-3 bg-white border rounded-xl text-base font-medium text-slate-800 focus:outline-none focus:ring-2 transition ${
                                errors.username ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500' : 'border-slate-200 focus:ring-indigo-500/20 focus:border-indigo-500'
                              }`}
                            />
                            {errors.username && (
                              <p className="text-xs text-rose-600 font-bold mt-1">{errors.username.message}</p>
                            )}
                          </div>
                        </div>
                      </fieldset>

                      {/* รหัสผ่านและการเข้าสู่ระบบ (Privacy-First One-Time Link Workflow) */}
                      <div className="pt-1">
                        {editingStaffId ? (
                          <div className="p-3.5 sm:p-4 bg-white border border-slate-200/90 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-2.5">
                              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg shrink-0 mt-0.5">
                                <Lock className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="text-sm font-bold text-slate-800">
                                  รหัสผ่านถูกซ่อนเพื่อความเป็นส่วนตัว
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  พนักงานเป็นผู้ตั้งรหัสผ่านเองผ่านลิงก์ชั่วคราว (แอดมินจะไม่เห็นรหัสผ่าน)
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={isGeneratingResetLink}
                              onClick={() => handleGenerateResetLink()}
                              className="px-4 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 shrink-0 cursor-pointer active:scale-95 disabled:opacity-50"
                            >
                              {isGeneratingResetLink ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <KeyRound className="w-4 h-4" />
                              )}
                              <span>เปลี่ยนรหัสผ่าน (สร้างลิงก์ 15 นาที)</span>
                            </button>
                          </div>
                        ) : (
                          <div className="p-3.5 sm:p-4 bg-indigo-50/70 border border-indigo-100 rounded-xl flex items-start gap-2.5">
                            <div className="p-2 bg-white text-indigo-600 rounded-lg border border-indigo-100 shrink-0 mt-0.5">
                              <KeyRound className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="text-sm font-bold text-indigo-950">
                                พนักงานตั้งรหัสผ่านด้วยตนเอง
                              </div>
                              <p className="text-xs text-indigo-700/90 mt-0.5 leading-relaxed">
                                เมื่อกดบันทึกพนักงานใหม่ ระบบจะสร้างลิงก์ + QR Code (อายุ 15 นาที) ให้ส่งต่อให้พนักงานตั้งรหัสผ่านเองทันที โดยที่แอดมินไม่ทราบรหัสผ่าน
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <fieldset
                  disabled={isViewOnly}
                  className="block min-w-0 border-0 p-0 m-0 space-y-6 [&_input:disabled]:bg-slate-100 [&_input:disabled]:text-slate-500 [&_input:disabled]:cursor-not-allowed [&_select:disabled]:bg-slate-100 [&_select:disabled]:text-slate-500 [&_select:disabled]:cursor-not-allowed"
                >

                  {/* Section 2: ข้อมูลส่วนตัว & สิทธิ์การใช้งาน */}
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 pb-1 border-b border-slate-100 pt-2">
                      <div className="w-2 h-2 rounded-full bg-indigo-600" />
                      <h4 className="text-sm font-bold text-slate-800 tracking-tight">
                        2. ข้อมูลส่วนตัว &amp; สิทธิ์การใช้งาน
                      </h4>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-sm font-bold text-slate-700 mb-1.5">
                          ชื่อ-นามสกุลจริง
                        </label>
                        <input
                          type="text"
                          {...register('name')}
                          placeholder="เช่น อมรรัตน์ สดใส"
                          className="w-full h-[46px] px-4 py-3 bg-white border border-slate-200 rounded-xl text-base font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
                        />
                        {errors.name && (
                          <p className="text-xs text-rose-600 font-bold mt-1">{errors.name.message}</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1.5">
                          ชื่อเล่น
                        </label>
                        <input
                          type="text"
                          {...register('nickname')}
                          placeholder="เช่น ออม, ดรีม"
                          className="w-full h-[46px] px-4 py-3 bg-white border border-slate-200 rounded-xl text-base font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
                        />
                        {errors.nickname && (
                          <p className="text-xs text-rose-600 font-bold mt-1">{errors.nickname.message}</p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1.5">
                          ตำแหน่ง &amp; สิทธิ์การใช้งาน *
                        </label>
                        <Controller
                          name="role"
                          control={control}
                          render={({ field }) => (
                            <StatusDropdown
                              value={field.value || 'technician'}
                              disabled={isViewOnly}
                              options={activeRoleDefinitions.map(r => ({
                                value: r.name,
                                label: `${r.label} (${r.code})`,
                                color: 'bg-white text-slate-800 border-slate-200'
                              }))}
                              showDot={false}
                              onChange={(val) => {
                                field.onChange(val);
                                handleRoleChange(val);
                              }}
                              ariaLabel="ตำแหน่ง &amp; สิทธิ์การใช้งาน"
                              className="h-[46px] !text-base"
                            />
                          )}
                        />
                        {errors.role && (
                          <p className="text-xs text-rose-600 font-bold mt-1">{errors.role.message}</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <Calendar className="w-4 h-4 text-indigo-500" />
                            <span>วันเดือนปีเกิด (พ.ศ.)</span>
                          </span>
                          <span className="text-xs text-slate-500 font-medium">ปฏิทินไทย</span>
                        </label>
                        <Controller
                          control={control}
                          name="birth_date"
                          render={({ field }) => (
                            <ModernDateTimePicker
                              value={field.value}
                              onChange={field.onChange}
                              disabled={isViewOnly}
                              placeholder="เลือกวันเดือนปีเกิด"
                              hasTime={false}
                              className="h-[46px]"
                            />
                          )}
                        />
                        {errors.birth_date && (
                          <p className="text-xs text-rose-600 font-bold mt-1">{errors.birth_date.message}</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                          <span>เลขประจำตัวประชาชน</span>
                          <span className="text-xs text-slate-500 font-medium">13 หลัก</span>
                        </label>
                        <input
                          type="text"
                          maxLength={17}
                          {...register('citizen_id')}
                          placeholder="x-xxxx-xxxxx-xx-x"
                          className="w-full h-[46px] px-4 py-3 bg-white border border-slate-200 rounded-xl text-base font-bold font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
                        />
                        {errors.citizen_id && (
                          <p className="text-xs text-rose-600 font-bold mt-1">{errors.citizen_id.message}</p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <Wallet className="w-4 h-4 text-emerald-600" />
                            <span>เรทค่าจ้างเหมาวัน (บาท/วัน)</span>
                          </span>
                          <span className="text-xs text-slate-400 font-medium">0 = ไม่ระบุ</span>
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          {...register('default_daily_wage')}
                          placeholder="เช่น 500"
                          className={`w-full h-[46px] px-4 py-3 bg-white border rounded-xl text-base font-bold text-slate-800 focus:outline-none focus:ring-2 transition ${
                            errors.default_daily_wage
                              ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500'
                              : 'border-slate-200 focus:ring-indigo-500/20 focus:border-indigo-500'
                          }`}
                        />
                        {errors.default_daily_wage && (
                          <p className="text-xs text-rose-600 font-bold mt-1">{errors.default_daily_wage.message}</p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Section 3: ข้อมูลติดต่อ & ที่อยู่ */}
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 pb-1 border-b border-slate-100 pt-2">
                      <div className="w-2 h-2 rounded-full bg-indigo-600" />
                      <h4 className="text-sm font-bold text-slate-800 tracking-tight">
                        3. ข้อมูลติดต่อ &amp; ที่อยู่
                      </h4>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1.5">
                          เบอร์โทรศัพท์ติดต่อ
                        </label>
                        <input
                          type="tel"
                          {...register('phone')}
                          placeholder="เช่น 081-234-5678"
                          className={`w-full h-[46px] px-4 py-3 bg-white border rounded-xl text-base font-medium text-slate-800 focus:outline-none focus:ring-2 transition ${
                            errors.phone ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500' : 'border-slate-200 focus:ring-indigo-500/20 focus:border-indigo-500'
                          }`}
                        />
                        {errors.phone && (
                          <p className="text-xs text-rose-600 font-bold mt-1">{errors.phone.message}</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1.5">
                          อีเมล
                        </label>
                        <input
                          type="email"
                          {...register('email')}
                          placeholder="เช่น staff@flower2u.com"
                          className={`w-full h-[46px] px-4 py-3 bg-white border rounded-xl text-base font-medium text-slate-800 focus:outline-none focus:ring-2 transition ${
                            errors.email ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500' : 'border-slate-200 focus:ring-indigo-500/20 focus:border-indigo-500'
                          }`}
                        />
                        {errors.email && (
                          <p className="text-xs text-rose-600 font-bold mt-1">{errors.email.message}</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1.5">
                          ผู้ติดต่อฉุกเฉิน (ชื่อ &amp; เบอร์โทร)
                        </label>
                        <input
                          type="text"
                          {...register('emergency_contact')}
                          placeholder="เช่น คุณแม่ 089-999-9999"
                          className="w-full h-[46px] px-4 py-3 bg-white border border-slate-200 rounded-xl text-base font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
                        />
                        {errors.emergency_contact && (
                          <p className="text-xs text-rose-600 font-bold mt-1">{errors.emergency_contact.message}</p>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-1.5">
                        ที่อยู่ปัจจุบัน / ที่อยู่ตามบัตร
                      </label>
                      <input
                        type="text"
                        {...register('address')}
                        placeholder="เช่น 123/45 แขวง... เขต... กทม."
                        className="w-full h-[46px] px-4 py-3 bg-white border border-slate-200 rounded-xl text-base font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
                      />
                      {errors.address && (
                        <p className="text-xs text-rose-600 font-bold mt-1">{errors.address.message}</p>
                      )}
                    </div>
                  </div>
                </fieldset>

                {/* Section 4: สถานะบัญชี & ความปลอดภัย */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-1 border-b border-slate-100 pt-2">
                    <div className="w-2 h-2 rounded-full bg-indigo-600" />
                    <h4 className="text-sm font-bold text-slate-800 tracking-tight">
                      4. สถานะบัญชี &amp; ความปลอดภัย
                    </h4>
                  </div>

                  {/* Suspension Banner if Staff is Banned */}
                  {editingStaffId && (editingStaffExtra.is_banned_permanent || (editingStaffExtra.banned_until && new Date(editingStaffExtra.banned_until) > new Date())) && (
                    <div className="p-4 bg-rose-50/90 border border-rose-200 rounded-2xl text-xs sm:text-sm text-rose-800 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold text-rose-900 text-sm">
                            {editingStaffExtra.is_banned_permanent ? 'บัญชีพนักงานนี้ถูกระงับการใช้งานถาวร' : 'บัญชีพนักงานนี้ถูกระงับการใช้งานชั่วคราว'}
                          </div>
                          {editingStaffExtra.banned_until && !editingStaffExtra.is_banned_permanent && (
                            <div className="text-xs text-rose-700 mt-1">
                              สิ้นสุดการระงับ: {new Date(editingStaffExtra.banned_until).toLocaleString('th-TH')}
                            </div>
                          )}
                          {editingStaffExtra.ban_reason && (
                            <div className="text-xs text-rose-600 mt-1">
                              เหตุผล: {editingStaffExtra.ban_reason}
                            </div>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const target = staffList.find(s => s.id === editingStaffId || s.username === editingStaffId || s.staff_code === editingStaffId);
                          if (target) handleOpenSuspendModal(target);
                        }}
                        className="px-3.5 py-1.5 bg-white hover:bg-rose-100 text-rose-700 border border-rose-300 rounded-xl font-bold text-xs shrink-0 transition cursor-pointer shadow-xs"
                      >
                        จัดการ / ปลดระงับ
                      </button>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-slate-50/80 border border-slate-200/80 rounded-2xl">
                    <fieldset
                      disabled={isViewOnly}
                      className="min-w-0 border-0 p-0 m-0"
                    >
                      <label className={`flex items-center gap-3 select-none ${isViewOnly ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}>
                        <input
                          type="checkbox"
                          {...register('is_active')}
                          className="w-5 h-5 text-indigo-600 rounded-lg focus:ring-indigo-500 disabled:cursor-not-allowed cursor-pointer"
                        />
                        <div>
                          <span className="text-sm font-bold text-slate-800 block">
                            เปิดใช้งานสถานะพนักงาน (Active)
                          </span>
                          <span className="text-xs text-slate-500 block">
                            พนักงานสามารถเข้าสู่ระบบและพร้อมรับมอบหมายงานตามหน้าที่
                          </span>
                        </div>
                      </label>
                    </fieldset>

                    {editingStaffId && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = staffList.find(s => s.id === editingStaffId || s.username === editingStaffId || s.staff_code === editingStaffId);
                          if (target) handleOpenSuspendModal(target);
                        }}
                        className={`whitespace-nowrap px-4 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition cursor-pointer shadow-xs self-start sm:self-auto ${
                          editingStaffExtra.is_banned_permanent || (editingStaffExtra.banned_until && new Date(editingStaffExtra.banned_until) > new Date())
                            ? 'bg-rose-100 text-rose-800 border border-rose-200 hover:bg-rose-200'
                            : 'bg-amber-100 text-amber-800 border border-amber-200 hover:bg-amber-200'
                        }`}
                        title="คลิกเพื่อตั้งเวลาแบน / เตะออกจากระบบ"
                      >
                        <ShieldAlert className="w-4 h-4 text-rose-600" />
                        <span>
                          {editingStaffExtra.is_banned_permanent || (editingStaffExtra.banned_until && new Date(editingStaffExtra.banned_until) > new Date())
                            ? 'จัดการการระงับผู้ใช้'
                            : 'ระงับผู้ใช้ (เตะทันที)'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-4 py-3 sm:px-6 sm:py-3.5 border-t border-slate-100 bg-white flex items-center sm:justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={requestCloseModal}
                  className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer"
                >
                  {isViewOnly ? 'ปิด' : 'ยกเลิก'}
                </button>
                {isViewOnly ? (
                  <button
                    key="staff-edit-unlock-btn"
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsViewOnly(false);
                    }}
                    className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <Edit className="w-4 h-4 shrink-0" />
                    <span>แก้ไข</span>
                  </button>
                ) : (
                  <button
                    key="staff-save-submit-btn"
                    type="submit"
                    disabled={isSaving || isUploadingAvatar}
                    className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white border border-transparent shadow-sm text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {(isSaving || isUploadingAvatar) ? (
                      <span className="w-4 h-4 shrink-0 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <Check className="w-4 h-4 shrink-0" />
                    )}
                    {isUploadingAvatar ? (
                      <span>กำลังอัปโหลดรูป...</span>
                    ) : isSaving ? (
                      <span>กำลังบันทึก...</span>
                    ) : (
                      <>
                        <span className="sm:hidden">บันทึก</span>
                        <span className="hidden sm:inline">{editingStaffId ? 'บันทึกการแก้ไข' : 'สร้างบัญชีพนักงาน'}</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      ), document.body)}

      {/* 6. Staff Detail Dossier Modal */}
      {isDetailModalOpen && selectedStaff && (() => {
        const roleInfo = getRoleInfo(selectedStaff.role);
        const staffPerms = resolveRolePermissions(
          { role: selectedStaff.role, allowedPages: selectedStaff.allowed_pages },
          customRoles
        );
        const isSuspended =
          selectedStaff.is_banned_permanent ||
          selectedStaff.is_active === false ||
          (selectedStaff.banned_until && new Date(selectedStaff.banned_until) > new Date());
        const staffCodeDisplay = selectedStaff.id || selectedStaff.staff_code || '-';

        // Compute age cleanly when birth_date is provided
        let ageLabel = '';
        if (selectedStaff.birth_date) {
          const birth = new Date(selectedStaff.birth_date);
          if (!Number.isNaN(birth.getTime())) {
            const today = new Date();
            let age = today.getFullYear() - birth.getFullYear();
            const m = today.getMonth() - birth.getMonth();
            if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age -= 1;
            if (age >= 0 && age < 120) ageLabel = ` (${age} ปี)`;
          }
        }

        const actionBadges = [
          { label: 'แก้ไขราคา & ต้นทุน', enabled: staffPerms.canEditPricing },
          { label: 'ลบโปรเจกต์งาน', enabled: staffPerms.canDeleteProject },
          { label: 'เบิก-ยืมอุปกรณ์', enabled: staffPerms.canBorrowTools },
          { label: 'จัดการพนักงาน & สิทธิ์', enabled: staffPerms.canManageUsers },
          { label: 'จัดการคลังธนบัตร', enabled: staffPerms.canManageCash }
        ];

        const activeDetailTab = viewerPerms.canManageCash ? detailModalTab : 'profile';

        return typeof document !== 'undefined' && document.body ? createPortal((
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4">
            {/* Backdrop */}
            <div
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-md backdrop-animate-in"
              onClick={() => setIsDetailModalOpen(false)}
            />

            <div
              role="dialog"
              aria-modal="true"
              className={`bg-white w-full ${
                activeDetailTab === 'payroll' ? 'max-w-3xl' : 'max-w-2xl'
              } rounded-2xl sm:rounded-3xl shadow-2xl relative z-10 overflow-hidden border border-slate-100 flex flex-col max-h-[90dvh] modal-animate-in transition-[max-width] duration-200`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header (Sticky) */}
              <div className="px-5 py-4 sm:px-8 sm:py-6 border-b border-slate-100 flex justify-between items-center bg-white sticky top-0 z-20 shrink-0">
                <div className="flex items-center gap-3.5 min-w-0">
                  <StaffAvatar
                    src={selectedStaff.avatar_url || selectedStaff.profile_image_url || selectedStaff.image}
                    name={selectedStaff.name}
                    nickname={selectedStaff.nickname}
                    username={selectedStaff.username}
                    className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border border-indigo-100 text-lg sm:text-xl shrink-0"
                    fallbackClassName="bg-indigo-50 text-indigo-700 font-black"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate">
                        {selectedStaff.name || selectedStaff.username}
                      </h3>
                      {selectedStaff.nickname && (
                        <span className="bg-indigo-50 text-indigo-600 text-xs px-2.5 py-0.5 rounded-lg font-bold border border-indigo-100 w-fit">
                          {selectedStaff.nickname}
                        </span>
                      )}
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-bold border ${
                          isSuspended
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {isSuspended ? 'ถูกระงับ' : 'พร้อมทำงาน'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 font-medium flex flex-wrap items-center gap-2 mt-1">
                      <button
                        type="button"
                        onClick={() => handleCopyCode(staffCodeDisplay)}
                        className="inline-flex items-center gap-1 font-mono font-bold text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100 px-2 py-0.5 rounded-md transition cursor-pointer"
                        title="คัดลอกรหัสพนักงาน"
                      >
                        <span>{staffCodeDisplay}</span>
                        {copiedCode === staffCodeDisplay ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3 text-indigo-400" />
                        )}
                      </button>
                      <span>•</span>
                      <span>@{selectedStaff.username}</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDetailModalOpen(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="p-2 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-xl transition-colors active:scale-95 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5 sm:w-6 sm:h-6" />
                </button>
              </div>

              {/* 2-Tab Navigation Bar (Shown strictly for Finance/Admin with canManageCash) */}
              {viewerPerms.canManageCash && (
                <div className="px-5 py-2.5 sm:px-8 border-b border-slate-100 bg-slate-50/70 shrink-0">
                  <div
                    role="tablist"
                    aria-label="หมวดหมู่ข้อมูลพนักงาน"
                    className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-200/70 border border-slate-200/80"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeDetailTab === 'profile'}
                      onClick={() => setDetailModalTab('profile')}
                      className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                        activeDetailTab === 'profile'
                          ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-slate-200/60'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>👤 ข้อมูลพนักงาน</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeDetailTab === 'payroll'}
                      onClick={() => setDetailModalTab('payroll')}
                      className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                        activeDetailTab === 'payroll'
                          ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-slate-200/60'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>💼 ประวัติงาน &amp; ค่าจ้าง</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Content (Scrollable) */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-8 custom-scrollbar space-y-6 overscroll-contain">
                {activeDetailTab === 'profile' ? (
                  <>
                {/* 1. ตำแหน่ง & สิทธิ์การใช้งาน */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-extrabold text-slate-500 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                    1. ตำแหน่ง & สิทธิ์การใช้งาน
                  </h4>
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-xs font-bold text-slate-400 block">ตำแหน่งปัจจุบัน</span>
                        <span className="text-base font-black text-slate-800">{roleInfo.label}</span>
                        {roleInfo.desc && (
                          <p className="text-xs text-slate-500 mt-0.5">{roleInfo.desc}</p>
                        )}
                      </div>
                      <span className={`px-3 py-1 rounded-xl text-xs font-black border shrink-0 ${roleInfo.color}`}>
                        รหัส {roleInfo.code}
                      </span>
                    </div>

                    <div className="pt-2.5 border-t border-slate-200/70">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-slate-500">สิทธิ์การทำรายการพิเศษ</span>
                        <span className="text-xs font-bold text-indigo-600">
                          {staffPerms.isAdmin
                            ? 'เข้าถึงได้ทุกหน้า (Admin)'
                            : `เข้าถึงได้ ${staffPerms.allowedPages.length} หน้า`}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {actionBadges.map((b) => (
                          <span
                            key={b.label}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                              b.enabled
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-white text-slate-400 border-slate-200 line-through decoration-slate-300'
                            }`}
                          >
                            {b.enabled ? (
                              <Check className="w-3 h-3 text-indigo-600" />
                            ) : (
                              <Lock className="w-3 h-3 text-slate-300" />
                            )}
                            {b.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. ข้อมูลส่วนตัว (แสดงครบทุกช่องเหมือนหน้าแก้ไข) */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-extrabold text-slate-500 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                    2. ข้อมูลส่วนตัว
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <span className="text-xs font-bold text-slate-500 block">ชื่อ-นามสกุลจริง</span>
                      <span className="text-sm font-bold text-slate-800 mt-0.5 block">
                        {selectedStaff.name || <span className="text-slate-400 font-normal">ยังไม่ระบุ</span>}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <span className="text-xs font-bold text-slate-500 block">ชื่อเล่น</span>
                      <span className="text-sm font-bold text-slate-800 mt-0.5 block">
                        {selectedStaff.nickname || <span className="text-slate-400 font-normal">ยังไม่ระบุ</span>}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-amber-500" />
                        วันเดือนปีเกิด (พ.ศ.)
                      </span>
                      <span className="text-sm font-bold text-slate-800 mt-0.5 block">
                        {selectedStaff.birth_date ? (
                          `${formatDate(selectedStaff.birth_date, 'full')}${ageLabel}`
                        ) : (
                          <span className="text-slate-400 font-normal">ยังไม่ระบุ</span>
                        )}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <span className="text-xs font-bold text-slate-500 block">เลขประจำตัวประชาชน (13 หลัก)</span>
                      <span className="text-sm font-mono font-bold text-slate-800 mt-0.5 block">
                        {selectedStaff.citizen_id || (
                          <span className="text-slate-400 font-sans font-normal">ยังไม่ระบุ</span>
                        )}
                      </span>
                    </div>
                    {viewerPerms.canManageCash && (
                      <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-100 sm:col-span-2">
                        <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                          <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                          เรทค่าจ้างรายวัน (มาตรฐาน)
                        </span>
                        <span className="text-sm font-black text-emerald-900 mt-0.5 block tabular-nums">
                          {Number(selectedStaff.default_daily_wage) > 0 ? (
                            `฿${Number(selectedStaff.default_daily_wage).toLocaleString()} / วัน`
                          ) : (
                            <span className="text-slate-400 font-normal">ยังไม่ระบุ</span>
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. ข้อมูลติดต่อ & ที่อยู่ */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-extrabold text-slate-500 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                    3. ข้อมูลติดต่อ & ที่อยู่
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-indigo-500" />
                        เบอร์โทรศัพท์ติดต่อ
                      </span>
                      <div className="text-sm font-bold mt-0.5">
                        {selectedStaff.phone ? (
                          <a href={`tel:${selectedStaff.phone}`} className="text-indigo-600 hover:underline">
                            {selectedStaff.phone}
                          </a>
                        ) : (
                          <span className="text-slate-400 font-normal">ยังไม่ระบุ</span>
                        )}
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5 text-purple-500" />
                        อีเมล
                      </span>
                      <div className="text-sm font-bold mt-0.5 truncate">
                        {selectedStaff.email ? (
                          <a href={`mailto:${selectedStaff.email}`} className="text-indigo-600 hover:underline">
                            {selectedStaff.email}
                          </a>
                        ) : (
                          <span className="text-slate-400 font-normal">ยังไม่ระบุ</span>
                        )}
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 sm:col-span-2">
                      <span className="text-xs font-bold text-slate-500 block">ผู้ติดต่อฉุกเฉิน (ชื่อ & เบอร์โทร)</span>
                      <span className="text-sm font-bold text-slate-800 mt-0.5 block">
                        {selectedStaff.emergency_contact || (
                          <span className="text-slate-400 font-normal">ยังไม่ระบุ</span>
                        )}
                      </span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 sm:col-span-2">
                      <span className="text-xs font-bold text-slate-500 block">ที่อยู่ปัจจุบัน / ที่อยู่ตามบัตร</span>
                      <span className="text-sm font-medium text-slate-700 mt-0.5 block leading-relaxed">
                        {selectedStaff.address || (
                          <span className="text-slate-400 font-normal">ยังไม่ระบุ</span>
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 4. สถานะบัญชี & ความปลอดภัย */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-extrabold text-slate-500 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                    4. สถานะบัญชี & ความปลอดภัย
                  </h4>
                  <div
                    className={`p-4 rounded-2xl border space-y-2.5 ${
                      isSuspended
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-slate-50 border-slate-100'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                      <div className="flex items-center gap-2">
                        {isSuspended ? (
                          <ShieldAlert className="w-4 h-4 text-rose-600" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        )}
                        <span className={isSuspended ? 'text-rose-700 font-black' : 'text-emerald-700'}>
                          {isSuspended
                            ? selectedStaff.is_banned_permanent
                              ? 'ระงับการใช้งานถาวร'
                              : 'ถูกระงับการใช้งานชั่วคราว'
                            : 'เปิดใช้งานปกติ (พร้อมปฏิบัติงาน)'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleGenerateResetLink(selectedStaff)}
                          disabled={isGeneratingResetLink}
                          className="px-3 py-1.5 bg-white hover:bg-indigo-50 text-indigo-600 border border-indigo-200 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>ส่งลิงก์ตั้งรหัสใหม่</span>
                        </button>
                        {isSuspended && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsDetailModalOpen(false);
                              handleOpenSuspendModal(selectedStaff);
                            }}
                            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                          >
                            จัดการการระงับ
                          </button>
                        )}
                      </div>
                    </div>

                    {isSuspended && (selectedStaff.ban_reason || selectedStaff.banned_until) && (
                      <div className="pt-2 border-t border-rose-200/70 text-xs text-rose-700 space-y-1">
                        {selectedStaff.ban_reason && (
                          <p>
                            <span className="font-bold">เหตุผล:</span> {selectedStaff.ban_reason}
                          </p>
                        )}
                        {selectedStaff.banned_until && !selectedStaff.is_banned_permanent && (
                          <p>
                            <span className="font-bold">ระงับถึง:</span>{' '}
                            {formatDate(selectedStaff.banned_until, 'full')}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                  </>
                ) : viewerPerms.canManageCash && dossierStatement ? (
                  /* Tab 2: ประวัติงาน & สรุปค่าจ้าง (เรียงตามวันที่) — STRICT Finance/Admin RBAC */
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-extrabold text-slate-500 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                        ประวัติงาน &amp; สรุปค่าจ้าง (เรียงตามวันที่)
                      </h4>
                      <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-100">
                        {dossierDateRange.periodLabel}
                      </span>
                    </div>

                    <div className="p-4 sm:p-5 bg-slate-50 rounded-2xl border border-slate-100 space-y-4">
                      {/* Date / Period Filter Pills */}
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            { id: 'this_month', label: 'เดือนนี้' },
                            { id: 'last_month', label: 'เดือนที่แล้ว' },
                            { id: 'custom', label: 'เลือกช่วงวันที่' },
                            { id: 'all', label: 'ทั้งหมด' }
                          ].map((pill) => {
                            const isActivePill = dossierPeriodMode === pill.id;
                            return (
                              <button
                                key={pill.id}
                                type="button"
                                onClick={() => setDossierPeriodMode(pill.id)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${
                                  isActivePill
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:text-indigo-600'
                                }`}
                              >
                                {pill.label}
                              </button>
                            );
                          })}
                        </div>

                        {dossierPeriodMode === 'custom' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 bg-white rounded-xl border border-slate-200/80">
                            <div>
                              <label className="block text-xs font-bold text-slate-500 mb-1">
                                ตั้งแต่วันที่
                              </label>
                              <ModernDateTimePicker
                                value={dossierCustomStart}
                                onChange={(e) => setDossierCustomStart(extractPickerDateStr(e))}
                                placeholder="เลือกวันเริ่มต้น"
                                hasTime={false}
                                compact
                                className="h-9"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-500 mb-1">
                                ถึงวันที่
                              </label>
                              <ModernDateTimePicker
                                value={dossierCustomEnd}
                                onChange={(e) => setDossierCustomEnd(extractPickerDateStr(e))}
                                placeholder="เลือกวันสิ้นสุด"
                                hasTime={false}
                                minDate={dossierCustomStart || undefined}
                                compact
                                className="h-9"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Summary Grid (4 compact cards) */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {/* 1. เหมาทั้งวัน */}
                        <div className="p-3 bg-white rounded-xl border border-slate-200/80 flex flex-col justify-between">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-slate-500">เหมาทั้งวัน</span>
                            <span className="text-xs font-extrabold px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 tabular-nums">
                              {dossierStatement.dailyCount} วัน
                            </span>
                          </div>
                          <span className="text-sm sm:text-base font-black text-slate-800 mt-1.5 block tabular-nums">
                            ฿{dossierStatement.dailyTotal.toLocaleString()}
                          </span>
                        </div>

                        {/* 2. รายโปรเจกต์ */}
                        <div className="p-3 bg-white rounded-xl border border-slate-200/80 flex flex-col justify-between">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-slate-500">รายโปรเจกต์</span>
                            <span className="text-xs font-extrabold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 tabular-nums">
                              {dossierStatement.projectCount} งาน
                            </span>
                          </div>
                          <span className="text-sm sm:text-base font-black text-slate-800 mt-1.5 block tabular-nums">
                            ฿{dossierStatement.projectTotal.toLocaleString()}
                          </span>
                          {(dossierStatement.workAssignmentCount || 0) > 0 && (
                            <span className="mt-1 inline-block w-fit text-xs font-extrabold px-1.5 py-0.5 rounded-md border bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 tabular-nums">
                              ชิ้นงาน {dossierStatement.workAssignmentCount} งาน · ฿{(dossierStatement.workAssignmentTotal || 0).toLocaleString()}
                            </span>
                          )}
                        </div>

                        {/* 3. จ่าย/เบิกแล้ว */}
                        <div className="p-3 bg-white rounded-xl border border-slate-200/80 flex flex-col justify-between">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-slate-500">จ่าย/เบิกแล้ว</span>
                          </div>
                          <span className="text-sm sm:text-base font-black text-slate-700 mt-1.5 block tabular-nums">
                            -฿
                            {(
                              dossierStatement.paidDirectlyTotal +
                              dossierStatement.advanceTotal +
                              dossierStatement.settlementTotal
                            ).toLocaleString()}
                          </span>
                          {dossierStatement.priorCarryOver !== 0 && (
                            <span
                              className={`mt-1 inline-block w-fit text-xs font-extrabold px-1.5 py-0.5 rounded-md border tabular-nums ${
                                dossierStatement.priorCarryOver > 0
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-violet-50 text-violet-700 border-violet-200'
                              }`}
                            >
                              ยกมาจากงวดก่อน{' '}
                              {dossierStatement.priorCarryOver > 0
                                ? `+฿${dossierStatement.priorCarryOver.toLocaleString()}`
                                : `-฿${Math.abs(dossierStatement.priorCarryOver).toLocaleString()}`}
                            </span>
                          )}
                        </div>

                        {/* 4. คงเหลือค้างโอน */}
                        <div
                          className={`p-3 rounded-xl border flex flex-col justify-between ${
                            dossierStatement.closingBalance < 0
                              ? 'bg-violet-50 border-violet-200'
                              : dossierStatement.closingBalance > 0
                                ? 'bg-amber-50/80 border-amber-200'
                                : 'bg-emerald-50/70 border-emerald-200'
                          }`}
                        >
                          <span
                            className={`text-xs font-bold ${
                              dossierStatement.closingBalance < 0
                                ? 'text-violet-700'
                                : dossierStatement.closingBalance > 0
                                  ? 'text-amber-800'
                                  : 'text-emerald-700'
                            }`}
                          >
                            คงเหลือค้างโอน
                          </span>
                          {dossierStatement.closingBalance < 0 ? (
                            <span className="text-xs sm:text-sm font-black text-violet-700 mt-1.5 block leading-snug">
                              เบิกเกิน -฿{Math.abs(dossierStatement.closingBalance).toLocaleString()} (ยกไปหักต่อ)
                            </span>
                          ) : (
                            <span
                              className={`text-sm sm:text-base font-black mt-1.5 block ${
                                dossierStatement.closingBalance > 0 ? 'text-amber-800' : 'text-emerald-700'
                              }`}
                            >
                              ฿{dossierStatement.closingBalance.toLocaleString()}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Quick Mini-Actions */}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveQuickAction((prev) => (prev === 'daily' ? null : 'daily'))
                          }
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            activeQuickAction === 'daily'
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                              : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
                          }`}
                        >
                          + ลงค่าจ้างรายวัน
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setActiveQuickAction((prev) => (prev === 'advance' ? null : 'advance'))
                          }
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            activeQuickAction === 'advance'
                              ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                              : 'bg-white text-violet-700 border-violet-200 hover:bg-violet-50'
                          }`}
                        >
                          💸 บันทึกเบิกล่วงหน้า
                        </button>

                        <button
                          type="button"
                          onClick={handleCopyLineSummary}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 transition cursor-pointer"
                        >
                          📋 คัดลอกสรุป LINE
                        </button>

                        {dossierStatement.closingBalance > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setActiveQuickAction((prev) => (prev === 'settle' ? null : 'settle'))
                            }
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                              activeQuickAction === 'settle'
                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                            }`}
                          >
                            ✅ โอนเคลียร์ยอด
                          </button>
                        )}
                      </div>

                      {/* Inline Quick Form: + ลงค่าจ้างรายวัน */}
                      {activeQuickAction === 'daily' && (
                        <form
                          onSubmit={handleSubmitDailyWage}
                          className="p-3.5 bg-white rounded-xl border border-indigo-200 space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-extrabold text-indigo-800">
                              ลงค่าจ้างเหมาทั้งวัน
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveQuickAction(null)}
                              className="text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-xs font-bold text-slate-600 mb-1">
                                วันที่ทำงาน *
                              </label>
                              <ModernDateTimePicker
                                value={dailyWageForm.date}
                                onChange={(e) =>
                                  setDailyWageForm((prev) => ({
                                    ...prev,
                                    date: extractPickerDateStr(e)
                                  }))
                                }
                                placeholder="เลือกวันที่"
                                hasTime={false}
                                compact
                                className="h-9"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-600 mb-1">
                                จำนวนเงินค่าจ้าง (บาท) *
                              </label>
                              <input
                                type="number"
                                min="1"
                                step="any"
                                value={dailyWageForm.amount}
                                onChange={(e) =>
                                  setDailyWageForm((prev) => ({ ...prev, amount: e.target.value }))
                                }
                                placeholder="เช่น 500"
                                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                            <div>
                              <label className="block text-xs font-bold text-slate-600 mb-1">
                                หมายเหตุ / รายละเอียดงาน
                              </label>
                              <input
                                type="text"
                                value={dailyWageForm.note}
                                onChange={(e) =>
                                  setDailyWageForm((prev) => ({ ...prev, note: e.target.value }))
                                }
                                placeholder="เช่น เตรียมดอกไม้หน้าร้าน"
                                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                              />
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setDailyWageForm((prev) => ({
                                  ...prev,
                                  paidImmediately: !prev.paidImmediately
                                }))
                              }
                              className={`h-9 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                dailyWageForm.paidImmediately
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              <span>
                                {dailyWageForm.paidImmediately
                                  ? '✅ จ่ายเงินสด/โอนทันทีแล้ว'
                                  : '⏳ รอจ่ายรวมปลายงวด'}
                              </span>
                            </button>
                          </div>

                          {dailyOverlapWarning.hasOverlap && (
                            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-start gap-2">
                              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                              <span>{dailyOverlapWarning.message}</span>
                            </div>
                          )}

                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setActiveQuickAction(null)}
                              className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                            >
                              ยกเลิก
                            </button>
                            <button
                              type="submit"
                              disabled={isSubmittingPayroll}
                              className="px-4 py-1.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              {isSubmittingPayroll && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                              <span>บันทึกค่าจ้างรายวัน</span>
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Inline Quick Form: 💸 บันทึกเบิกล่วงหน้า */}
                      {activeQuickAction === 'advance' && (
                        <form
                          onSubmit={handleSubmitAdvance}
                          className="p-3.5 bg-white rounded-xl border border-violet-200 space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-extrabold text-violet-800">
                              💸 บันทึกเบิกล่วงหน้า / จ่ายระหว่างงวด
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveQuickAction(null)}
                              className="text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="block text-xs font-bold text-slate-600 mb-1">
                                วันที่เบิก *
                              </label>
                              <ModernDateTimePicker
                                value={advanceForm.date}
                                onChange={(e) =>
                                  setAdvanceForm((prev) => ({
                                    ...prev,
                                    date: extractPickerDateStr(e)
                                  }))
                                }
                                placeholder="เลือกวันที่"
                                hasTime={false}
                                compact
                                className="h-9"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-600 mb-1">
                                จำนวนเงินเบิก (บาท) *
                              </label>
                              <input
                                type="number"
                                min="1"
                                step="any"
                                value={advanceForm.amount}
                                onChange={(e) =>
                                  setAdvanceForm((prev) => ({ ...prev, amount: e.target.value }))
                                }
                                placeholder="เช่น 1000"
                                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-600 mb-1">
                                หมายเหตุ
                              </label>
                              <input
                                type="text"
                                value={advanceForm.note}
                                onChange={(e) =>
                                  setAdvanceForm((prev) => ({ ...prev, note: e.target.value }))
                                }
                                placeholder="เช่น โอนเบิกล่วงหน้า"
                                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500"
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setActiveQuickAction(null)}
                              className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                            >
                              ยกเลิก
                            </button>
                            <button
                              type="submit"
                              disabled={isSubmittingPayroll}
                              className="px-4 py-1.5 rounded-xl text-xs font-bold text-white bg-violet-600 hover:bg-violet-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              {isSubmittingPayroll && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                              <span>บันทึกเบิกล่วงหน้า</span>
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Inline Quick Confirm: ✅ โอนเคลียร์ยอด */}
                      {activeQuickAction === 'settle' && dossierStatement.closingBalance > 0 && (
                        <form
                          onSubmit={handleConfirmSettleBalance}
                          className="p-3.5 bg-emerald-50/80 rounded-xl border border-emerald-200 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="text-xs font-extrabold text-emerald-900 block">
                                ✅ ยืนยันโอนเคลียร์ยอดคงเหลือสุทธิ ฿
                                {dossierStatement.closingBalance.toLocaleString()}
                              </span>
                              <span className="text-xs font-medium text-emerald-700">
                                ระบบจะบันทึกยอดโอนเคลียร์และปรับสถานะงานค้างจ่าย{' '}
                                {dossierStatement.settleableWorkItems.length} รายการเป็นเคลียร์แล้วอัตโนมัติ
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveQuickAction(null)}
                              className="text-emerald-600 hover:text-emerald-800 cursor-pointer shrink-0"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-xs font-bold text-emerald-800 mb-1">
                                วันที่โอนเคลียร์ยอด *
                              </label>
                              <ModernDateTimePicker
                                value={settleForm.date}
                                onChange={(e) =>
                                  setSettleForm((prev) => ({
                                    ...prev,
                                    date: extractPickerDateStr(e)
                                  }))
                                }
                                placeholder="เลือกวันที่โอน"
                                hasTime={false}
                                compact
                                className="h-9"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-emerald-800 mb-1">
                                หมายเหตุการโอน
                              </label>
                              <input
                                type="text"
                                value={settleForm.note}
                                onChange={(e) =>
                                  setSettleForm((prev) => ({ ...prev, note: e.target.value }))
                                }
                                placeholder="เช่น โอนเข้าบัญชีเรียบร้อย"
                                className="w-full h-9 px-3 bg-white border border-emerald-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setActiveQuickAction(null)}
                              className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer"
                            >
                              ยกเลิก
                            </button>
                            <button
                              type="submit"
                              disabled={isSubmittingPayroll}
                              className="px-4 py-1.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              {isSubmittingPayroll && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                              <span>
                                ยืนยันโอนเคลียร์ ฿{dossierStatement.closingBalance.toLocaleString()}
                              </span>
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Chronological Timeline List */}
                      {dossierStatement.timeline.length === 0 ? (
                        <div className="py-7 px-4 bg-white rounded-xl border border-dashed border-slate-200 text-center">
                          <Wallet className="w-6 h-6 text-slate-300 mx-auto mb-1.5" />
                          <p className="text-xs font-bold text-slate-400">
                            ยังไม่มีรายการค่าจ้างในช่วงเวลานี้
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {dossierStatement.timeline.map((ev) => {
                            const projCode = ev.projectId
                              ? /^p-/i.test(String(ev.projectId).trim())
                                ? String(ev.projectId).trim()
                                : `P-${String(ev.projectId).trim()}`
                              : '';

                            let badgeLabel = 'เหมาทั้งวัน';
                            let badgeClass = 'bg-indigo-50 text-indigo-700 border-indigo-200';
                            if (ev.kind === 'PROJECT_WAGE') {
                              badgeLabel = projCode ? `โปรเจกต์ [${projCode}]` : 'โปรเจกต์';
                              badgeClass = 'bg-amber-50 text-amber-800 border-amber-200';
                            } else if (ev.kind === 'WORK_ASSIGNMENT') {
                              badgeLabel = ev.taskCode ? `ชิ้นงาน [${ev.taskCode}]` : 'ชิ้นงาน';
                              badgeClass = 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200';
                            } else if (ev.kind === 'ADVANCE') {
                              badgeLabel = 'เบิกล่วงหน้า';
                              badgeClass = 'bg-violet-50 text-violet-700 border-violet-200';
                            } else if (ev.kind === 'SETTLEMENT') {
                              badgeLabel = 'โอนเคลียร์ยอด';
                              badgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                            }

                            const titleText =
                              ev.kind === 'PROJECT_WAGE'
                                ? [
                                    ev.projectName,
                                    ev.note && ev.note !== ev.projectName ? ev.note : '',
                                    ev.customerName ? `(${ev.customerName})` : ''
                                  ]
                                    .filter(Boolean)
                                    .join(' • ') ||
                                  ev.category ||
                                  'ค่าจ้างรายโปรเจกต์'
                                : ev.kind === 'WORK_ASSIGNMENT'
                                  ? [
                                      ev.title || ev.note || 'ค่าจ้างรายชิ้นงาน',
                                      ev.projectName ? `(${ev.projectName})` : ''
                                    ]
                                      .filter(Boolean)
                                      .join(' • ')
                                  : ev.kind === 'DAILY_WAGE'
                                    ? ev.note || 'ค่าจ้างเหมาเต็มวัน'
                                    : ev.kind === 'ADVANCE'
                                      ? ev.note || 'เบิกล่วงหน้าระหว่างงวด'
                                      : ev.note || 'โอนเคลียร์ยอดค่าจ้างสุทธิ';

                            const isDeduction = ev.kind === 'ADVANCE' || ev.kind === 'SETTLEMENT';
                            const isOpenWorkItem =
                              (ev.kind === 'DAILY_WAGE' ||
                                ev.kind === 'PROJECT_WAGE' ||
                                ev.kind === 'WORK_ASSIGNMENT') &&
                              !ev.settlementId;
                            const isSettledWorkItem =
                              (ev.kind === 'DAILY_WAGE' ||
                                ev.kind === 'PROJECT_WAGE' ||
                                ev.kind === 'WORK_ASSIGNMENT') &&
                              Boolean(ev.settlementId);
                            const isItemToggling = togglingWageId === `${ev.kind}:${ev.id}`;

                            return (
                              <div
                                key={`${ev.kind}-${ev.id}`}
                                className="p-3 bg-white rounded-xl border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                              >
                                <div className="min-w-0 space-y-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs font-mono font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md tabular-nums">
                                      {formatDateOnlyTH(ev.date)}
                                    </span>
                                    <span
                                      className={`text-xs font-extrabold px-2 py-0.5 rounded-md border ${badgeClass}`}
                                    >
                                      {badgeLabel}
                                    </span>
                                    {ev.hasSameDayMix && (
                                      <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                                        ⚡ วันเดียว 2 รูปแบบ
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs font-bold text-slate-800 break-words">
                                    {titleText}
                                  </p>
                                </div>

                                <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                                  <span
                                    className={`text-sm font-black tabular-nums ${
                                      ev.kind === 'ADVANCE'
                                        ? 'text-violet-700'
                                        : ev.kind === 'SETTLEMENT'
                                          ? 'text-emerald-700'
                                          : 'text-slate-800'
                                    }`}
                                  >
                                    {isDeduction ? '-' : ''}฿{ev.amount.toLocaleString()}
                                  </span>

                                  {isOpenWorkItem && (
                                    <button
                                      type="button"
                                      disabled={Boolean(togglingWageId)}
                                      onClick={() => handleToggleWageItemPaid(ev)}
                                      title="คลิกเพื่อสลับสถานะ รอจ่าย / จ่ายแล้ว"
                                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer inline-flex items-center gap-1 shrink-0 disabled:opacity-50 ${
                                        ev.payoutStatus === 'paid'
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                          : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                                      }`}
                                    >
                                      {isItemToggling && (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      )}
                                      <span>
                                        {ev.payoutStatus === 'paid' ? '✅ จ่ายแล้ว' : '⏳ รอจ่าย'}
                                      </span>
                                    </button>
                                  )}

                                  {isSettledWorkItem && (
                                    <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                                      ✅ เคลียร์ยอดแล้ว
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Actions Footer */}
              <div className="px-4 py-3 sm:px-6 sm:py-3.5 border-t border-slate-100 bg-white flex items-center sm:justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsDetailModalOpen(false)}
                  className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer"
                >
                  <span className="sm:hidden">ปิด</span>
                  <span className="hidden sm:inline">ปิดหน้าต่าง</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsDetailModalOpen(false);
                    handleOpenEditModal(selectedStaff, false);
                  }}
                  className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white border border-transparent shadow-sm text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer"
                >
                  <Edit className="w-4 h-4 shrink-0" />
                  <span className="sm:hidden">แก้ไข</span>
                  <span className="hidden sm:inline">แก้ไขข้อมูลพนักงาน</span>
                </button>
              </div>
            </div>
          </div>
        ), document.body) : null;
      })()}

      {/* One-Time Password Reset Link + QR Modal */}
      <PasswordResetLinkModal
        isOpen={Boolean(resetLinkData)}
        onClose={() => setResetLinkData(null)}
        resetData={resetLinkData}
      />

      {/* Suspend / Ban Staff Modal */}
      <SuspendStaffModal
        isOpen={suspendModal.isOpen}
        onClose={() => setSuspendModal({ isOpen: false, staff: null, isProcessing: false })}
        staff={suspendModal.staff}
        currentUser={currentUser}
        onConfirmSuspend={handleConfirmSuspend}
        onConfirmUnban={handleConfirmUnban}
        isProcessing={suspendModal.isProcessing}
      />

      {/* Confirmation Dialog */}
      <ConfirmDialog
        isOpen={deleteConfirm.isOpen}
        title="ยืนยันการลบพนักงาน"
        message={`ต้องการลบข้อมูลพนักงาน "${deleteConfirm.staff?.name || deleteConfirm.staff?.username}" (รหัส: ${deleteConfirm.staff?.id || deleteConfirm.staff?.staff_code}) ออกจากระบบหรือไม่?`}
        confirmText="ยืนยันลบพนักงาน"
        cancelText="ยกเลิก"
        type="danger"
        onConfirm={handleConfirmDeleteStaff}
        onCancel={() => setDeleteConfirm({ isOpen: false, staff: null })}
      />

      {/* Toast Notification */}
      {toast.show && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ ...toast, show: false })}
        />
      )}
    </div>
  );
}

export default React.memo(Staff);
