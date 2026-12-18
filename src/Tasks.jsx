import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Plus,
  Sparkles,
  Briefcase,
  User,
  RefreshCw,
  X,
  CalendarDays,
  CheckCircle2,
  Inbox,
  FolderKanban,
  ExternalLink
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
  isSameStaffIdentity,
  resolveTaskCardMedia,
  groupTasksByProject,
  isSafeRemoteMediaUrl,
  isHeldForAssignTask
} from './utils/workHubMath';
import * as workAssignmentService from './services/workAssignmentService';
import { loadTutorialsLocalFirst } from './services/tutorialService';
import { loadAttendanceLocalFirst } from './services/attendanceService';
import { getNowDateString, processImageUrl } from './utils/formatters.jsx';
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
  { key: 'held_draft', label: 'รอจ่ายงาน', activeClass: 'bg-slate-700 text-white border-slate-700' },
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

function ProjectThumb({ src, alt }) {
  const [failedSrc, setFailedSrc] = useState('');
  const imgSrc = src ? processImageUrl(src) : '';
  const showImage = Boolean(imgSrc && failedSrc !== imgSrc);

  return (
    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl overflow-hidden border border-slate-200/80 bg-slate-100 shrink-0 flex items-center justify-center">
      {showImage ? (
        <img
          src={imgSrc}
          alt={alt || 'ภาพโปรเจกต์'}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailedSrc(imgSrc)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-[var(--theme-light)] text-[var(--theme-main)]">
          <FolderKanban className="w-5 h-5" aria-hidden="true" />
        </div>
      )}
    </div>
  );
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
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [remoteProjectThumbs, setRemoteProjectThumbs] = useState({});
  const [collapsedProjects, setCollapsedProjects] = useState(() => new Set());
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

  const tutorialById = useMemo(() => {
    const map = {};
    (Array.isArray(tutorials) ? tutorials : []).forEach((tut) => {
      if (!tut?.id) return;
      map[String(tut.id)] = tut;
    });
    return map;
  }, [tutorials]);

  // Extract strictly non-financial project metadata ONLY (never expose price/profit)
  const activitiesMetaById = useMemo(() => {
    const map = {};
    (Array.isArray(activities) ? activities : []).forEach((proj) => {
      if (!proj?.id) return;
      const id = String(proj.id).trim();
      if (!id) return;
      const candidateImage =
        isSafeRemoteMediaUrl(proj.primary_image_url) ||
        isSafeRemoteMediaUrl(proj.image) ||
        (Array.isArray(proj.images)
          ? proj.images
              .map((item) => isSafeRemoteMediaUrl(typeof item === 'string' ? item : item?.url))
              .find(Boolean) || ''
          : '');
      map[id] = {
        name: proj.name || proj.project || '',
        deliveryDateDisplay: proj.delivery_date_display || proj.deliveryDateDisplay || '',
        image: candidateImage
      };
    });
    return map;
  }, [activities]);

  // Hydrate missing project cover thumbnails from Dexie / bounded non-financial query
  useEffect(() => {
    if (!isActive) return undefined;
    const missingIds = [];
    const seen = new Set();
    for (const task of Array.isArray(tasks) ? tasks : []) {
      const pid = String(task?.project_id || '').trim();
      if (!pid || seen.has(pid)) continue;
      seen.add(pid);
      if (activitiesMetaById[pid]?.image) continue;
      missingIds.push(pid);
    }
    if (missingIds.length === 0) return undefined;
    if (typeof workAssignmentService.loadProjectThumbnailsByIds !== 'function') {
      return undefined;
    }

    let cancelled = false;
    workAssignmentService
      .loadProjectThumbnailsByIds(missingIds)
      .then((fetched) => {
        if (cancelled || !fetched || typeof fetched !== 'object') return;
        setRemoteProjectThumbs((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const [id, entry] of Object.entries(fetched)) {
            const cleanEntry = {
              image: isSafeRemoteMediaUrl(entry?.image) || '',
              name: String(entry?.name || '').trim()
            };
            const cur = prev[id];
            if (!cur || cur.image !== cleanEntry.image || cur.name !== cleanEntry.name) {
              next[id] = cleanEntry;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isActive, tasks, activitiesMetaById]);

  const projectMetaById = useMemo(() => {
    const map = {};
    const allIds = new Set([
      ...Object.keys(activitiesMetaById),
      ...Object.keys(remoteProjectThumbs)
    ]);
    for (const id of allIds) {
      const local = activitiesMetaById[id] || {};
      const remote = remoteProjectThumbs[id] || {};
      map[id] = {
        name: local.name || remote.name || '',
        deliveryDateDisplay: local.deliveryDateDisplay || '',
        image: local.image || remote.image || ''
      };
    }
    return map;
  }, [activitiesMetaById, remoteProjectThumbs]);

  const loadTasksReqRef = useRef(0);

  const fetchScopedTasks = useCallback(
    async ({ force = false, cacheOnly = false, showSpinner = false } = {}) => {
      const reqId = ++loadTasksReqRef.current;
      if (showSpinner) setIsRefreshing(true);
      try {
        const result = await workAssignmentService.loadWorkAssignmentsScopedLocalFirst(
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

  // Load attendance Local-First for daily wage compensation matching
  useEffect(() => {
    if (!isActive) return undefined;
    let cancelled = false;
    const yearMonth = String(anchorDate || '').slice(0, 7);

    const loadAttendance = () => {
      loadAttendanceLocalFirst(
        (rows) => {
          if (!cancelled && Array.isArray(rows)) {
            setAttendanceRecords(rows);
          }
        },
        { yearMonth }
      ).catch(() => {});
    };

    loadAttendance();

    if (typeof window === 'undefined') {
      return () => {
        cancelled = true;
      };
    }

    const handleAttendanceRefresh = () => {
      loadAttendance();
    };

    window.addEventListener('f2u_attendance_updated', handleAttendanceRefresh);
    window.addEventListener('f2u_helper_payroll_updated', handleAttendanceRefresh);

    return () => {
      cancelled = true;
      window.removeEventListener('f2u_attendance_updated', handleAttendanceRefresh);
      window.removeEventListener('f2u_helper_payroll_updated', handleAttendanceRefresh);
    };
  }, [isActive, anchorDate]);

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
      const projName =
        t.project_name || (t.project_id ? projectMetaById[String(t.project_id)]?.name : '') || '';
      return projName === t.project_name ? t : { ...t, project_name: projName };
    });
  }, [tasks, projectMetaById]);

  // Worker partitions
  const myTasks = useMemo(() => {
    if (!currentStaffId) {
      return enrichedTasks.filter((t) => t.status !== 'open' && !isHeldForAssignTask(t));
    }
    return enrichedTasks.filter((t) =>
      isSameStaffIdentity(t.assignee_staff_id, userProfile, staffList)
    );
  }, [enrichedTasks, currentStaffId, userProfile, staffList]);

  const openPoolTasks = useMemo(
    () => enrichedTasks.filter((t) => t.status === 'open' && !t.assignee_staff_id),
    [enrichedTasks]
  );

  // Live status counts for chips
  const statusCounts = useMemo(() => {
    const counts = {};
    const baseList = isManager ? enrichedTasks : myTasks;
    for (const row of baseList) {
      if (isManager && isHeldForAssignTask(row)) {
        counts.held_draft = (counts.held_draft || 0) + 1;
        continue;
      }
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
        if (isManager && statusFilter === 'held_draft') {
          list = list.filter((t) => isHeldForAssignTask(t));
        } else if (isManager && statusFilter === 'assigned') {
          list = list.filter((t) => t.status === 'assigned' && !isHeldForAssignTask(t));
        } else {
          list = list.filter((t) => t.status === statusFilter);
        }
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

  const projectGroups = useMemo(
    () => groupTasksByProject(visibleTasks, { projectMetaById }),
    [visibleTasks, projectMetaById]
  );

  const toggleProjectCollapsed = useCallback((groupKey) => {
    setCollapsedProjects((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) {
        next.delete(groupKey);
      } else {
        next.add(groupKey);
      }
      return next;
    });
  }, []);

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
      const res = await workAssignmentService.claimWorkAssignment(task.id);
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
        {/* Row 1: Primary Tabs / Staff Filter (Left) | Period Switcher + Date Navigator + Count + Refresh (Right) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          {/* Left Slot */}
          {!isManager ? (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:w-auto shrink-0">
              <button
                type="button"
                onClick={() => setWorkerTab('mine')}
                className={`inline-flex items-center justify-center gap-2 min-h-10 sm:min-h-9 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition cursor-pointer whitespace-nowrap ${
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
                className={`inline-flex items-center justify-center gap-2 min-h-10 sm:min-h-9 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition cursor-pointer whitespace-nowrap ${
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
          ) : (
            <div className="w-full lg:w-56 shrink-0 order-2 lg:order-1">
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

          {/* Right Slot: Period Switcher + Date Navigator + Count Pill + Refresh */}
          <div
            className={`flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto lg:justify-end ${
              isManager ? 'order-1 lg:order-2' : ''
            }`}
          >
            {/* 3-Button Period Segmented Switch (STRICTLY day / week / month — NO 'ทั้งหมด') */}
            <div
              role="group"
              aria-label="เลือกช่วงเวลา"
              className="grid grid-cols-3 w-full sm:w-auto sm:inline-flex p-1 rounded-xl bg-slate-100/90 border border-slate-200/80 shrink-0"
            >
              {PERIOD_SCOPES.map((item) => {
                const active = periodScope === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPeriodScope(item.key)}
                    className={`min-h-9 sm:min-h-0 flex items-center justify-center px-3 py-1.5 rounded-lg text-xs sm:text-sm font-extrabold transition-all cursor-pointer whitespace-nowrap ${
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

            {/* Anchor Date Navigator (< [ModernDateTimePicker] > + วันนี้ + Count + Refresh) */}
            <div className="flex items-center gap-1.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => handleShiftPeriod(-1)}
                aria-label="ช่วงเวลาก่อนหน้า"
                className="w-9 h-9 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="flex-1 min-w-0 sm:w-44 sm:flex-none">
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
                  className="h-9 px-2.5 sm:px-3 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200/70 transition cursor-pointer shrink-0 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>วันนี้</span>
                </button>
              )}

              <span className="hidden sm:inline-flex items-center px-3 h-9 rounded-xl bg-slate-100/80 border border-slate-200/70 text-xs font-bold text-slate-700 whitespace-nowrap shrink-0 tabular-nums">
                {visibleTasks.length} รายการ
              </span>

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
        </div>

        {/* Row 2: Status Chips */}
        {!isManager ? (
          workerTab === 'mine' && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {WORKER_STATUS_CHIPS.map((chip) => {
                const active = statusFilter === chip.key;
                const count = statusCounts[chip.key] || 0;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setStatusFilter(active ? '' : chip.key)}
                    className={`inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer shrink-0 whitespace-nowrap ${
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
                  className="inline-flex items-center gap-1 min-h-9 px-3 py-1.5 rounded-full text-xs font-bold bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 transition cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ล้างตัวกรอง</span>
                </button>
              )}
            </div>
          )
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
                  className={`inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer shrink-0 whitespace-nowrap ${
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
                className="inline-flex items-center gap-1 min-h-9 px-3 py-1.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition cursor-pointer shrink-0 whitespace-nowrap"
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
        <div
          className={`grid ${
            isManager
              ? 'grid-cols-2 gap-2.5 sm:gap-4'
              : 'grid-cols-1 sm:grid-cols-2 gap-4'
          } lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5`}
        >
          {[1, 2, 3, 4, 5, 6, 7, 8].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl bg-white border border-slate-200/70 overflow-hidden animate-pulse"
            >
              <div className="px-3.5 pt-3 pb-2.5 flex justify-between">
                <div className="h-5 w-24 bg-slate-100 rounded-md" />
                <div className="h-5 w-16 bg-slate-100 rounded-full" />
              </div>
              <div className="px-3.5">
                <div className="aspect-[4/3] w-full rounded-xl bg-slate-100" />
              </div>
              <div className="p-3.5 space-y-2.5">
                <div className="h-5 w-3/4 bg-slate-100 rounded-md" />
                <div className="h-4 w-1/2 bg-slate-100 rounded-md" />
                <div className="pt-2.5 border-t border-slate-100 flex justify-between">
                  <div className="h-6 w-20 bg-slate-100 rounded-lg" />
                  <div className="h-6 w-16 bg-slate-100 rounded-full" />
                </div>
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
        <div className="space-y-6">
          {projectGroups.map((group) => {
            const isCollapsed = collapsedProjects.has(group.key);
            const heldDraftCount = group.tasks.filter((t) => isHeldForAssignTask(t)).length;
            const openCount = group.tasks.filter(
              (t) => t.status === 'open' && !t.assignee_staff_id
            ).length;
            return (
              <section key={group.key} className="space-y-3" aria-label={group.projectName}>
                {/* Project Header Strip */}
                <div className="rounded-2xl bg-white border border-slate-200/85 px-3.5 sm:px-4 py-3 flex items-start sm:items-center justify-between gap-2.5 sm:gap-3">
                  <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                    <ProjectThumb src={group.projectImage} alt={group.projectName} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {group.projectId && (
                          <span className="px-2 py-0.5 rounded-md bg-[var(--theme-light)] text-[var(--theme-ink)] text-xs font-mono font-bold shrink-0">
                            {group.projectId}
                          </span>
                        )}
                        <h2 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                          {group.projectName}
                        </h2>
                      </div>
                      <div className="flex items-center gap-x-2.5 gap-y-1 flex-wrap text-xs text-slate-500 mt-1">
                        <span className="font-bold text-slate-700 tabular-nums">
                          {group.tasks.length} งาน
                        </span>
                        {group.deliveryDateDisplay && (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <CalendarDays className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                            <span>ส่งมอบ {group.deliveryDateDisplay}</span>
                          </span>
                        )}
                        {group.counts.pending_review > 0 && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-violet-50 text-violet-700 border border-violet-200 tabular-nums">
                            รอตรวจ {group.counts.pending_review}
                          </span>
                        )}
                        {group.counts.rejected > 0 && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 tabular-nums">
                            ปฏิเสธ {group.counts.rejected}
                          </span>
                        )}
                        {isManager && heldDraftCount > 0 && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300 tabular-nums">
                            รอจ่ายงาน {heldDraftCount}
                          </span>
                        )}
                        {openCount > 0 && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 tabular-nums">
                            งานว่าง {openCount}
                          </span>
                        )}
                        {group.counts.waiting_payout > 0 && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                            รอจ่าย {group.counts.waiting_payout}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    {isManager && group.projectId && typeof onOpenProject === 'function' && (
                      <button
                        type="button"
                        onClick={() => onOpenProject(group.projectId)}
                        title="เปิดโปรเจกต์"
                        aria-label="เปิดโปรเจกต์"
                        className="inline-flex items-center justify-center gap-1.5 w-9 sm:w-auto sm:px-3 py-1.5 min-h-9 rounded-xl text-xs font-bold bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/90 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="hidden sm:inline">เปิดโปรเจกต์</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleProjectCollapsed(group.key)}
                      aria-expanded={!isCollapsed}
                      aria-label={isCollapsed ? 'ขยายรายการงาน' : 'ย่อรายการงาน'}
                      className="w-9 h-9 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200/90 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    >
                      {isCollapsed ? (
                        <ChevronDown className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <ChevronUp className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Task Cards Grid */}
                {!isCollapsed && (
                  <div
                    className={`grid ${
                      isManager
                        ? 'grid-cols-2 gap-2.5 sm:gap-4'
                        : 'grid-cols-1 sm:grid-cols-2 gap-4'
                    } lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5`}
                  >
                    {group.tasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        isManager={isManager}
                        staffMap={staffMap}
                        attendanceRecords={attendanceRecords}
                        media={resolveTaskCardMedia(task, { tutorialById })}
                        hideProjectTag={Boolean(group.projectId)}
                        onClick={(clickedTask) => setSelectedTaskId(String(clickedTask.id))}
                        onQuickClaim={!isManager ? handleQuickClaim : null}
                        claimingId={claimingId}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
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
        tutorials={tutorials}
        attendanceRecords={attendanceRecords}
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
          attendanceRecords={attendanceRecords}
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
