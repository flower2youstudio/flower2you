import React, { useMemo, useState } from 'react';
import {
  FolderKanban,
  ExternalLink,
  RefreshCw,
  BookOpen,
  User,
  Sparkles,
  Loader2,
  Plus,
  CheckCircle2
} from 'lucide-react';
import ModalShell from '../common/ModalShell';
import DbCombobox from '../common/DbCombobox';
import ModernDateTimePicker from '../common/ModernDateTimePicker';
import { useModalCloseGuard } from '../../hooks/useModalCloseGuard';
import { createWorkAssignment } from '../../services/workAssignmentService';
import { resolveCurrentStaffId } from '../../utils/workHubMath';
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

  const [assignedDate, setAssignedDate] = useState(() => getNowDateString());
  const [deadlineAt, setDeadlineAt] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitLabel, setUnitLabel] = useState('ชิ้น');
  const [unitRate, setUnitRate] = useState('0');

  const [isSubmitting, setIsSubmitting] = useState(false);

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
      assignedDate,
      deadlineAt,
      quantity,
      unitLabel,
      unitRate
    }),
    [
      selectedProjectId,
      tutorialId,
      title,
      description,
      assigneeStaffId,
      assignedDate,
      deadlineAt,
      quantity,
      unitLabel,
      unitRate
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
    setUnitRate(String(t.default_unit_rate ?? 0));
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
    if (!Number.isFinite(rateNum) || rateNum < 0) {
      onToast?.('ค่าตอบแทนต่อหน่วยต้องไม่ติดลบ', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await createWorkAssignment({
        project_id: selectedProjectId,
        tutorial_id: tutorialId || null,
        title: title.trim(),
        description: description.trim(),
        steps_snapshot: stepsSnapshot,
        media_snapshot: mediaSnapshot,
        assignee_staff_id: assigneeStaffId || null,
        assigned_date: assignedDate.slice(0, 10),
        deadline_at: toIsoOrNull(deadlineAt),
        quantity: qtyNum,
        unit_label: unitLabel.trim() || 'ชิ้น',
        unit_rate: rateNum,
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
                  <strong className="text-slate-900">
                    {safeRate === 0 ? 'รอแจ้งค่าตอบแทน' : formatMoneyTHB(liveTotal)}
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
                  {!assigneeStaffId && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                      <Sparkles className="w-3 h-3" aria-hidden="true" />
                      <span>งานว่าง (เปิดรับทุกคน)</span>
                    </span>
                  )}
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
                    if (!val) setAssigneeStaffId('');
                  }}
                  onSelectOption={(opt) => {
                    setAssigneeStaffId(opt?.value || '');
                    setAssigneeSearchText(opt?.label || '');
                  }}
                />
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

              {/* Quantity / Unit / Rate / Live Total */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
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
              </div>

              {/* Live Total Banner */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-600">
                  สรุปยอดค่าตอบแทนรวม ({safeQty.toLocaleString('th-TH')} {unitLabel || 'ชิ้น'})
                </span>
                {safeRate === 0 ? (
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
