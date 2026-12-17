import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Clock,
  ClipboardCheck,
  Inbox,
  Send,
  Sparkles,
  Users,
  Wallet
} from 'lucide-react';
import {
  loadWorkAssignmentsScopedLocalFirst,
  getWorkUnreadBadgeCount
} from '../../services/workAssignmentService.js';
import { loadAttendanceLocalFirst } from '../../services/attendanceService.js';
import { db } from '../../services/db.js';
import {
  WORK_STATUS_META,
  computeEffectiveAmount,
  getDeadlineStatus,
  resolveCurrentStaffId,
  isSameStaffIdentity,
  resolveTaskCompensation
} from '../../utils/workHubMath.js';

const EMPTY_BADGE = {
  unread_count: 0,
  open_pool_count: 0,
  pending_review_count: 0,
  rejected_count: 0,
  revision_count: 0,
  new_assigned_count: 0
};

function getTodayYmd() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDeadlineBadgeClass(urgency) {
  switch (urgency) {
    case 'overdue':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'urgent':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'soon':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'normal':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    default:
      return 'bg-slate-50 text-slate-500 border-slate-200';
  }
}

function parseDeadlineMs(deadlineAt) {
  if (!deadlineAt) return Number.POSITIVE_INFINITY;
  const ms = Date.parse(deadlineAt);
  return Number.isNaN(ms) ? Number.POSITIVE_INFINITY : ms;
}

export default function HomeWorkSummaryCard({
  userProfile = null,
  rolePermissions = {},
  onNavigateTasks = null
}) {
  const currentStaffId = useMemo(
    () => resolveCurrentStaffId(userProfile),
    [userProfile]
  );
  const canManageTasks = Boolean(rolePermissions?.canManageTasks);
  const todayStr = useMemo(() => getTodayYmd(), []);

  const [viewMode, setViewMode] = useState('mine'); // 'mine' | 'team'
  const [tasks, setTasks] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [badgeCounts, setBadgeCounts] = useState(EMPTY_BADGE);
  const [projectNameMap, setProjectNameMap] = useState({});

  const loadSummary = useCallback(
    async ({ force = false, cacheOnly = false, skipBadge = false } = {}) => {
      try {
        const tasksPromise = loadWorkAssignmentsScopedLocalFirst(
          { scope: 'month', anchorDate: todayStr, force, cacheOnly },
          (rows) => {
            setTasks(Array.isArray(rows) ? rows : []);
          }
        );
        if (skipBadge) {
          await tasksPromise;
        } else {
          const [, nextBadges] = await Promise.all([
            tasksPromise,
            getWorkUnreadBadgeCount()
          ]);
          if (nextBadges && typeof nextBadges === 'object') {
            setBadgeCounts({ ...EMPTY_BADGE, ...nextBadges });
          }
        }
      } catch {
        // Ignore transient summary load failures
      }
    },
    [todayStr]
  );

  useEffect(() => {
    let active = true;
    const yearMonth = todayStr.slice(0, 7);

    const loadAttendance = async () => {
      try {
        await loadAttendanceLocalFirst(
          (rows) => {
            if (active) {
              setAttendanceRecords(Array.isArray(rows) ? rows : []);
            }
          },
          { yearMonth }
        );
      } catch {
        // Ignore transient attendance load failures
      }
    };

    loadAttendance();

    const handleAttendanceUpdated = () => {
      if (active) {
        loadAttendance();
      }
    };

    window.addEventListener('f2u_attendance_updated', handleAttendanceUpdated);
    window.addEventListener('f2u_helper_payroll_updated', handleAttendanceUpdated);
    return () => {
      active = false;
      window.removeEventListener('f2u_attendance_updated', handleAttendanceUpdated);
      window.removeEventListener('f2u_helper_payroll_updated', handleAttendanceUpdated);
    };
  }, [todayStr]);

  useEffect(() => {
    let active = true;
    let badgeDebounceTimer = null;

    const run = async () => {
      if (!active) return;
      await loadSummary({ force: false });
    };
    run();

    const handleWorkHubUpdated = (e) => {
      if (!active) return;
      if (e?.detail?.localOnly === true) {
        loadSummary({ cacheOnly: true, skipBadge: true });
        if (badgeDebounceTimer) clearTimeout(badgeDebounceTimer);
        badgeDebounceTimer = setTimeout(async () => {
          badgeDebounceTimer = null;
          if (!active) return;
          try {
            const nextBadges = await getWorkUnreadBadgeCount();
            if (active && nextBadges && typeof nextBadges === 'object') {
              setBadgeCounts({ ...EMPTY_BADGE, ...nextBadges });
            }
          } catch {
            // Ignore transient badge refresh failures
          }
        }, 400);
      } else {
        loadSummary({ force: false });
      }
    };
    window.addEventListener('f2u_work_hub_updated', handleWorkHubUpdated);
    return () => {
      active = false;
      if (badgeDebounceTimer) clearTimeout(badgeDebounceTimer);
      window.removeEventListener('f2u_work_hub_updated', handleWorkHubUpdated);
    };
  }, [loadSummary]);

  // Read-only project name lookup from local directory
  useEffect(() => {
    let cancelled = false;
    const loadProjectNames = async () => {
      try {
        if (!db?.projects) return;
        const rows = await db.projects.toArray();
        if (cancelled || !Array.isArray(rows)) return;
        const map = {};
        for (const p of rows) {
          if (p?.id) {
            map[String(p.id)] = p.name || p.project || String(p.id);
          }
        }
        setProjectNameMap(map);
      } catch {
        // Ignore unavailable local project list
      }
    };
    loadProjectNames();
    return () => {
      cancelled = true;
    };
  }, [tasks.length]);

  const activeMode = canManageTasks ? viewMode : 'mine';

  const summary = useMemo(() => {
    const validTasks = (Array.isArray(tasks) ? tasks : []).filter(
      (t) => t && !t.is_voided && t.status !== 'cancelled'
    );

    const mine = currentStaffId
      ? validTasks.filter((t) => isSameStaffIdentity(t.assignee_staff_id, userProfile))
      : validTasks.filter((t) => Boolean(t.assignee_staff_id));

    let teamPendingReview = 0;
    let teamRejected = 0;
    let teamOpen = 0;
    let teamWaitingPayout = 0;

    for (const t of validTasks) {
      if (t.status === 'pending_review') teamPendingReview += 1;
      else if (t.status === 'rejected') teamRejected += 1;
      else if (t.status === 'open') teamOpen += 1;
      else if (t.status === 'waiting_payout') teamWaitingPayout += 1;
    }

    let myRevision = 0;
    let myAssigned = 0;
    let myInProgress = 0;
    let myPendingReview = 0;
    let myNearDeadline = 0;
    const activeActionableMine = [];
    const now = new Date();

    for (const t of mine) {
      if (t.status === 'revision_requested') myRevision += 1;
      else if (t.status === 'assigned') myAssigned += 1;
      else if (t.status === 'in_progress') myInProgress += 1;
      else if (t.status === 'pending_review') myPendingReview += 1;

      if (
        t.status === 'revision_requested' ||
        t.status === 'in_progress' ||
        t.status === 'assigned'
      ) {
        activeActionableMine.push(t);
        const dl = getDeadlineStatus(t.deadline_at, now);
        if (dl.hoursRemaining !== null && dl.hoursRemaining <= 48) {
          myNearDeadline += 1;
        }
      }
    }

    const openPoolTasks = validTasks
      .filter((t) => t.status === 'open' && !String(t.assignee_staff_id || '').trim())
      .sort((a, b) => {
        const diff = parseDeadlineMs(a.deadline_at) - parseDeadlineMs(b.deadline_at);
        if (diff !== 0) return diff;
        return String(a.assigned_date || '').localeCompare(String(b.assigned_date || ''));
      });

    const nextUp = [...activeActionableMine]
      .sort((a, b) => {
        const diff = parseDeadlineMs(a.deadline_at) - parseDeadlineMs(b.deadline_at);
        if (diff !== 0) return diff;
        return String(a.assigned_date || '').localeCompare(String(b.assigned_date || ''));
      })
      .slice(0, 3);

    return {
      totalTasks: validTasks.length,
      team: {
        pending_review: Math.max(teamPendingReview, Number(badgeCounts.pending_review_count || 0)),
        rejected: Math.max(teamRejected, Number(badgeCounts.rejected_count || 0)),
        open: Math.max(teamOpen, Number(badgeCounts.open_pool_count || 0)),
        waiting_payout: teamWaitingPayout
      },
      worker: {
        revisionCount: Math.max(myRevision, Number(badgeCounts.revision_count || 0)),
        newAssignedCount: Math.max(myAssigned, Number(badgeCounts.new_assigned_count || 0)),
        openPoolCount: Math.max(openPoolTasks.length, Number(badgeCounts.open_pool_count || 0)),
        openPoolList: openPoolTasks.slice(0, 3),
        inProgressCount: myInProgress,
        pendingReviewCount: myPendingReview,
        nearDeadlineCount: myNearDeadline,
        nextUp
      }
    };
  }, [tasks, currentStaffId, userProfile, badgeCounts]);

  const renderCompensation = (task) => {
    const amount = computeEffectiveAmount(task);
    if (amount > 0) {
      return (
        <span className="font-bold text-slate-800 tabular-nums">
          ฿{amount.toLocaleString()}
        </span>
      );
    }
    const comp = resolveTaskCompensation(task, attendanceRecords);
    if (comp.isDailyWage) {
      return <span className="font-bold text-indigo-700">ค่าตอบแทนรายวัน</span>;
    }
    return <span className="font-bold text-slate-500">รอแจ้งค่าตอบแทน</span>;
  };

  const teamKpiCards = [
    {
      status: 'pending_review',
      label: 'รอตรวจ',
      count: summary.team.pending_review,
      icon: ClipboardCheck,
      cardClass: 'bg-amber-50/80 hover:bg-amber-100/70 border-amber-200/90 text-amber-900',
      iconClass: 'bg-amber-100 text-amber-700',
      countClass: 'text-amber-700'
    },
    {
      status: 'rejected',
      label: 'ถูกปฏิเสธ',
      count: summary.team.rejected,
      icon: AlertTriangle,
      cardClass: 'bg-rose-50/80 hover:bg-rose-100/70 border-rose-200/90 text-rose-900',
      iconClass: 'bg-rose-100 text-rose-700',
      countClass: 'text-rose-700'
    },
    {
      status: 'open',
      label: 'งานว่าง',
      count: summary.team.open,
      icon: Inbox,
      cardClass: 'bg-sky-50/80 hover:bg-sky-100/70 border-sky-200/90 text-sky-900',
      iconClass: 'bg-sky-100 text-sky-700',
      countClass: 'text-sky-700'
    },
    {
      status: 'waiting_payout',
      label: 'รอจ่าย',
      count: summary.team.waiting_payout,
      icon: Wallet,
      cardClass: 'bg-emerald-50/80 hover:bg-emerald-100/70 border-emerald-200/90 text-emerald-900',
      iconClass: 'bg-emerald-100 text-emerald-700',
      countClass: 'text-emerald-700'
    }
  ];

  const hasActionRequired =
    summary.worker.revisionCount > 0 ||
    summary.worker.newAssignedCount > 0 ||
    summary.worker.openPoolCount > 0;

  return (
    <section className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-4">
      {/* Header + Manager Segmented Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
            {activeMode === 'team' ? (
              <Users aria-hidden="true" className="w-5 h-5" />
            ) : (
              <Briefcase aria-hidden="true" className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-black text-slate-900 leading-snug truncate">
              {activeMode === 'team' ? 'ภาพรวมงานทีมเดือนนี้' : 'สรุปงานของฉันเดือนนี้'}
            </h3>
            <p className="text-xs text-slate-500 truncate">
              {activeMode === 'team'
                ? 'ติดตามสถานะงานที่ต้องตรวจและอนุมัติจ่ายของทีม'
                : 'เช็กงานเร่งด่วน งานใหม่ และกำหนดส่งได้ทันที'}
            </p>
          </div>
        </div>

        {canManageTasks && (
          <div
            role="tablist"
            aria-label="สลับมุมมองสรุปงาน"
            className="inline-flex p-1 rounded-2xl bg-slate-100 border border-slate-200/80 self-start sm:self-center shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'mine'}
              onClick={() => setViewMode('mine')}
              className={`min-h-10 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeMode === 'mine'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              งานของฉัน
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'team'}
              onClick={() => setViewMode('team')}
              className={`min-h-10 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeMode === 'team'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ภาพรวมทีม
            </button>
          </div>
        )}
      </div>

      {/* Team Overview Mode */}
      {activeMode === 'team' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {teamKpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.status}
                  type="button"
                  onClick={() => onNavigateTasks?.({ status: card.status })}
                  className={`min-h-[88px] p-3.5 rounded-2xl border text-left flex flex-col justify-between gap-2 transition-all active:scale-[0.98] cursor-pointer ${card.cardClass}`}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="text-xs sm:text-sm font-bold leading-snug">{card.label}</span>
                    <span
                      className={`w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0 ${card.iconClass}`}
                    >
                      <Icon aria-hidden="true" className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-1">
                    <span className={`text-2xl font-black tabular-nums ${card.countClass}`}>
                      {card.count}
                    </span>
                    <span className="text-[11px] font-semibold opacity-75">งาน</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* Worker Mode */
        <div className="space-y-3.5">
          {/* 1. Action Required Strip */}
          {hasActionRequired && (
            <div className="flex flex-wrap items-center gap-2">
              {summary.worker.revisionCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigateTasks?.({ status: 'revision_requested', tab: 'mine' })
                  }
                  className="min-h-11 px-3.5 py-2 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer"
                >
                  <AlertTriangle aria-hidden="true" className="w-4 h-4 text-orange-600 shrink-0" />
                  <span>ส่งกลับแก้ไข {summary.worker.revisionCount} งาน</span>
                </button>
              )}
              {summary.worker.newAssignedCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateTasks?.({ status: 'assigned', tab: 'mine' })}
                  className="min-h-11 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer"
                >
                  <Sparkles aria-hidden="true" className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>งานใหม่รอตอบรับ {summary.worker.newAssignedCount} งาน</span>
                </button>
              )}
              {summary.worker.openPoolCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateTasks?.({ status: 'open', tab: 'open_pool' })}
                  className="min-h-11 px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer"
                >
                  <Inbox aria-hidden="true" className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>มีงานว่าง {summary.worker.openPoolCount} งาน</span>
                </button>
              )}
            </div>
          )}

          {/* 2. Quick Counters (4 slots) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateTasks?.({ status: 'open', tab: 'open_pool' })}
              className={`min-h-[76px] p-2.5 sm:p-3.5 rounded-2xl border text-left flex flex-col justify-between transition-colors active:scale-[0.98] cursor-pointer ${
                summary.worker.openPoolCount > 0
                  ? 'bg-sky-50/80 hover:bg-sky-100/70 border-sky-200/90'
                  : 'bg-slate-50 hover:bg-slate-100/70 border-slate-200/80'
              }`}
            >
              <span
                className={`text-[11px] sm:text-xs font-bold leading-tight ${
                  summary.worker.openPoolCount > 0 ? 'text-sky-800' : 'text-slate-600'
                }`}
              >
                งานว่างรอรับ
              </span>
              <span
                className={`text-lg sm:text-2xl font-black tabular-nums mt-1 ${
                  summary.worker.openPoolCount > 0 ? 'text-sky-700' : 'text-slate-700'
                }`}
              >
                {summary.worker.openPoolCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTasks?.({ status: 'in_progress', tab: 'mine' })}
              className="min-h-[76px] p-2.5 sm:p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 text-left flex flex-col justify-between transition-colors active:scale-[0.98] cursor-pointer"
            >
              <span className="text-[11px] sm:text-xs font-bold text-slate-600 leading-tight">
                กำลังทำ
              </span>
              <span className="text-lg sm:text-2xl font-black text-slate-900 tabular-nums mt-1">
                {summary.worker.inProgressCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTasks?.({ status: 'pending_review', tab: 'mine' })}
              className="min-h-[76px] p-2.5 sm:p-3.5 rounded-2xl bg-slate-50 hover:bg-amber-50/60 border border-slate-200/80 text-left flex flex-col justify-between transition-colors active:scale-[0.98] cursor-pointer"
            >
              <span className="text-[11px] sm:text-xs font-bold text-slate-600 leading-tight">
                รอตรวจสอบ
              </span>
              <span className="text-lg sm:text-2xl font-black text-amber-700 tabular-nums mt-1">
                {summary.worker.pendingReviewCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTasks?.({ tab: 'mine', filter: 'near_deadline' })}
              className={`min-h-[76px] p-2.5 sm:p-3.5 rounded-2xl border text-left flex flex-col justify-between transition-colors active:scale-[0.98] cursor-pointer ${
                summary.worker.nearDeadlineCount > 0
                  ? 'bg-amber-50/70 hover:bg-amber-100/60 border-amber-200/90'
                  : 'bg-slate-50 hover:bg-slate-100/70 border-slate-200/80'
              }`}
            >
              <span className="text-[11px] sm:text-xs font-bold text-slate-600 leading-tight">
                ใกล้เดดไลน์ (≤ 48 ชม.)
              </span>
              <span
                className={`text-lg sm:text-2xl font-black tabular-nums mt-1 ${
                  summary.worker.nearDeadlineCount > 0 ? 'text-amber-700' : 'text-slate-700'
                }`}
              >
                {summary.worker.nearDeadlineCount}
              </span>
            </button>
          </div>

          {/* 3. Open Pool Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-sky-700 uppercase tracking-wide inline-flex items-center gap-1.5">
                <Inbox aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
                <span>งานว่างเปิดรับขณะนี้ ({summary.worker.openPoolCount})</span>
              </h4>
            </div>

            {summary.worker.openPoolList.length > 0 ? (
              <div className="space-y-2">
                {summary.worker.openPoolList.map((task) => {
                  const deadline = getDeadlineStatus(task.deadline_at);
                  const projectName =
                    projectNameMap[String(task.project_id || '')] ||
                    task.project_name ||
                    task.project_id ||
                    'งานทั่วไป';

                  return (
                    <div
                      key={task.id}
                      className="rounded-2xl border border-sky-200/80 bg-sky-50/40 hover:bg-sky-50/70 p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm font-bold text-slate-900 truncate max-w-full">
                            {task.title}
                          </p>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border bg-sky-50 text-sky-700 border-sky-200">
                            เปิดรับ
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
                          <span className="font-medium truncate max-w-[200px] sm:max-w-[260px]">
                            {projectName}
                          </span>
                          <span className="text-slate-300">•</span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-bold ${getDeadlineBadgeClass(
                              deadline.urgency
                            )}`}
                          >
                            <Clock aria-hidden="true" className="w-3 h-3 shrink-0" />
                            <span>{deadline.label}</span>
                          </span>
                          <span className="text-slate-300">•</span>
                          {renderCompensation(task)}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onNavigateTasks?.({ taskId: task.id, tab: 'open_pool' })}
                        className="min-h-11 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <Inbox aria-hidden="true" className="w-3.5 h-3.5" />
                        <span>ดู / รับงาน</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-600">
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Inbox aria-hidden="true" className="w-4 h-4 text-sky-600 shrink-0" />
                  <span className="truncate">ยังไม่มีงานว่างเปิดรับในขณะนี้</span>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTasks?.({ status: 'open', tab: 'open_pool' })}
                  className="min-h-9 px-3 py-1.5 rounded-xl bg-white hover:bg-sky-50 text-sky-700 border border-sky-200/80 text-xs font-bold transition-colors active:scale-[0.98] cursor-pointer shrink-0 whitespace-nowrap"
                >
                  ดูหน้างานว่าง
                </button>
              </div>
            )}
          </div>

          {/* 4. Next Up (Top 3 urgent active tasks) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                งานด่วนที่ต้องดำเนินการ ({summary.worker.nextUp.length})
              </h4>
            </div>

            {summary.worker.nextUp.length > 0 ? (
              <div className="space-y-2">
                {summary.worker.nextUp.map((task) => {
                  const statusMeta = WORK_STATUS_META[task.status] || WORK_STATUS_META.in_progress;
                  const deadline = getDeadlineStatus(task.deadline_at);
                  const projectName =
                    projectNameMap[String(task.project_id || '')] ||
                    task.project_name ||
                    task.project_id ||
                    'งานทั่วไป';

                  return (
                    <div
                      key={task.id}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:bg-slate-50 p-3 sm:p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {task.is_unread && (
                            <span
                              aria-label="มีการอัปเดตใหม่"
                              className="w-2 h-2 rounded-full bg-indigo-500 shrink-0"
                            />
                          )}
                          <p className="text-sm font-bold text-slate-900 truncate max-w-full">
                            {task.title}
                          </p>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.shortLabel}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
                          <span className="font-medium truncate max-w-[200px] sm:max-w-[260px]">
                            {projectName}
                          </span>
                          <span className="text-slate-300">•</span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-bold ${getDeadlineBadgeClass(
                              deadline.urgency
                            )}`}
                          >
                            <Clock aria-hidden="true" className="w-3 h-3 shrink-0" />
                            <span>{deadline.label}</span>
                          </span>
                          <span className="text-slate-300">•</span>
                          {renderCompensation(task)}
                        </div>
                      </div>

                      {/* Quick action buttons */}
                      <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onNavigateTasks?.({ taskId: task.id })}
                          className="min-h-11 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
                        >
                          <BookOpen aria-hidden="true" className="w-3.5 h-3.5 text-indigo-600" />
                          <span>ดูวิธีทำ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigateTasks?.({ taskId: task.id })}
                          className="min-h-11 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
                        >
                          <Send aria-hidden="true" className="w-3.5 h-3.5" />
                          <span>ส่งตรวจงาน</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200/70 bg-slate-50/60 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm text-slate-600">
                <CheckCircle2 aria-hidden="true" className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>ไม่มีงานค้างที่ต้องดำเนินการในขณะนี้</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Footer link */}
      <div className="pt-1 border-t border-slate-100 flex justify-end">
        <button
          type="button"
          onClick={() => onNavigateTasks?.({})}
          className="min-h-11 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50/70 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <span>ดูหน้างานทั้งหมด →</span>
        </button>
      </div>
    </section>
  );
}
