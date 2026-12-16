import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Eye,
  EyeOff,
  Calendar,
  Briefcase,
  Wallet,
  CheckCircle2,
  Clock,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  LogIn,
  LogOut,
  RefreshCw,
  Sparkles,
  Receipt,
  ClipboardList
} from 'lucide-react';
import ModernDateTimePicker from './components/common/ModernDateTimePicker';
import Toast from './components/common/Toast';
import ImageViewer from './components/common/ImageViewer';
import HomeWorkSummaryCard from './components/home/HomeWorkSummaryCard';
import { processImageUrl } from './utils/formatters';
import { sanitizeUserError } from './utils/sanitizeUserError';
import {
  loadMyOwnPayrollBundleLocalFirst,
  mergeProjectWageItems,
  mergeWorkAssignmentWageItems,
  computeHelperStatement,
  getMonthBoundsDateStr,
  normalizeDateStr
} from './services/helperPayrollService';
import {
  loadAttendanceLocalFirst,
  upsertAttendanceRecord,
  computeWorkHours,
  getCurrentTimeHHMM,
  getTodayDateStr
} from './services/attendanceService';

const THAI_DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const THAI_MONTHS_FULL = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];
const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
];

function formatThaiDate(dateStr, mode = 'short') {
  const norm = normalizeDateStr(dateStr);
  if (!norm) return '-';
  const [y, m, d] = norm.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return norm;
  const buddhistYear = y + 543;
  if (mode === 'full') {
    const dayName = THAI_DAYS[dt.getDay()];
    return `วัน${dayName}ที่ ${d} ${THAI_MONTHS_FULL[m - 1]} ${buddhistYear}`;
  }
  const shortYear = String(buddhistYear).slice(-2);
  return `${d} ${THAI_MONTHS_SHORT[m - 1]} ${shortYear}`;
}

function getYearMonthOffset(baseYearMonth, offsetMonths) {
  const [y, m] = String(baseYearMonth || '').split('-').map(Number);
  if (!y || !m) {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  const d = new Date(y, m - 1 + offsetMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getCurrentYearMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function resolveRoleLabel(profile) {
  if (!profile) return 'พนักงาน';
  if (profile.position) return profile.position;
  if (profile.roleLabel) return profile.roleLabel;
  const r = String(profile.role || '').trim().toLowerCase();
  if (r === 'admin' || r === 'owner') return 'ผู้ดูแลระบบ';
  if (r === 'manager') return 'ผู้จัดการ';
  if (r === 'finance' || r === 'accountant') return 'การเงิน / บัญชี';
  if (r === 'helper' || r === 'freelance' || r === 'parttime') return 'ทีมงาน';
  if (r === 'staff' || r === 'employee') return 'พนักงาน';
  return profile.role || 'พนักงาน';
}

const Home = ({ userProfile = null, activities = [], shopInfo = {}, isActive = true, rolePermissions = {}, onNavigateTasks = null }) => {
  const myStaffId = useMemo(
    () => String(userProfile?.staffCode || userProfile?.staff_code || userProfile?.id || '').trim(),
    [userProfile]
  );
  const displayName = useMemo(
    () => userProfile?.nickname || userProfile?.name || userProfile?.username || 'พนักงาน',
    [userProfile]
  );
  const roleLabel = useMemo(() => resolveRoleLabel(userProfile), [userProfile]);

  const currentYearMonth = useMemo(() => getCurrentYearMonth(), []);
  const todayStr = useMemo(() => getTodayDateStr(), []);

  const [bundle, setBundle] = useState({ ledgerEntries: [], remoteProjectWages: [], remoteWorkWages: [] });
  const [attendanceRows, setAttendanceRows] = useState([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isSyncing, setIsSyncing] = useState(() => Boolean(isActive && myStaffId));
  const [clockBusy, setClockBusy] = useState(false);
  const [headerSlotEl, setHeaderSlotEl] = useState(null);

  const [hideAmounts, setHideAmounts] = useState(false);
  const [selectedYearMonth, setSelectedYearMonth] = useState(currentYearMonth);
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'unpaid' | 'paid' | 'voucher'

  const [slipLightbox, setSlipLightbox] = useState(null); // { url, title, subtitle }
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!isActive) {
      setHeaderSlotEl(null);
      return undefined;
    }
    const attach = () => {
      const el = document.getElementById('home-header-action-slot');
      setHeaderSlotEl(el || null);
      return Boolean(el);
    };
    if (attach()) return undefined;
    const rafId = window.requestAnimationFrame(attach);
    return () => window.cancelAnimationFrame(rafId);
  }, [isActive]);

  const refreshData = useCallback(
    async (force = false) => {
      if (!myStaffId) return;
      setIsSyncing(true);
      try {
        await Promise.all([
          loadMyOwnPayrollBundleLocalFirst(myStaffId, setBundle, {
            yearMonth: selectedYearMonth,
            force
          }),
          loadAttendanceLocalFirst(setAttendanceRows, {
            staffId: myStaffId,
            workDate: todayStr,
            force
          })
        ]);
      } finally {
        setIsSyncing(false);
        setHasLoaded(true);
      }
    },
    [myStaffId, selectedYearMonth, todayStr]
  );

  useEffect(() => {
    if (isActive && myStaffId) {
      refreshData(false);
    }
  }, [isActive, myStaffId, refreshData]);

  useEffect(() => {
    if (!myStaffId) return undefined;
    const onPayrollUpdated = () => {
      loadMyOwnPayrollBundleLocalFirst(myStaffId, setBundle, {
        yearMonth: selectedYearMonth,
        force: false
      });
    };
    const onAttendanceUpdated = () => {
      loadAttendanceLocalFirst(setAttendanceRows, {
        staffId: myStaffId,
        workDate: todayStr,
        force: false
      });
    };
    window.addEventListener('f2u_helper_payroll_updated', onPayrollUpdated);
    window.addEventListener('f2u_work_hub_updated', onPayrollUpdated);
    window.addEventListener('f2u_attendance_updated', onAttendanceUpdated);
    return () => {
      window.removeEventListener('f2u_helper_payroll_updated', onPayrollUpdated);
      window.removeEventListener('f2u_work_hub_updated', onPayrollUpdated);
      window.removeEventListener('f2u_attendance_updated', onAttendanceUpdated);
    };
  }, [myStaffId, selectedYearMonth, todayStr]);

  const { startDate, endDate } = useMemo(
    () => getMonthBoundsDateStr(selectedYearMonth),
    [selectedYearMonth]
  );

  const mergedProjectWages = useMemo(
    () => mergeProjectWageItems(bundle.remoteProjectWages, activities),
    [bundle.remoteProjectWages, activities]
  );

  const mergedWorkWages = useMemo(
    () => mergeWorkAssignmentWageItems(bundle.remoteWorkWages || []),
    [bundle.remoteWorkWages]
  );

  const statement = useMemo(
    () =>
      computeHelperStatement({
        staffId: myStaffId,
        projectWageItems: mergedProjectWages,
        workAssignmentWageItems: mergedWorkWages,
        ledgerEntries: bundle.ledgerEntries,
        startDate,
        endDate
      }),
    [myStaffId, mergedProjectWages, mergedWorkWages, bundle.ledgerEntries, startDate, endDate]
  );

  const todayRecord = useMemo(() => {
    if (!myStaffId) return null;
    return (
      (attendanceRows || []).find(
        (r) =>
          String(r.staff_id || '').trim() === myStaffId &&
          normalizeDateStr(r.work_date) === todayStr
      ) || null
    );
  }, [attendanceRows, myStaffId, todayStr]);

  const todayHours = useMemo(() => {
    if (!todayRecord?.clock_in || !todayRecord?.clock_out) return 0;
    return Number(todayRecord.work_hours) || computeWorkHours(todayRecord.clock_in, todayRecord.clock_out);
  }, [todayRecord]);

  const todayStatus = todayRecord?.status || '';
  const isTodayPending = todayStatus === 'pending';
  const isTodayRejected = todayStatus === 'rejected';
  const isTodayLeaveOrAbsent = todayStatus === 'leave' || todayStatus === 'absent';
  const isTodayApproved = ['present', 'late', 'half_day'].includes(todayStatus);
  const isTodayApprovedWorking = isTodayApproved && Boolean(todayRecord?.clock_in) && !todayRecord?.clock_out;
  const isTodayDone = isTodayApproved && Boolean(todayRecord?.clock_in && todayRecord?.clock_out);
  const canSelfClockIn =
    !todayRecord || (!isTodayPending && !isTodayRejected && !isTodayLeaveOrAbsent && !todayRecord.clock_in);

  const handleClockIn = async () => {
    if (!myStaffId || !canSelfClockIn || clockBusy) return;
    setClockBusy(true);
    try {
      const nowTime = getCurrentTimeHHMM();
      await upsertAttendanceRecord({
        staffId: myStaffId,
        staffName: displayName,
        workDate: todayStr,
        clockIn: nowTime,
        status: 'pending'
      });
      setToast({ type: 'success', message: `ส่งคำขอเข้างาน ${nowTime} น. แล้ว (รอยืนยันจากหัวหน้า)` });
    } catch (err) {
      setToast({
        type: 'error',
        message: sanitizeUserError(err, 'ไม่สามารถบันทึกเวลาเข้างานได้ กรุณาลองใหม่')
      });
    } finally {
      setClockBusy(false);
    }
  };

  const handleClockOut = async () => {
    if (!myStaffId || !todayRecord || !isTodayApprovedWorking || clockBusy) return;
    setClockBusy(true);
    try {
      const nowTime = getCurrentTimeHHMM();
      await upsertAttendanceRecord({
        id: todayRecord.id,
        staffId: myStaffId,
        staffName: displayName,
        workDate: todayStr,
        clockIn: todayRecord.clock_in,
        clockOut: nowTime,
        status: todayRecord.status || 'present',
        note: todayRecord.note || '',
        payrollEntryId: todayRecord.payroll_entry_id || null
      });
      setToast({ type: 'success', message: `ลงเวลาออกงาน ${nowTime} น. เรียบร้อย` });
    } catch (err) {
      setToast({
        type: 'error',
        message: sanitizeUserError(err, 'ไม่สามารถบันทึกเวลาออกงานได้ กรุณาลองใหม่')
      });
    } finally {
      setClockBusy(false);
    }
  };

  const timeline = useMemo(() => statement.timeline || [], [statement.timeline]);

  const counts = useMemo(() => {
    let unpaid = 0;
    let paid = 0;
    let voucher = 0;
    for (const ev of timeline) {
      if (ev.kind === 'DAILY_WAGE' || ev.kind === 'PROJECT_WAGE' || ev.kind === 'WORK_ASSIGNMENT') {
        if (ev.payoutStatus === 'paid') paid += 1;
        else unpaid += 1;
      } else if (ev.kind === 'ADVANCE' || ev.kind === 'SETTLEMENT') {
        voucher += 1;
      }
    }
    return { all: timeline.length, unpaid, paid, voucher };
  }, [timeline]);

  const filteredTimeline = useMemo(() => {
    const list = timeline.filter((ev) => {
      if (statusFilter === 'unpaid') {
        return (
          (ev.kind === 'DAILY_WAGE' || ev.kind === 'PROJECT_WAGE' || ev.kind === 'WORK_ASSIGNMENT') &&
          ev.payoutStatus !== 'paid'
        );
      }
      if (statusFilter === 'paid') {
        return (
          (ev.kind === 'DAILY_WAGE' || ev.kind === 'PROJECT_WAGE' || ev.kind === 'WORK_ASSIGNMENT') &&
          ev.payoutStatus === 'paid'
        );
      }
      if (statusFilter === 'voucher') {
        return ev.kind === 'ADVANCE' || ev.kind === 'SETTLEMENT';
      }
      return true;
    });
    return [...list].reverse();
  }, [timeline, statusFilter]);

  const totalReceivedOrAdvanced =
    (statement.paidDirectlyTotal || 0) +
    (statement.advanceTotal || 0) +
    (statement.settlementTotal || 0);

  const formatMoney = (amount, { signed = false, negative = false } = {}) => {
    if (hideAmounts) return '฿••••';
    const num = Number(amount) || 0;
    const absText = Math.abs(num).toLocaleString();
    if (negative) return num > 0 ? `-฿${absText}` : '฿0';
    if (signed) {
      if (num > 0) return `+฿${absText}`;
      if (num < 0) return `-฿${absText}`;
      return '฿0';
    }
    return num < 0 ? `-฿${absText}` : `฿${absText}`;
  };

  const heroLabel =
    statement.closingBalance > 0
      ? 'ยอดค่าจ้างคงเหลือรอรับโอน'
      : statement.closingBalance < 0
      ? 'ยอดเบิกล่วงหน้ายกหัก'
      : 'รับเงินครบแล้วในงวดนี้ ✓';

  const handleSelectMonth = (ym) => {
    if (!ym) return;
    setSelectedYearMonth(ym);
  };

  const shiftMonth = (delta) => {
    setSelectedYearMonth((prev) => getYearMonthOffset(prev, delta));
  };

  const headerAttendancePortal =
    isActive && headerSlotEl
      ? createPortal(
          <div className="hidden lg:inline-flex items-center gap-2.5">
            <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">
              {isTodayPending
                ? `แจ้งเข้างาน ${todayRecord.clock_in || ''} น.`
                : isTodayRejected
                ? 'เข้างานถูกปฏิเสธ'
                : isTodayLeaveOrAbsent
                ? 'วันนี้'
                : isTodayApprovedWorking
                ? `เข้างาน ${todayRecord.clock_in} น.`
                : isTodayDone
                ? `ครบแล้ว ${todayHours.toFixed(1)} ชม.`
                : 'วันนี้ · ยังไม่ลงเวลา'}
            </span>
            {isTodayPending ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200/90 text-amber-700 text-xs font-bold whitespace-nowrap">
                <Clock className="w-3.5 h-3.5" />
                <span>รอยืนยัน</span>
              </span>
            ) : isTodayRejected ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200/90 text-rose-700 text-xs font-bold whitespace-nowrap">
                <XCircle className="w-3.5 h-3.5" />
                <span>ถูกปฏิเสธ</span>
              </span>
            ) : isTodayLeaveOrAbsent ? (
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap ${
                  todayStatus === 'leave'
                    ? 'bg-indigo-50 border-indigo-200/80 text-indigo-700'
                    : 'bg-rose-50 border-rose-200/80 text-rose-700'
                }`}
              >
                <span>{todayStatus === 'leave' ? 'ลางาน' : 'ขาดงาน'}</span>
              </span>
            ) : isTodayApprovedWorking ? (
              <button
                type="button"
                onClick={handleClockOut}
                disabled={clockBusy || !myStaffId}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm shadow-rose-600/20 transition active:scale-95 disabled:opacity-50 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{clockBusy ? 'กำลังบันทึก...' : 'กดออกงาน'}</span>
              </button>
            ) : isTodayDone ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-bold whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>ลงเวลาครบแล้ว</span>
              </span>
            ) : canSelfClockIn ? (
              <button
                type="button"
                onClick={handleClockIn}
                disabled={clockBusy || !myStaffId}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm shadow-emerald-600/20 transition active:scale-95 disabled:opacity-50 whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{clockBusy ? 'กำลังบันทึก...' : 'กดเข้างาน'}</span>
              </button>
            ) : null}
          </div>,
          headerSlotEl
        )
      : null;

  const showInitialSkeleton = !hasLoaded && isSyncing;

  return (
    <div className="min-h-full bg-slate-50/70 pb-28 md:pb-12">
      {headerAttendancePortal}

      <div className="w-full px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-4">
        {/* ROW 1: Full-Width Hero Wallet Card */}
        <section
          className="relative overflow-hidden rounded-3xl ring-1 ring-white/20 p-5 sm:p-7"
          style={{
            background: 'var(--theme-logo-bg)',
            color: 'var(--theme-on-main)',
            boxShadow: '0 14px 40px -12px var(--theme-shadow)'
          }}
        >
          {/* Decorative Glass Circles */}
          <div className="pointer-events-none absolute -top-16 -right-12 w-56 h-56 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-14 w-64 h-64 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute top-1/2 right-12 w-24 h-24 rounded-full border border-current/10 bg-white/5" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            {/* Left: Greeting + Staff Info + Hero Balance */}
            <div className="min-w-0 flex-1 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg sm:text-xl font-bold tracking-tight truncate">
                      สวัสดี, {displayName}
                    </h2>
                    {myStaffId && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-white/15 border border-current/20 backdrop-blur-sm">
                        {myStaffId}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm opacity-85 mt-0.5 flex items-center gap-1.5">
                    <span>{roleLabel}</span>
                    {shopInfo?.name ? (
                      <>
                        <span className="opacity-50">•</span>
                        <span className="truncate">{shopInfo.name}</span>
                      </>
                    ) : null}
                  </p>
                </div>

                {/* Mobile/Tablet Utility Buttons */}
                <div className="flex lg:hidden items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => refreshData(true)}
                    disabled={isSyncing}
                    title="รีเฟรชข้อมูล"
                    aria-label="รีเฟรชข้อมูล"
                    className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 border border-current/20 transition active:scale-95 disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setHideAmounts((v) => !v)}
                    aria-label={hideAmounts ? 'แสดงยอดเงิน' : 'ซ่อนยอดเงิน'}
                    aria-pressed={hideAmounts}
                    className="min-w-11 min-h-11 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-white/15 hover:bg-white/25 border border-current/20 text-xs font-semibold backdrop-blur-sm transition active:scale-95 cursor-pointer"
                  >
                    {hideAmounts ? <Eye className="w-4 h-4" aria-hidden="true" /> : <EyeOff className="w-4 h-4" aria-hidden="true" />}
                    <span className="hidden sm:inline">
                      {hideAmounts ? 'แสดงยอด' : 'ซ่อนยอด'}
                    </span>
                  </button>
                </div>
              </div>

              <div>
                {showInitialSkeleton ? (
                  <div className="space-y-2.5 animate-pulse" aria-busy="true" aria-label="กำลังโหลดยอดค่าจ้าง">
                    <div className="h-4 w-44 rounded-lg bg-current/20" />
                    <div className="h-10 sm:h-12 w-48 sm:w-64 rounded-xl bg-current/25" />
                  </div>
                ) : (
                  <>
                    <p className="text-xs sm:text-sm font-medium opacity-85">
                      {heroLabel}
                    </p>
                    <div className="mt-1 flex items-baseline gap-2.5 flex-wrap">
                      <span className="text-3xl sm:text-5xl font-extrabold tracking-tight tabular-nums leading-none">
                        {formatMoney(statement.closingBalance)}
                      </span>
                    </div>

                    {statement.priorCarryOver !== 0 && (
                      <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-current/20 text-xs font-medium backdrop-blur-sm">
                        <Sparkles className="w-3.5 h-3.5 opacity-90 shrink-0" aria-hidden="true" />
                        <span>
                          {statement.priorCarryOver > 0
                            ? `ยอดยกมาจากงวดก่อน ${formatMoney(statement.priorCarryOver, { signed: true })}`
                            : `เบิกล่วงหน้ายกมาหัก ${formatMoney(statement.priorCarryOver, { signed: true })}`}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Right: Desktop Utility Buttons + 4-Column Mini-Summary Strip */}
            <div className="lg:w-[450px] xl:w-[540px] shrink-0 flex flex-col gap-3">
              <div className="hidden lg:flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => refreshData(true)}
                  disabled={isSyncing}
                  title="รีเฟรชข้อมูล"
                  aria-label="รีเฟรชข้อมูล"
                  className="min-h-11 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-current/20 text-xs font-semibold backdrop-blur-sm transition active:scale-95 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>รีเฟรช</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHideAmounts((v) => !v)}
                  aria-label={hideAmounts ? 'แสดงยอดเงิน' : 'ซ่อนยอดเงิน'}
                  aria-pressed={hideAmounts}
                  className="min-h-11 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-current/20 text-xs font-semibold backdrop-blur-sm transition active:scale-95 cursor-pointer"
                >
                  {hideAmounts ? <Eye className="w-3.5 h-3.5" aria-hidden="true" /> : <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{hideAmounts ? 'แสดงยอด' : 'ซ่อนยอด'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 rounded-2xl bg-white/12 border border-current/15 backdrop-blur-md overflow-hidden">
                <div className="px-2.5 sm:px-3.5 py-3 text-center sm:text-left border-b sm:border-b-0 border-r border-current/15">
                  <p className="text-xs opacity-85 font-medium truncate">
                    เหมาทั้งวัน
                  </p>
                  {showInitialSkeleton ? (
                    <div className="mt-1.5 space-y-1.5 animate-pulse">
                      <div className="h-4 w-16 rounded bg-current/20 mx-auto sm:mx-0" />
                      <div className="h-3 w-10 rounded bg-current/15 mx-auto sm:mx-0" />
                    </div>
                  ) : (
                    <>
                      <p className="text-xs sm:text-sm font-bold tabular-nums mt-0.5 truncate">
                        {formatMoney(statement.dailyTotal)}
                      </p>
                      <p className="text-xs opacity-75 mt-0.5 tabular-nums">
                        {statement.dailyCount} วัน
                      </p>
                    </>
                  )}
                </div>

                <div className="px-2.5 sm:px-3.5 py-3 text-center sm:text-left border-b sm:border-b-0 sm:border-r border-current/15">
                  <p className="text-xs opacity-85 font-medium truncate">
                    รายโปรเจกต์
                  </p>
                  {showInitialSkeleton ? (
                    <div className="mt-1.5 space-y-1.5 animate-pulse">
                      <div className="h-4 w-16 rounded bg-current/20 mx-auto sm:mx-0" />
                      <div className="h-3 w-10 rounded bg-current/15 mx-auto sm:mx-0" />
                    </div>
                  ) : (
                    <>
                      <p className="text-xs sm:text-sm font-bold tabular-nums mt-0.5 truncate">
                        {formatMoney(statement.projectTotal)}
                      </p>
                      <p className="text-xs opacity-75 mt-0.5 tabular-nums">
                        {statement.projectCount} งาน
                      </p>
                    </>
                  )}
                </div>

                <div className="px-2.5 sm:px-3.5 py-3 text-center sm:text-left border-r border-current/15">
                  <p className="text-xs opacity-85 font-medium truncate">
                    รายชิ้นงาน
                  </p>
                  {showInitialSkeleton ? (
                    <div className="mt-1.5 space-y-1.5 animate-pulse">
                      <div className="h-4 w-16 rounded bg-current/20 mx-auto sm:mx-0" />
                      <div className="h-3 w-10 rounded bg-current/15 mx-auto sm:mx-0" />
                    </div>
                  ) : (
                    <>
                      <p className="text-xs sm:text-sm font-bold tabular-nums mt-0.5 truncate">
                        {formatMoney(statement.workAssignmentTotal)}
                      </p>
                      <p className="text-xs opacity-75 mt-0.5 tabular-nums">
                        {statement.workAssignmentCount} งาน
                      </p>
                    </>
                  )}
                </div>

                <div className="px-2.5 sm:px-3.5 py-3 text-center sm:text-left">
                  <p className="text-xs opacity-85 font-medium truncate">
                    รับ/เบิกไปแล้ว
                  </p>
                  {showInitialSkeleton ? (
                    <div className="mt-1.5 space-y-1.5 animate-pulse">
                      <div className="h-4 w-16 rounded bg-current/20 mx-auto sm:mx-0" />
                      <div className="h-3 w-12 rounded bg-current/15 mx-auto sm:mx-0" />
                    </div>
                  ) : (
                    <>
                      <p className="text-xs sm:text-sm font-bold tabular-nums mt-0.5 truncate">
                        {formatMoney(totalReceivedOrAdvanced, { negative: true })}
                      </p>
                      <p className="text-xs opacity-75 mt-0.5 tabular-nums">
                        {statement.paidDirectlyCount + statement.advanceCount + statement.settlementCount} รายการ
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Work Summary Card */}
        <HomeWorkSummaryCard
          userProfile={userProfile}
          rolePermissions={rolePermissions}
          onNavigateTasks={onNavigateTasks}
        />

        {/* ROW 2 (Mobile & Tablet only): Compact 1-Row Clock-In / Clock-Out Card */}
        <section className="lg:hidden bg-white rounded-2xl border border-slate-200/80 shadow-sm px-3.5 py-3 flex flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isTodayPending
                  ? 'bg-amber-50 text-amber-600 border border-amber-200/80'
                  : isTodayRejected || todayStatus === 'absent'
                  ? 'bg-rose-50 text-rose-600 border border-rose-200/80'
                  : todayStatus === 'leave' || isTodayApprovedWorking
                  ? 'bg-indigo-50 text-indigo-600 border border-indigo-100'
                  : isTodayDone
                  ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                  : 'bg-slate-100 text-slate-500 border border-slate-200/70'
              }`}
            >
              <Clock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 truncate">
                {formatThaiDate(todayStr, 'full')}
              </p>
              <p className="text-sm font-bold text-slate-800 truncate">
                {isTodayPending
                  ? `แจ้งเข้างาน ${todayRecord.clock_in || ''} น. · รอหัวหน้ายืนยัน`
                  : isTodayRejected
                  ? 'คำขอเข้างานถูกปฏิเสธ'
                  : isTodayLeaveOrAbsent
                  ? todayStatus === 'leave'
                    ? 'บันทึกสถานะลางาน'
                    : 'บันทึกสถานะขาดงาน'
                  : isTodayApprovedWorking
                  ? `เข้างานแล้ว ${todayRecord.clock_in} น.`
                  : isTodayDone
                  ? `${todayRecord.clock_in} – ${todayRecord.clock_out} น. · ${todayHours.toFixed(1)} ชม.`
                  : 'ยังไม่ลงเวลาเข้างาน'}
              </p>
            </div>
          </div>

          <div className="shrink-0">
            {isTodayPending ? (
              <span className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200/90 text-amber-700 text-xs font-bold whitespace-nowrap">
                <Clock className="w-3.5 h-3.5" />
                <span>รอยืนยัน</span>
              </span>
            ) : isTodayRejected ? (
              <span className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200/90 text-rose-700 text-xs font-bold whitespace-nowrap">
                <XCircle className="w-3.5 h-3.5" />
                <span>ถูกปฏิเสธ</span>
              </span>
            ) : isTodayLeaveOrAbsent ? (
              <span
                className={`inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap ${
                  todayStatus === 'leave'
                    ? 'bg-indigo-50 border-indigo-200/80 text-indigo-700'
                    : 'bg-rose-50 border-rose-200/80 text-rose-700'
                }`}
              >
                <span>{todayStatus === 'leave' ? 'ลางาน' : 'ขาดงาน'}</span>
              </span>
            ) : isTodayApprovedWorking ? (
              <button
                type="button"
                onClick={handleClockOut}
                disabled={clockBusy || !myStaffId}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm shadow-rose-600/20 transition active:scale-95 disabled:opacity-50 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{clockBusy ? 'บันทึก...' : 'ออกงาน'}</span>
              </button>
            ) : isTodayDone ? (
              <div className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-bold whitespace-nowrap">
                <span>ครบแล้ว ✓</span>
              </div>
            ) : canSelfClockIn ? (
              <button
                type="button"
                onClick={handleClockIn}
                disabled={clockBusy || !myStaffId}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm shadow-emerald-600/20 transition active:scale-95 disabled:opacity-50 whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{clockBusy ? 'บันทึก...' : 'เข้างาน'}</span>
              </button>
            ) : null}
          </div>
        </section>

        {/* ROW 3: Single Clean Filter Bar (Status Pills + Month Switcher Only) */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Left: Transaction Status Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 -mx-1 px-1">
            {[
              { id: 'all', label: `ทั้งหมด (${counts.all})` },
              { id: 'unpaid', label: `รอรับเงิน (${counts.unpaid})` },
              { id: 'paid', label: `รับเงินแล้ว (${counts.paid})` },
              { id: 'voucher', label: `ประวัติโอน/เบิก (${counts.voucher})` }
            ].map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap transition active:scale-[0.98] cursor-pointer border ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200/90 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Right: Month Switcher ONLY */}
          <div className="flex items-center gap-1.5 self-stretch sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              title="เดือนก่อนหน้า"
              aria-label="เดือนก่อนหน้า"
              className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 active:scale-[0.98] transition shrink-0 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="flex-1 sm:w-44">
              <ModernDateTimePicker
                pickerType="month"
                hasTime={false}
                compact
                value={selectedYearMonth}
                placeholder="เลือกเดือน..."
                onChange={(e) => handleSelectMonth(e.target.value)}
              />
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              title="เดือนถัดไป"
              aria-label="เดือนถัดไป"
              className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 active:scale-[0.98] transition shrink-0 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* ROW 4: Full-Width Transaction & Work Feed (Read-Only) */}
        <section className="w-full bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-4 sm:px-6 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">
              รายการเคลื่อนไหวค่าจ้าง
            </h2>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {showInitialSkeleton ? 'กำลังโหลด...' : `${filteredTimeline.length} รายการ`}
            </span>
          </div>

          {showInitialSkeleton ? (
            <div className="divide-y divide-slate-100" aria-busy="true" aria-label="กำลังโหลดรายการเคลื่อนไหวค่าจ้าง">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="px-4 sm:px-6 py-4 flex items-start justify-between gap-3 animate-pulse">
                  <div className="flex items-start gap-3 sm:gap-3.5 flex-1 min-w-0">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-slate-200/80 shrink-0 mt-0.5" />
                    <div className="flex-1 space-y-2 py-0.5">
                      <div className="h-4 w-44 sm:w-56 rounded-lg bg-slate-200/80" />
                      <div className="h-3 w-28 sm:w-36 rounded-md bg-slate-100" />
                    </div>
                  </div>
                  <div className="shrink-0 flex flex-col items-end gap-2">
                    <div className="h-4 w-16 rounded-lg bg-slate-200/80" />
                    <div className="h-5 w-14 rounded-full bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredTimeline.length === 0 ? (
            <div className="py-14 px-6 text-center">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
                <Receipt className="w-7 h-7" aria-hidden="true" />
              </div>
              <p className="text-sm font-bold text-slate-700">
                ยังไม่มีรายการค่าจ้างในงวดนี้
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {statusFilter !== 'all'
                  ? 'ลองเปลี่ยนตัวกรองด้านบนเพื่อดูรายการประเภทอื่น'
                  : 'เมื่อมีการบันทึกค่าแรงหรือโอนเงิน รายการจะแสดงที่นี่อัตโนมัติ'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredTimeline.map((ev) => {
                const isDaily = ev.kind === 'DAILY_WAGE';
                const isProject = ev.kind === 'PROJECT_WAGE';
                const isWorkAssignment = ev.kind === 'WORK_ASSIGNMENT';
                const isAdvance = ev.kind === 'ADVANCE';
                const isSettlement = ev.kind === 'SETTLEMENT';
                const isWork = isDaily || isProject || isWorkAssignment;

                let iconBg = 'bg-indigo-50 text-indigo-600 border-indigo-100';
                let IconComp = Calendar;
                if (isProject) {
                  iconBg = 'bg-teal-50 text-teal-600 border-teal-100';
                  IconComp = Briefcase;
                } else if (isWorkAssignment) {
                  iconBg = 'bg-sky-50 text-sky-600 border-sky-100';
                  IconComp = ClipboardList;
                } else if (isAdvance) {
                  iconBg = 'bg-violet-50 text-violet-600 border-violet-100';
                  IconComp = Wallet;
                } else if (isSettlement) {
                  iconBg = 'bg-emerald-50 text-emerald-600 border-emerald-100';
                  IconComp = CheckCircle2;
                }

                let title = 'ค่าจ้างเหมาทั้งวัน';
                if (isProject) {
                  const prefix = ev.projectId ? `[${ev.projectId}] ` : '';
                  title = `${prefix}${ev.projectName || 'งานโปรเจกต์'}`;
                } else if (isWorkAssignment) {
                  title = `${ev.taskCode ? `[${ev.taskCode}] ` : ''}${ev.title || ev.note || 'ชิ้นงาน'}`;
                } else if (isAdvance) {
                  title = 'เบิกล่วงหน้า / รับระหว่างงวด';
                } else if (isSettlement) {
                  title = 'รับโอนเคลียร์ยอดค่าจ้าง';
                }

                const workProjectSubtitle =
                  isWorkAssignment && (ev.projectId || ev.projectName)
                    ? `${ev.projectId ? `[${ev.projectId}] ` : ''}${ev.projectName || ''}`.trim()
                    : '';

                const amountColor = isWork
                  ? ev.payoutStatus === 'paid'
                    ? 'text-emerald-700'
                    : 'text-slate-900'
                  : isAdvance
                  ? 'text-violet-700'
                  : 'text-emerald-700';

                const amountText = hideAmounts
                  ? '฿••••'
                  : isWork
                  ? `+฿${(Number(ev.amount) || 0).toLocaleString()}`
                  : `-฿${(Number(ev.amount) || 0).toLocaleString()}`;

                return (
                  <div
                    key={`${ev.kind}-${ev.id}`}
                    className="px-4 sm:px-6 py-4 hover:bg-slate-50/80 transition-colors flex items-start justify-between gap-3"
                  >
                    {/* Left: Icon + Details */}
                    <div className="flex items-start gap-3 sm:gap-3.5 min-w-0 flex-1">
                      <div
                        className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl border flex items-center justify-center shrink-0 mt-0.5 ${iconBg}`}
                      >
                        <IconComp className="w-5 h-5" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-bold text-slate-900 leading-snug break-words">
                            {title}
                          </p>
                          {isWorkAssignment && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200/80">
                              ชิ้นงาน
                            </span>
                          )}
                          {ev.voucherNo && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200/80 tabular-nums">
                              {ev.voucherNo}
                            </span>
                          )}
                        </div>

                        {workProjectSubtitle && (
                          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed break-words">
                            โปรเจกต์: {workProjectSubtitle}
                          </p>
                        )}

                        {!isWorkAssignment && ev.note && (
                          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed break-words">
                            {ev.note}
                          </p>
                        )}

                        <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-medium text-slate-500">
                            {formatThaiDate(ev.date, 'short')}
                          </span>

                          {ev.slipUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setSlipLightbox({
                                  url: processImageUrl(ev.slipUrl),
                                  title: ev.voucherNo ? `${title} (${ev.voucherNo})` : title,
                                  subtitle: `${formatThaiDate(ev.date, 'short')} · ${
                                    hideAmounts
                                      ? '฿••••'
                                      : `฿${(Number(ev.amount) || 0).toLocaleString()}`
                                  }`
                                })
                              }
                              className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition active:scale-[0.98] cursor-pointer"
                            >
                              <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>ดูสลิป</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Amount & Status Pill */}
                    <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                      <span className={`text-sm sm:text-base font-extrabold tabular-nums ${amountColor}`}>
                        {amountText}
                      </span>

                      {isWork ? (
                        ev.payoutStatus === 'paid' ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                            รับแล้ว
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200/80">
                            รอรับเงิน
                          </span>
                        )
                      ) : isSettlement ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                          เคลียร์ยอดแล้ว
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-violet-50 text-violet-700 border border-violet-200/70">
                          เบิกล่วงหน้า
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Slip Image Lightbox Modal */}
      {slipLightbox && (
        <ImageViewer
          images={[slipLightbox.url]}
          initialIndex={0}
          title={
            slipLightbox.subtitle
              ? `สลิป · ${slipLightbox.title} (${slipLightbox.subtitle})`
              : `สลิป · ${slipLightbox.title}`
          }
          onClose={() => setSlipLightbox(null)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
};

export default Home;
