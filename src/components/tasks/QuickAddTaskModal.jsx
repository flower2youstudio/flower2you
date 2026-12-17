import React, { useEffect, useMemo, useState } from 'react';
import {
  FolderKanban,
  ExternalLink,
  RefreshCw,
  BookOpen,
  User,
  Sparkles,
  Loader2,
  Plus,
  CheckCircle2,
  Clock
} from 'lucide-react';
import ModalShell from '../common/ModalShell';
import DbCombobox from '../common/DbCombobox';
import ModernDateTimePicker from '../common/ModernDateTimePicker';
import StatusDropdown from '../common/StatusDropdown';
import { useModalCloseGuard } from '../../hooks/useModalCloseGuard';
import { createWorkAssignment } from '../../services/workAssignmentService';
import { loadAttendanceLocalFirst } from '../../services/attendanceService';
import {
  resolveCurrentStaffId,
  isActiveAttendanceForDailyWage,
  formatAttendanceMatchLabel
} from '../../utils/workHubMath';
import { getNowDateString } from '../../utils/formatters';
import { sanitizeUserError } from '../../utils/sanitizeUserError';

function formatMoneyTHB(amount) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return '฿0';
  return `฿${num.toLocaleString('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

function getStaffDisplayName(staff) {
  if (!staff) return '';
  const full = staff.full_name || staff.name || '';
  const nick = staff.nickname || '';
  if (full && nick && full !== nick) return `${full} (${nick})`;
  return full || nick || staff.email || '';
}

function toIsoOrNull(localDateTimeValue) {
  if (!localDateTimeValue) return null;
  const d = new Date(localDateTimeValue);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function QuickAddTaskModalBody({
  isOpen,
  onClose,
  initialProjectId = '',
  activities = [],
  staffList = [],
  tutorials = [],
  attendanceRecords = [],
  userProfile = null,
  onCreated = null,
  onOpenProject = null,
  onToast = null
}) {
  const initialProjectObj = useMemo(() => {
    if (!initialProjectId) return null;
    const target = String(initialProjectId).trim();
    return (
      (Array.isArray(activities) ? activities : []).find(
        (a) => String(a?.id || '').trim() === target
      ) || null
    );
  }, [initialProjectId, activities]);

  // Step 1: Project Selection
  const [selectedProjectId, setSelectedProjectId] = useState(
    initialProjectId ? String(initialProjectId).trim() : ''
  );
  const [selectedProjectInfo, setSelectedProjectInfo] = useState(() =>
    initialProjectObj
      ? {
          id: String(initialProjectObj.id),
          name: initialProjectObj.name || initialProjectObj.project || String(initialProjectObj.id),
          artist: initialProjectObj.artist_name || initialProjectObj.artist || '',
          customer: initialProjectObj.customer_name || initialProjectObj.customer || ''
        }
      : initialProjectId
        ? { id: String(initialProjectId).trim(), name: String(initialProjectId).trim(), artist: '', customer: '' }
        : null
  );
  const [projectSearchText, setProjectSearchText] = useState(
    initialProjectObj
      ? initialProjectObj.name || initialProjectObj.project || String(initialProjectObj.id)
      : ''
  );
  const [isChangingProject, setIsChangingProject] = useState(!initialProjectId);

  // Step 2: Task Details
  const [tutorialId, setTutorialId] = useState('');
  const [tutorialSearchText, setTutorialSearchText] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [stepsSnapshot, setStepsSnapshot] = useState([]);
  const [mediaSnapshot, setMediaSnapshot] = useState([]);

  const [assigneeStaffId, setAssigneeStaffId] = useState('');
  const [assigneeSearchText, setAssigneeSearchText] = useState('');
  const [holdForAssign, setHoldForAssign] = useState(false);

  const [assignedDate, setAssignedDate] = useState(() => getNowDateString());
  const [deadlineAt, setDeadlineAt] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitLabel, setUnitLabel] = useState('ชิ้น');
  const [unitRate, setUnitRate] = useState('0');
  const [compensationType, setCompensationType] = useState('piece_rate');
  const [attendanceId, setAttendanceId] = useState('');
  const [attendanceDate, setAttendanceDate] = useState('');
  const [localAttendance, setLocalAttendance] = useState([]);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasPropAttendance = Array.isArray(attendanceRecords) && attendanceRecords.length > 0;

  useEffect(() => {
    if (!isOpen || hasPropAttendance) return undefined;
    let cancelled = false;
    loadAttendanceLocalFirst(
      (rows) => {
        if (!cancelled && Array.isArray(rows)) {
          setLocalAttendance(rows);
        }
      },
      { yearMonth: String(assignedDate || '').slice(0, 7) }
    ).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, hasPropAttendance, assignedDate]);

  const effectiveAttendance = useMemo(
    () => (hasPropAttendance ? attendanceRecords : localAttendance),
    [hasPropAttendance, attendanceRecords, localAttendance]
  );

  const staffAttendanceRows = useMemo(() => {
    const cleanStaffId = String(assigneeStaffId || '').trim();
    if (!cleanStaffId) return [];
    return effectiveAttendance
      .filter(
        (r) =>
          r &&
          String(r.staff_id || '').trim() === cleanStaffId &&
          isActiveAttendanceForDailyWage(r)
      )
      .sort((a, b) => String(b?.work_date || '').localeCompare(String(a?.work_date || '')));
  }, [effectiveAttendance, assigneeStaffId]);

  const staffAttendanceOptions = useMemo(() => {
    const base = [
      {
        value: '',
        label: 'ไม่ระบุวันเข้างาน (เหมารายวันทั่วไป)',
        color: 'bg-slate-100 text-slate-700 border-slate-200',
        dotColor: 'bg-slate-400',
        workDate: ''
      }
    ];
    return base.concat(
      staffAttendanceRows.map((r) => ({
        value: String(r.id),
        label: formatAttendanceMatchLabel(r),
        color: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        dotColor: r.status === 'pending' ? 'bg-amber-500' : 'bg-emerald-500',
        workDate: String(r.work_date || '').slice(0, 10)
      }))
    );
  }, [staffAttendanceRows]);

  const sameDayAttendance = useMemo(() => {
    const cleanDate = String(assignedDate || '').slice(0, 10);
    if (!cleanDate || staffAttendanceRows.length === 0) return null;
    return (
      staffAttendanceRows.find((r) => String(r.work_date || '').slice(0, 10) === cleanDate) || null
    );
  }, [staffAttendanceRows, assignedDate]);

  const tutorialOptions = useMemo(() => {
    return (Array.isArray(tutorials) ? tutorials : [])
      .filter((t) => t && t.is_active !== false && t.title)
      .map((t) => {
        const rateNum = Number(t.default_unit_rate || 0);
        const uLabel = t.unit_label || 'ชิ้น';
        return {
          id: String(t.id),
          value: String(t.id),
          label: t.title,
          badge: t.code || t.category || '',
          sublabel:
            rateNum > 0
              ? `ค่าตอบแทนมาตรฐาน ${formatMoneyTHB(rateNum)} / ${uLabel}`
              : `หน่วยนับ: ${uLabel} · รอแจ้งค่าตอบแทน`,
          keywords: `${t.title} ${t.code || ''} ${t.category || ''} ${t.description || ''}`,
          raw: t
        };
      });
  }, [tutorials]);

  const staffOptions = useMemo(() => {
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

  const watchValues = useMemo(
    () => ({
      selectedProjectId,
      tutorialId,
      title,
      description,
      assigneeStaffId,
      holdForAssign,
      assignedDate,
      deadlineAt,
      quantity,
      unitLabel,
      unitRate,
      compensationType,
      attendanceId,
      attendanceDate
    }),
    [
      selectedProjectId,
      tutorialId,
      title,
      description,
      assigneeStaffId,
      holdForAssign,
      assignedDate,
      deadlineAt,
      quantity,
      unitLabel,
      unitRate,
      compensationType,
      attendanceId,
      attendanceDate
    ]
  );

  const { requestClose, closeConfirmDialog } = useModalCloseGuard({
    isOpen,
    onClose,
    shouldConfirm: true,
    watch: watchValues,
    disabled: isSubmitting
  });

  const qtyNum = Number(quantity);
  const rateNum = Number(unitRate);
  const safeQty = Number.isFinite(qtyNum) && qtyNum > 0 ? qtyNum : 0;
  const safeRate = Number.isFinite(rateNum) && rateNum >= 0 ? rateNum : 0;
  const liveTotal = Math.round(safeQty * safeRate * 100) / 100;

  const handleSelectProject = (opt) => {
    if (!opt) {
      setSelectedProjectId('');
      setSelectedProjectInfo(null);
      setIsChangingProject(true);
      return;
    }
    const raw = opt.raw || {};
    const projId = String(opt.value || raw.id || '').trim();
    setSelectedProjectId(projId);
    setSelectedProjectInfo({
      id: projId,
      name: opt.label || raw.name || raw.project || projId,
      artist: raw.artist_name || raw.artist || '',
      customer: raw.customer_name || raw.customer || ''
    });
    setProjectSearchText(opt.label || projId);
    setIsChangingProject(false);
  };

  const handleSelectTutorial = (opt) => {
    if (!opt) {
      setTutorialId('');
      setTutorialSearchText('');
      setStepsSnapshot([]);
      setMediaSnapshot([]);
      return;
    }
    const t = opt.raw || {};
    setTutorialId(String(t.id || opt.value || ''));
    setTutorialSearchText(t.title || opt.label || '');
    setTitle(t.title || opt.label || '');
    setUnitLabel(t.unit_label || 'ชิ้น');
    if (compensationType !== 'daily_wage') {
      setUnitRate(String(t.default_unit_rate ?? 0));
    }
    setDescription(t.description || '');
    setStepsSnapshot(Array.isArray(t.steps) ? t.steps : []);
    setMediaSnapshot(Array.isArray(t.media_items) ? t.media_items : []);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedProjectId) {
      onToast?.('กรุณาเลือกโปรเจกต์ก่อนมอบหมายงาน', 'warning');
      return;
    }
    if (!title.trim()) {
      onToast?.('กรุณาระบุชื่องานที่มอบหมาย', 'warning');
      return;
    }
    if (!assignedDate) {
      onToast?.('กรุณาเลือกวันที่จ่ายงาน', 'warning');
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      onToast?.('จำนวนชิ้นงานต้องมากกว่า 0', 'warning');
      return;
    }
    if (compensationType !== 'daily_wage' && (!Number.isFinite(rateNum) || rateNum < 0)) {
      onToast?.('ค่าตอบแทนต่อหน่วยต้องไม่ติดลบ', 'warning');
      return;
    }

    const isHold = Boolean(holdForAssign && !assigneeStaffId);

    setIsSubmitting(true);
    try {
      const created = await createWorkAssignment({
        project_id: selectedProjectId,
        tutorial_id: tutorialId || null,
        title: title.trim(),
        description: description.trim(),
        steps_snapshot: stepsSnapshot,
        media_snapshot: mediaSnapshot,
        assignee_staff_id: isHold ? null : assigneeStaffId || null,
        hold_for_assign: isHold,
        assigned_date: assignedDate.slice(0, 10),
        deadline_at: toIsoOrNull(deadlineAt),
        quantity: qtyNum,
        unit_label: unitLabel.trim() || 'ชิ้น',
        unit_rate: compensationType === 'daily_wage' ? 0 : rateNum,
        compensation_type: compensationType,
        attendance_id: compensationType === 'daily_wage' && !isHold ? attendanceId || null : null,
        attendance_date:
          compensationType === 'daily_wage' && !isHold ? attendanceDate || null : null,
        created_by: resolveCurrentStaffId(userProfile, staffList) || undefined
      });
      onToast?.('สร้างใบมอบหมายงานเรียบร้อยแล้ว', 'success');
      onCreated?.(created);
      onClose?.();
    } catch (err) {
      onToast?.(
        sanitizeUserError(err, 'ไม่สามารถสร้างใบมอบหมายงานได้ กรุณาลองใหม่'),
        'error'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <ModalShell
        isOpen={isOpen}
        onClose={requestClose}
        closeOnBackdrop={false}
        size="max-w-2xl"
        title="มอบหมายงานใหม่"
        subtitle="เลือกโปรเจกต์แล้วกรอกรายละเอียดชิ้นงานในหน้าต่างเดียว"
        footer={
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs text-slate-500 font-semibold hidden sm:block">
              {selectedProjectId ? (
                <span>
                  ยอดค่าตอบแทน:{' '}
                  <strong className={compensationType === 'daily_wage' ? 'text-indigo-700' : 'text-slate-900'}>
                    {compensationType === 'daily_wage'
                      ? 'ค่าตอบแทนรายวัน'
                      : safeRate === 0
                        ? 'รอแจ้งค่าตอบแทน'
                        : formatMoneyTHB(liveTotal)}
                  </strong>
                </span>
              ) : (
                <span>ขั้นตอนที่ 1/2: เลือกโปรเจกต์ที่ต้องการผูกงาน</span>
              )}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={requestClose}
                className="px-4 py-2.5 rounded-xl text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                form="quick-add-task-form"
                disabled={isSubmitting || !selectedProjectId || !title.trim()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-extrabold bg-[var(--theme-main)] hover:bg-[var(--theme-hover)] text-[var(--theme-on-main)] shadow-sm transition active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>บันทึกและจ่ายงาน</span>
              </button>
            </div>
          </div>
        }
      >
        <form id="quick-add-task-form" onSubmit={handleSubmit} className="space-y-5">
          {/* STEP 1: Mandatory Project Selector */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <span
                className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 ${
                  selectedProjectId
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-indigo-600 text-white'
                }`}
              >
                {selectedProjectId ? <CheckCircle2 className="w-4 h-4" /> : '1'}
              </span>
              <span className="text-sm font-extrabold text-slate-900">
                เลือกโปรเจกต์ / งานหลัก <span className="text-rose-500">*</span>
              </span>
            </div>

            {selectedProjectId && !isChangingProject ? (
              <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[11px] font-mono font-bold shrink-0">
                      {selectedProjectInfo?.id || selectedProjectId}
                    </span>
                    <span className="text-sm font-extrabold text-slate-900 truncate">
                      {selectedProjectInfo?.name || selectedProjectId}
                    </span>
                  </div>
                  {(selectedProjectInfo?.artist || selectedProjectInfo?.customer) && (
                    <p className="text-xs text-slate-600 mt-1 truncate">
                      {[
                        selectedProjectInfo.artist ? `ศิลปิน: ${selectedProjectInfo.artist}` : '',
                        selectedProjectInfo.customer ? `ลูกค้า: ${selectedProjectInfo.customer}` : ''
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {typeof onOpenProject === 'function' && (
                    <button
                      type="button"
                      onClick={() => {
                        const pid = selectedProjectId;
                        onClose?.();
                        onOpenProject(pid);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-50 transition cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>เปิดหน้าโปรเจกต์เต็ม</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsChangingProject(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 transition cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>เปลี่ยนโปรเจกต์</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <DbCombobox
                  dbTable="projects"
                  options={activities}
                  value={projectSearchText}
                  selectedValue={selectedProjectId}
                  leftIcon={FolderKanban}
                  placeholder="พิมพ์รหัส P-xxxx หรือชื่อโปรเจกต์เพื่อค้นหา..."
                  onChange={(val) => {
                    setProjectSearchText(val);
                    if (!val) {
                      setSelectedProjectId('');
                      setSelectedProjectInfo(null);
                    }
                  }}
                  onSelectOption={handleSelectProject}
                />
                <p className="text-xs text-slate-500">
                  เรียงโปรเจกต์ล่าสุดขึ้นก่อน สามารถค้นหาจากรหัสโปรเจกต์ ชื่อโปรเจกต์ ศิลปิน หรือลูกค้าได้
                </p>
              </div>
            )}
          </div>

          {/* STEP 2: Revealed immediately in the SAME modal once a project is selected */}
          {selectedProjectId && (
            <div className="pt-4 border-t border-slate-100 space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                  2
                </span>
                <span className="text-sm font-extrabold text-slate-900">
                  รายละเอียดงานและค่าตอบแทน
                </span>
              </div>

              {/* Tutorial Picker */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  เลือกจากรายการย่อย / วิธีทำ — กรอกข้อมูลให้อัตโนมัติ
                </label>
                <DbCombobox
                  value={tutorialSearchText}
                  selectedValue={tutorialId}
                  options={tutorialOptions}
                  leftIcon={BookOpen}
                  placeholder="ค้นหารายการย่อย / วิธีทำ (ไม่บังคับ หรือพิมพ์ชื่องานเองด้านล่าง)..."
                  emptyText="ไม่พบรายการย่อย / วิธีทำที่ตรงกัน (พิมพ์ชื่องานเองในช่องด้านล่างได้เลย)"
                  onChange={(val) => {
                    setTutorialSearchText(val);
                    if (!val) {
                      setTutorialId('');
                      setStepsSnapshot([]);
                      setMediaSnapshot([]);
                    }
                  }}
                  onSelectOption={handleSelectTutorial}
                />
              </div>

              {/* Task Title */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  ชื่องานที่มอบหมาย <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="เช่น พับดอกกุหลาบแบงก์ 100 จำนวน 50 ดอก"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              {/* Assignee Picker */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="block text-xs font-bold text-slate-700">
                    พนักงานที่รับผิดชอบ
                  </label>
                  {!assigneeStaffId &&
                    (holdForAssign ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        <span>รอจ่ายงาน (ซ่อนจากพนักงาน)</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        <span>งานว่าง (เปิดรับทุกคน)</span>
                      </span>
                    ))}
                </div>
                <DbCombobox
                  value={assigneeSearchText}
                  selectedValue={assigneeStaffId}
                  options={staffOptions}
                  leftIcon={User}
                  placeholder="เว้นว่างไว้เพื่อปล่อยเป็นงานว่าง (เปิดรับทุกคน) หรือเลือกพนักงาน..."
                  emptyText="ไม่พบรายชื่อพนักงาน"
                  onChange={(val) => {
                    setAssigneeSearchText(val);
                    if (!val) {
                      setAssigneeStaffId('');
                      setAttendanceId('');
                      setAttendanceDate('');
                    }
                  }}
                  onSelectOption={(opt) => {
                    const nextId = opt?.value || '';
                    setAssigneeStaffId(nextId);
                    setAssigneeSearchText(opt?.label || '');
                    if (nextId) {
                      setHoldForAssign(false);
                    }
                    if (nextId !== assigneeStaffId) {
                      if (compensationType === 'daily_wage' && nextId) {
                        const cleanDate = String(assignedDate || '').slice(0, 10);
                        const todayDate = getNowDateString();
                        const staffRows = effectiveAttendance
                          .filter(
                            (r) =>
                              r &&
                              String(r.staff_id || '').trim() === String(nextId).trim() &&
                              isActiveAttendanceForDailyWage(r)
                          )
                          .sort((a, b) =>
                            String(b?.work_date || '').localeCompare(String(a?.work_date || ''))
                          );
                        const matched =
                          staffRows.find(
                            (r) => String(r.work_date || '').slice(0, 10) === cleanDate
                          ) ||
                          staffRows.find(
                            (r) => String(r.work_date || '').slice(0, 10) === todayDate
                          ) ||
                          null;
                        setAttendanceId(matched ? String(matched.id) : '');
                        setAttendanceDate(
                          matched ? String(matched.work_date || '').slice(0, 10) : ''
                        );
                      } else {
                        setAttendanceId('');
                        setAttendanceDate('');
                      }
                    }
                  }}
                />
                <label className="mt-1.5 flex items-start gap-2 px-2.5 py-2 rounded-xl border border-slate-200/90 bg-slate-50/70 hover:bg-slate-100/70 transition cursor-pointer">
                  <input
                    type="checkbox"
                    checked={holdForAssign}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setHoldForAssign(checked);
                      if (checked) {
                        setAssigneeStaffId('');
                        setAssigneeSearchText('');
                        setAttendanceId('');
                        setAttendanceDate('');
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

              {/* Dates Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    วันที่จ่ายงาน <span className="text-rose-500">*</span>
                  </label>
                  <ModernDateTimePicker
                    value={assignedDate}
                    onChange={(e) => setAssignedDate(e?.target?.value || '')}
                    hasTime={false}
                    placeholder="เลือกวันที่จ่ายงาน"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    เดดไลน์ (กำหนดส่งมอบ)
                  </label>
                  <ModernDateTimePicker
                    value={deadlineAt}
                    onChange={(e) => setDeadlineAt(e?.target?.value || '')}
                    hasTime={true}
                    placeholder="เลือกวันเวลาส่งมอบ"
                  />
                </div>
              </div>

              {/* Compensation Mode Toggle */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  รูปแบบค่าตอบแทน
                </label>
                <div
                  role="group"
                  aria-label="รูปแบบค่าตอบแทน"
                  className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200/80"
                >
                  <button
                    type="button"
                    aria-pressed={compensationType === 'piece_rate'}
                    onClick={() => {
                      setCompensationType('piece_rate');
                      setAttendanceId('');
                      setAttendanceDate('');
                    }}
                    className={`px-3 py-2 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                      compensationType === 'piece_rate'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    รายชิ้น
                  </button>
                  <button
                    type="button"
                    aria-pressed={compensationType === 'daily_wage'}
                    onClick={() => {
                      setCompensationType('daily_wage');
                      setUnitRate('0');
                      if (!attendanceId) {
                        const todayDate = getNowDateString();
                        const autoMatch =
                          sameDayAttendance ||
                          staffAttendanceRows.find(
                            (r) => String(r.work_date || '').slice(0, 10) === todayDate
                          ) ||
                          null;
                        if (autoMatch) {
                          setAttendanceId(String(autoMatch.id));
                          setAttendanceDate(String(autoMatch.work_date || '').slice(0, 10));
                        }
                      }
                    }}
                    className={`px-3 py-2 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                      compensationType === 'daily_wage'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    ค่าตอบแทนรายวัน
                  </button>
                </div>
              </div>

              {/* Quantity / Unit / Rate */}
              <div
                className={`grid gap-3 ${
                  compensationType === 'daily_wage' ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'
                }`}
              >
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    จำนวน <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">หน่วยนับ</label>
                  <input
                    type="text"
                    value={unitLabel}
                    onChange={(e) => setUnitLabel(e.target.value)}
                    placeholder="ชิ้น / ดอก / ช่อ"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                {compensationType !== 'daily_wage' && (
                  <div className="space-y-1.5 col-span-2 sm:col-span-1">
                    <label className="block text-xs font-bold text-slate-700">
                      ค่าตอบแทน/หน่วย (฿)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={unitRate}
                      onChange={(e) => setUnitRate(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 tabular-nums"
                    />
                  </div>
                )}
              </div>

              {compensationType === 'daily_wage' && (
                <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200/80 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-indigo-800">
                    <Clock className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
                    <span>รวมอยู่ในค่าแรงรายวันแล้ว · ไม่คิดต้นทุนรายชิ้นซ้ำ</span>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      จับคู่วันเข้า-ออกงาน
                    </label>
                    <StatusDropdown
                      size="sm"
                      ariaLabel="วันเข้างานที่จับคู่"
                      value={attendanceId}
                      options={staffAttendanceOptions}
                      onChange={(val) => {
                        const selected = staffAttendanceOptions.find(
                          (opt) => String(opt.value) === String(val)
                        );
                        setAttendanceId(val || '');
                        setAttendanceDate(selected?.workDate || '');
                      }}
                    />
                    {!assigneeStaffId ? (
                      <p className="text-[11px] font-medium text-indigo-700/80">
                        เลือกพนักงานที่รับผิดชอบด้านบน เพื่อเลือกวันเข้า-ออกงานที่ต้องการจับคู่
                      </p>
                    ) : staffAttendanceRows.length === 0 ? (
                      <p className="text-[11px] font-medium text-indigo-700/80">
                        ยังไม่พบประวัติลงเวลาเข้างานของพนักงานคนนี้ สามารถบันทึกเป็นเหมารายวันทั่วไปได้
                      </p>
                    ) : null}
                  </div>
                </div>
              )}

              {compensationType === 'piece_rate' && safeRate === 0 && sameDayAttendance && (
                <div className="px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-700 flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0" aria-hidden="true" />
                  <span>
                    พบเวลาเข้างาน {formatAttendanceMatchLabel(sameDayAttendance)} — ระบบจะจับคู่เป็นค่าตอบแทนรายวันให้อัตโนมัติ
                  </span>
                </div>
              )}

              {/* Live Total Banner */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-600">
                  สรุปยอดค่าตอบแทนรวม ({safeQty.toLocaleString('th-TH')} {unitLabel || 'ชิ้น'})
                </span>
                {compensationType === 'daily_wage' ? (
                  <span className="px-2.5 py-1 rounded-lg text-xs font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200">
                    ค่าตอบแทนรายวัน
                  </span>
                ) : safeRate === 0 ? (
                  <span className="px-2.5 py-1 rounded-lg text-xs font-extrabold bg-amber-50 text-amber-800 border border-amber-200">
                    รอแจ้งค่าตอบแทน
                  </span>
                ) : (
                  <span className="text-base font-black text-emerald-700 tabular-nums">
                    {formatMoneyTHB(liveTotal)}
                  </span>
                )}
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  รายละเอียดเพิ่มเติม / ข้อควรระวัง
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="ระบุโทนสี วัสดุ หรือหมายเหตุพิเศษสำหรับพนักงาน..."
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </div>
          )}
        </form>
      </ModalShell>

      {closeConfirmDialog}
    </>
  );
}

export default function QuickAddTaskModal(props) {
  if (!props.isOpen) return null;
  return (
    <QuickAddTaskModalBody
      key={`${props.initialProjectId || 'pick'}`}
      {...props}
    />
  );
}
