import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Sparkles,
  Briefcase,
  User,
  RefreshCw,
  X,
  CalendarDays,
  CheckCircle2,
  Inbox
} from 'lucide-react';
import HeaderFilterPortal from './components/common/HeaderFilterPortal';
import ModernDateTimePicker from './components/common/ModernDateTimePicker';
import DbCombobox from './components/common/DbCombobox';
import Toast from './components/common/Toast';
import TaskCard from './components/tasks/TaskCard';
import TaskDetailModal from './components/tasks/TaskDetailModal';
import QuickAddTaskModal from './components/tasks/QuickAddTaskModal';
import {
  getScopedPeriodBounds,
  shiftScopedAnchorDate,
  resolveCurrentStaffId,
  isSameStaffIdentity
} from './utils/workHubMath';
import {
  loadWorkAssignmentsScopedLocalFirst,
  claimWorkAssignment
} from './services/workAssignmentService';
import { loadTutorialsLocalFirst } from './services/tutorialService';
import { getNowDateString } from './utils/formatters';
import { sanitizeUserError } from './utils/sanitizeUserError';

const PERIOD_SCOPES = [
  { key: 'day', label: 'รายวัน' },
  { key: 'week', label: 'รายสัปดาห์' },
  { key: 'month', label: 'รายเดือน' }
];

const WORKER_STATUS_CHIPS = [
  { key: 'assigned', label: 'รอตอบรับ' },
  { key: 'in_progress', label: 'กำลังทำ' },
  { key: 'revision_requested', label: 'แก้ไข' },
  { key: 'pending_review', label: 'รอตรวจ' },
  { key: 'waiting_payout', label: 'รอจ่าย' },
  { key: 'paid', label: 'จ่ายสำเร็จ' }
];

const MANAGER_STATUS_CHIPS = [
  { key: 'pending_review', label: 'รอตรวจสอบ', activeClass: 'bg-violet-600 text-white border-violet-600' },
  { key: 'rejected', label: 'ถูกปฏิเสธ', activeClass: 'bg-rose-600 text-white border-rose-600' },
  { key: 'open', label: 'งานว่าง', activeClass: 'bg-amber-500 text-white border-amber-500' },
  { key: 'in_progress', label: 'กำลังทำ', activeClass: 'bg-indigo-600 text-white border-indigo-600' },
  { key: 'revision_requested', label: 'แก้ไข', activeClass: 'bg-orange-600 text-white border-orange-600' },
  { key: 'waiting_payout', label: 'รอจ่าย', activeClass: 'bg-emerald-600 text-white border-emerald-600' },
  { key: 'paid', label: 'จ่ายสำเร็จ', activeClass: 'bg-teal-600 text-white border-teal-600' }
];

function getStaffDisplayName(staff) {
  if (!staff) return '';
  const full = staff.full_name || staff.name || '';
  const nick = staff.nickname || '';
  if (full && nick && full !== nick) return `${full} (${nick})`;
  return full || nick || staff.email || '';
}

function getInitialUrlTaskId() {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('taskId') || '').trim();
  } catch {
    return '';
  }
}

export default function Tasks({
  userProfile = null,
  rolePermissions = {},
  activities = [],
  staffList = [],
  tutorialsDriveFolderId = '',
  slipsDriveFolderId = '',
  driveUploadUrl = '',
  isActive = true,
  initialFilter = null,
  onOpenProject = null,
  showToast = null
}) {
  const isManager = Boolean(rolePermissions?.canManageTasks);
  const currentStaffId = useMemo(
    () => resolveCurrentStaffId(userProfile, staffList),
    [userProfile, staffList]
  );

  // Strict Zero-Egress period state: ONLY 'day' | 'week' | 'month' (default 'month')
  const [periodScope, setPeriodScope] = useState('month');
  const [anchorDate, setAnchorDate] = useState(() => getNowDateString());

  // Data state
  const [tasks, setTasks] = useState([]);
  const [tutorials, setTutorials] = useState([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Filters
  const [workerTab, setWorkerTab] = useState(() =>
    initialFilter?.tab === 'open_pool' ? 'open_pool' : 'mine'
  );
  const [statusFilter, setStatusFilter] = useState(() =>
    initialFilter?.status ? String(initialFilter.status) : ''
  );
  const [staffFilterId, setStaffFilterId] = useState('');
  const [staffFilterSearch, setStaffFilterSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals & Quick Claim
  const [selectedTaskId, setSelectedTaskId] = useState(
    () => (initialFilter?.taskId ? String(initialFilter.taskId) : '') || getInitialUrlTaskId()
  );
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickAddProjectId, setQuickAddProjectId] = useState('');
  const [claimingId, setClaimingId] = useState(null);

  // Local Toast fallback (used only if parent `showToast` is not supplied)
  const [localToast, setLocalToast] = useState(null);

  const notify = useCallback(
    (message, type = 'info') => {
      if (typeof showToast === 'function') {
        showToast(message, type);
      } else {
        setLocalToast({ message, type, id: Date.now() });
      }
    },
    [showToast]
  );

  // Honor external `initialFilter` prop changes cleanly without effect-sync warnings
  const filterKey = initialFilter
    ? `${initialFilter.nonce ?? ''}|${initialFilter.status ?? ''}|${initialFilter.tab ?? ''}|${initialFilter.taskId ?? ''}`
    : '';
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey && filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    if (initialFilter?.tab === 'open_pool' || initialFilter?.tab === 'mine') {
      setWorkerTab(initialFilter.tab);
    }
    if (typeof initialFilter?.status === 'string') {
      setStatusFilter(initialFilter.status);
    }
    if (initialFilter?.taskId) {
      setSelectedTaskId(String(initialFilter.taskId));
    }
  }

  const periodBounds = useMemo(
    () => getScopedPeriodBounds(periodScope, anchorDate),
    [periodScope, anchorDate]
  );

  const staffMap = useMemo(() => {
    const map = {};
    (Array.isArray(staffList) ? staffList : []).forEach((s) => {
      if (!s) return;
      if (s.id) map[String(s.id)] = s;
      if (s.staff_code) map[String(s.staff_code)] = s;
    });
    return map;
  }, [staffList]);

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

  // Map project names ONLY (never expose price/profit to task objects)
  const projectNameById = useMemo(() => {
    const map = {};
    (Array.isArray(activities) ? activities : []).forEach((proj) => {
      if (!proj?.id) return;
      map[String(proj.id)] = proj.name || proj.project || '';
    });
    return map;
  }, [activities]);

  const loadTasksReqRef = useRef(0);

  const fetchScopedTasks = useCallback(
    async ({ force = false, cacheOnly = false, showSpinner = false } = {}) => {
      const reqId = ++loadTasksReqRef.current;
      if (showSpinner) setIsRefreshing(true);
      try {
        const result = await loadWorkAssignmentsScopedLocalFirst(
          { scope: periodScope, anchorDate, force, cacheOnly },
          (partialRows) => {
            if (reqId === loadTasksReqRef.current && Array.isArray(partialRows)) {
              setTasks(partialRows);
              setIsLoadingTasks(false);
            }
          }
        );
        if (reqId === loadTasksReqRef.current && Array.isArray(result)) {
          setTasks(result);
        }
      } catch (err) {
        if (reqId === loadTasksReqRef.current) {
          notify(sanitizeUserError(err, 'ไม่สามารถโหลดรายการงานได้'), 'error');
        }
      } finally {
        if (reqId === loadTasksReqRef.current) {
          setIsLoadingTasks(false);
          setIsRefreshing(false);
        }
      }
    },
    [periodScope, anchorDate, notify]
  );

  const fetchTutorials = useCallback(async ({ force = false, cacheOnly = false } = {}) => {
    try {
      await loadTutorialsLocalFirst(
        (list) => {
          if (Array.isArray(list)) setTutorials(list);
        },
        { force, cacheOnly }
      );
    } catch {
      // Non-blocking
    }
  }, []);

  // Load scoped tasks when active or period changes
  useEffect(() => {
    if (!isActive) return;
    fetchScopedTasks({ force: false });
  }, [isActive, fetchScopedTasks]);

  // Load tutorials once when active
  useEffect(() => {
    if (!isActive) return;
    fetchTutorials({ force: false });
  }, [isActive, fetchTutorials]);

  // Listen to custom events
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const handleTriggerCreate = (e) => {
      if (!isManager) return;
      const projId = e?.detail?.projectId ? String(e.detail.projectId) : '';
      setQuickAddProjectId(projId);
      setIsQuickAddOpen(true);
    };

    const handleWorkHubUpdated = (e) => {
      if (!isActive) return;
      if (e?.detail?.localOnly === true) {
        fetchScopedTasks({ cacheOnly: true });
      } else {
        fetchScopedTasks({ force: false });
      }
    };

    const handleTutorialsUpdated = (e) => {
      if (!isActive) return;
      fetchTutorials({ cacheOnly: Boolean(e?.detail?.localOnly) });
    };

    window.addEventListener('trigger-create-work-task', handleTriggerCreate);
    window.addEventListener('f2u_work_hub_updated', handleWorkHubUpdated);
    window.addEventListener('f2u_tutorials_updated', handleTutorialsUpdated);

    return () => {
      window.removeEventListener('trigger-create-work-task', handleTriggerCreate);
      window.removeEventListener('f2u_work_hub_updated', handleWorkHubUpdated);
      window.removeEventListener('f2u_tutorials_updated', handleTutorialsUpdated);
    };
  }, [isActive, isManager, fetchScopedTasks, fetchTutorials]);

  // Enrich task list with project_name ONLY (no customer financial fields)
  const enrichedTasks = useMemo(() => {
    return (Array.isArray(tasks) ? tasks : []).map((t) => {
      const projName = t.project_name || (t.project_id ? projectNameById[String(t.project_id)] : '') || '';
      return projName === t.project_name ? t : { ...t, project_name: projName };
    });
  }, [tasks, projectNameById]);

  // Worker partitions
  const myTasks = useMemo(() => {
    if (!currentStaffId) return enrichedTasks.filter((t) => t.status !== 'open');
    return enrichedTasks.filter((t) =>
      isSameStaffIdentity(t.assignee_staff_id, userProfile, staffList)
    );
  }, [enrichedTasks, currentStaffId, userProfile, staffList]);

  const openPoolTasks = useMemo(
    () => enrichedTasks.filter((t) => t.status === 'open'),
    [enrichedTasks]
  );

  // Live status counts for chips
  const statusCounts = useMemo(() => {
    const counts = {};
    const baseList = isManager ? enrichedTasks : myTasks;
    for (const row of baseList) {
      const st = row.status || 'open';
      counts[st] = (counts[st] || 0) + 1;
    }
    return counts;
  }, [isManager, enrichedTasks, myTasks]);

  // Filtered visible list
  const visibleTasks = useMemo(() => {
    let list = isManager
      ? enrichedTasks
      : workerTab === 'open_pool'
        ? openPoolTasks
        : myTasks;

    if (isManager || workerTab === 'mine') {
      if (statusFilter) {
        list = list.filter((t) => t.status === statusFilter);
      }
    }

    if (isManager && staffFilterId) {
      const targetStaff = staffMap[staffFilterId];
      const matchCodes = new Set(
        [staffFilterId, targetStaff?.id, targetStaff?.staff_code]
          .map((v) => String(v || '').trim())
          .filter(Boolean)
      );
      list = list.filter(
        (t) => t.assignee_staff_id && matchCodes.has(String(t.assignee_staff_id).trim())
      );
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((t) => {
        const hay = `${t.title || ''} ${t.task_code || ''} ${t.project_id || ''} ${t.project_name || ''}`.toLowerCase();
        return hay.includes(q);
      });
    }

    return list;
  }, [
    isManager,
    enrichedTasks,
    workerTab,
    openPoolTasks,
    myTasks,
    statusFilter,
    staffFilterId,
    staffMap,
    searchQuery
  ]);

  const selectedTaskObj = useMemo(() => {
    if (!selectedTaskId) return null;
    return enrichedTasks.find((t) => String(t.id) === String(selectedTaskId)) || null;
  }, [enrichedTasks, selectedTaskId]);

  const handleShiftPeriod = (delta) => {
    const nextAnchor = shiftScopedAnchorDate(periodScope, anchorDate, delta);
    setAnchorDate(nextAnchor);
  };

  const handlePickerChange = (e) => {
    const val = String(e?.target?.value || '').trim();
    if (!val) {
      setAnchorDate(getNowDateString());
      return;
    }
    if (periodScope === 'month' && /^\d{4}-\d{2}$/.test(val)) {
      setAnchorDate(`${val}-01`);
    } else {
      setAnchorDate(val.slice(0, 10));
    }
  };

  const handleQuickClaim = async (task) => {
    if (!task?.id) return;
    setClaimingId(task.id);
    try {
      const res = await claimWorkAssignment(task.id);
      if (
        res?.ok === false ||
        res?.code === 'ALREADY_CLAIMED' ||
        res?.error === 'ALREADY_CLAIMED' ||
        res?.reason === 'ALREADY_CLAIMED'
      ) {
        notify('งานนี้มีเพื่อนร่วมงานกดรับไปแล้ว', 'warning');
      } else {
        notify(`รับงาน "${task.title || task.task_code}" เรียบร้อยแล้ว`, 'success');
      }
      await fetchScopedTasks({ force: true });
    } catch (err) {
      const rawMsg = String(err?.message || '');
      if (rawMsg.includes('ALREADY_CLAIMED')) {
        notify('งานนี้มีเพื่อนร่วมงานกดรับไปแล้ว', 'warning');
      } else {
        notify(sanitizeUserError(err, 'ไม่สามารถกดรับงานนี้ได้ กรุณาลองใหม่'), 'error');
      }
      await fetchScopedTasks({ force: true });
    } finally {
      setClaimingId(null);
    }
  };

  const handleCloseTaskModal = () => {
    setSelectedTaskId('');
    if (typeof window !== 'undefined' && window.location.search.includes('taskId=')) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('taskId');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      } catch {
        // Ignore history update failures
      }
    }
  };

  const hasActiveFilters = Boolean(statusFilter || staffFilterId || searchQuery.trim());
  const todayStr = getNowDateString();
  const isViewingTodayPeriod =
    todayStr >= periodBounds.startDate && todayStr <= periodBounds.endDate;

  return (
    <div className="w-full min-h-full pb-24 md:pb-8 px-4 sm:px-6 lg:px-8 xl:px-10 pt-4 space-y-4">
      <HeaderFilterPortal
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        placeholder="ค้นหาชื่องาน, รหัสงาน T-xxxx, รหัส/ชื่อโปรเจกต์..."
        active={isActive}
      />

      {/* Compact Full-Width Control Strip */}
      <div className="space-y-3">
        {/* Row 1: Period Switcher + Date Navigator (Left) | Summary Pill + Staff Filter + Refresh + Mobile Add (Right) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* 3-Button Period Segmented Switch (STRICTLY day / week / month — NO 'ทั้งหมด') */}
            <div
              role="group"
              aria-label="เลือกช่วงเวลา"
              className="inline-flex p-1 rounded-xl bg-slate-100/90 border border-slate-200/80 shrink-0"
            >
              {PERIOD_SCOPES.map((item) => {
                const active = periodScope === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPeriodScope(item.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Anchor Date Navigator (< [ModernDateTimePicker] > + วันนี้) */}
            <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
              <button
                type="button"
                onClick={() => handleShiftPeriod(-1)}
                aria-label="ช่วงเวลาก่อนหน้า"
                className="w-9 h-9 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="w-40 sm:w-48">
                <ModernDateTimePicker
                  value={periodScope === 'month' ? anchorDate.slice(0, 7) : anchorDate}
                  onChange={handlePickerChange}
                  pickerType={periodScope === 'month' ? 'month' : 'date'}
                  hasTime={false}
                  compact
                  placeholder="เลือกช่วงเวลา"
                />
              </div>

              <button
                type="button"
                onClick={() => handleShiftPeriod(1)}
                aria-label="ช่วงเวลาถัดไป"
                className="w-9 h-9 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>

              {!isViewingTodayPeriod && (
                <button
                  type="button"
                  onClick={() => setAnchorDate(getNowDateString())}
                  className="h-9 px-3 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200/70 transition cursor-pointer shrink-0 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>วันนี้</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 lg:justify-end">
            <span className="inline-flex items-center px-3 h-9 rounded-xl bg-slate-100/80 border border-slate-200/70 text-xs font-semibold text-slate-600 whitespace-nowrap shrink-0 tabular-nums">
              <span className="font-bold text-slate-800">{periodBounds.label}</span>
              <span className="mx-1.5 text-slate-300">·</span>
              <span>{visibleTasks.length} รายการ</span>
            </span>

            {isManager && (
              <div className="w-full sm:w-56 shrink-0">
                <DbCombobox
                  value={staffFilterSearch}
                  selectedValue={staffFilterId}
                  options={staffComboboxOptions}
                  leftIcon={User}
                  placeholder="กรองตามพนักงาน..."
                  emptyText="ไม่พบรายชื่อพนักงาน"
                  onChange={(val) => {
                    setStaffFilterSearch(val);
                    if (!val) setStaffFilterId('');
                  }}
                  onSelectOption={(opt) => {
                    setStaffFilterId(opt?.value || '');
                    setStaffFilterSearch(opt?.label || '');
                  }}
                />
              </div>
            )}

            <button
              type="button"
              disabled={isRefreshing}
              onClick={() => fetchScopedTasks({ force: true, showSpinner: true })}
              title="รีเฟรชรายการงาน"
              aria-label="รีเฟรชรายการงาน"
              className="w-9 h-9 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 inline-flex items-center justify-center transition cursor-pointer disabled:opacity-50 shrink-0"
            >
              <RefreshCw
                className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-indigo-600' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {/* Row 2: Worker Tabs + Status Pills / Manager Status Pills */}
        {!isManager ? (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setWorkerTab('mine')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition cursor-pointer whitespace-nowrap ${
                  workerTab === 'mine'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Briefcase className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>งานของฉัน</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-black tabular-nums ${
                    workerTab === 'mine'
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {myTasks.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setWorkerTab('open_pool');
                  setStatusFilter('');
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition cursor-pointer whitespace-nowrap ${
                  workerTab === 'open_pool'
                    ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>งานว่างรอรับ</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-black tabular-nums ${
                    workerTab === 'open_pool'
                      ? 'bg-white/20 text-white'
                      : openPoolTasks.length > 0
                        ? 'bg-sky-100 text-sky-800'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {openPoolTasks.length}
                </span>
              </button>
            </div>

            {workerTab === 'mine' && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 flex-1 min-w-0">
                {WORKER_STATUS_CHIPS.map((chip) => {
                  const active = statusFilter === chip.key;
                  const count = statusCounts[chip.key] || 0;
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => setStatusFilter(active ? '' : chip.key)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer shrink-0 whitespace-nowrap ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>{chip.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                          active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('');
                      setSearchQuery('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 transition cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>ล้างตัวกรอง</span>
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {MANAGER_STATUS_CHIPS.map((chip) => {
              const active = statusFilter === chip.key;
              const count = statusCounts[chip.key] || 0;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setStatusFilter(active ? '' : chip.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer shrink-0 whitespace-nowrap ${
                    active
                      ? chip.activeClass
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>{chip.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                      active ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('');
                  setStaffFilterId('');
                  setStaffFilterSearch('');
                  setSearchQuery('');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition cursor-pointer shrink-0 whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ล้างตัวกรอง</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Task Cards Grid / Empty / Loading States */}
      {isLoadingTasks ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((idx) => (
            <div
              key={idx}
              className="h-44 rounded-2xl bg-white border border-slate-200/70 p-4 animate-pulse space-y-3"
            >
              <div className="flex justify-between">
                <div className="h-5 w-32 bg-slate-100 rounded-md" />
                <div className="h-5 w-20 bg-slate-100 rounded-full" />
              </div>
              <div className="h-5 w-3/4 bg-slate-100 rounded-md" />
              <div className="h-4 w-1/2 bg-slate-100 rounded-md" />
              <div className="pt-4 border-t border-slate-100 flex justify-between">
                <div className="h-6 w-24 bg-slate-100 rounded-lg" />
                <div className="h-6 w-20 bg-slate-100 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      ) : visibleTasks.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 py-14 px-6 text-center flex flex-col items-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
            {!isManager && workerTab === 'open_pool' ? (
              <CheckCircle2 className="w-7 h-7 text-emerald-500" />
            ) : (
              <Inbox className="w-7 h-7" />
            )}
          </div>
          <div className="space-y-1 max-w-sm">
            <h3 className="text-base font-extrabold text-slate-800">
              {!isManager && workerTab === 'open_pool'
                ? 'ยังไม่มีงานว่างรอรับในช่วงเวลานี้'
                : hasActiveFilters
                  ? 'ไม่พบรายการงานที่ตรงกับตัวกรอง'
                  : 'ยังไม่มีรายการงานในช่วงเวลานี้'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500">
              {isManager
                ? 'สามารถกดปุ่ม "+ เพิ่มงาน" ด้านบน หรือสลับช่วงเวลาเพื่อดูรายการอื่น'
                : 'ลองสลับช่วงเวลา หรือตรวจดูในแท็บงานว่างรอรับเพื่อรับงานเพิ่มเติม'}
            </p>
          </div>
          {isManager && !hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setQuickAddProjectId('');
                setIsQuickAddOpen(true);
              }}
              className="mt-1 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-extrabold bg-[var(--theme-main)] hover:bg-[var(--theme-hover)] text-[var(--theme-on-main)] shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มงานแรกในช่วงเวลานี้</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
          {visibleTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              isManager={isManager}
              staffMap={staffMap}
              onClick={(clickedTask) => setSelectedTaskId(String(clickedTask.id))}
              onQuickClaim={!isManager ? handleQuickClaim : null}
              claimingId={claimingId}
            />
          ))}
        </div>
      )}

      {/* Task Detail Modal */}
      <TaskDetailModal
        isOpen={Boolean(selectedTaskId)}
        onClose={handleCloseTaskModal}
        taskId={selectedTaskId}
        initialTask={selectedTaskObj}
        userProfile={userProfile}
        rolePermissions={rolePermissions}
        staffList={staffList}
        driveFolderId={tutorialsDriveFolderId}
        slipsDriveFolderId={slipsDriveFolderId}
        driveUploadUrl={driveUploadUrl}
        onChanged={() => fetchScopedTasks({ force: true })}
        onToast={notify}
        onOpenProject={
          typeof onOpenProject === 'function'
            ? (projId) => {
                handleCloseTaskModal();
                onOpenProject(projId);
              }
            : null
        }
      />

      {/* Quick Add Task Modal (Manager Only) */}
      {isManager && (
        <QuickAddTaskModal
          isOpen={isQuickAddOpen}
          onClose={() => {
            setIsQuickAddOpen(false);
            setQuickAddProjectId('');
          }}
          initialProjectId={quickAddProjectId}
          activities={activities}
          staffList={staffList}
          tutorials={tutorials}
          userProfile={userProfile}
          onCreated={() => fetchScopedTasks({ force: true })}
          onOpenProject={
            typeof onOpenProject === 'function'
              ? (projId) => {
                  setIsQuickAddOpen(false);
                  setQuickAddProjectId('');
                  onOpenProject(projId);
                }
              : null
          }
          onToast={notify}
        />
      )}

      {/* Local Toast fallback */}
      {localToast && (
        <Toast
          key={localToast.id}
          message={localToast.message}
          type={localToast.type}
          onClose={() => setLocalToast(null)}
        />
      )}
    </div>
  );
}
