import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Plus,
  Pencil,
  Trash2,
  Eye,
  Sparkles,
  User,
  UserPlus,
  Clock,
  CalendarDays,
  AlertCircle,
  Loader2,
  Check,
  X,
  BookOpen
} from 'lucide-react';
import DbCombobox from '../common/DbCombobox';
import ModernDateTimePicker from '../common/ModernDateTimePicker';
import ConfirmDialog from '../common/ConfirmDialog';
import {
  WORK_STATUS_META,
  computeEffectiveAmount,
  sumActiveWorkAssignmentsCost,
  getDeadlineStatus,
  resolveCurrentStaffId
} from '../../utils/workHubMath';
import {
  createWorkAssignment,
  updateWorkAssignment,
  deleteWorkAssignment,
  transitionWorkAssignment
} from '../../services/workAssignmentService';
import { formatDate, getNowDateString } from '../../utils/formatters';
import { sanitizeUserError } from '../../utils/sanitizeUserError';

function formatMoneyTHB(amount) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return '฿0';
  return `฿${num.toLocaleString('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

function formatThaiShortDate(dateStr) {
  if (!dateStr) return '-';
  const clean = String(dateStr).slice(0, 10);
  const formatted = formatDate(`${clean}T00:00:00`);
  return formatted ? formatted.split(' ')[0] : clean;
}

function toLocalDateTimeInput(isoValue) {
  if (!isoValue) return '';
  const d = new Date(isoValue);
  if (Number.isNaN(d.getTime())) return '';
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
}

function toIsoOrNull(localValue) {
  if (!localValue) return null;
  const d = new Date(localValue);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function normalizeStaffEntries(staffOptions) {
  const list = Array.isArray(staffOptions) ? staffOptions : [];
  return list
    .filter((item) => item && item.is_active !== false)
    .map((item) => {
      if (typeof item === 'string') {
        return { id: item, value: item, label: item, badge: '', sublabel: '', keywords: item, raw: item };
      }
      const raw = item.raw || item;
      const id = String(item.value ?? item.id ?? raw.id ?? '').trim();
      const full = raw.full_name || raw.name || item.label || '';
      const nick = raw.nickname || '';
      const label =
        item.label ||
        (full && nick && full !== nick ? `${full} (${nick})` : full || nick || id);
      if (!id || !label) return null;
      return {
        id,
        value: id,
        label,
        badge: item.badge || raw.role || '',
        sublabel: item.sublabel || raw.phone || '',
        keywords: `${label} ${full} ${nick} ${raw.phone || ''}`,
        raw
      };
    })
    .filter(Boolean);
}

function createEmptyDraft() {
  return {
    assigned_date: getNowDateString(),
    deadline_at: '',
    assignee_staff_id: '',
    assignee_label: '',
    tutorial_id: '',
    title: '',
    description: '',
    steps_snapshot: [],
    media_snapshot: [],
    quantity: '1',
    unit_label: 'ชิ้น',
    unit_rate: '0'
  };
}

export default function ProjectWorkAssignmentsSection({
  projectId = null,
  isNewProject = false,
  assignments = [],
  onChangeAssignments = null,
  staffOptions = [],
  tutorials = [],
  disabled = false,
  canManageTasks = false,
  userProfile = null,
  onToast = null,
  onOpenTaskDetail = null
}) {
  const isLocalMode = Boolean(isNewProject || !projectId);
  const canEdit = Boolean(canManageTasks && !disabled);
  const safeAssignments = useMemo(
    () => (Array.isArray(assignments) ? assignments : []),
    [assignments]
  );

  const normalizedStaff = useMemo(
    () => normalizeStaffEntries(staffOptions),
    [staffOptions]
  );

  const staffById = useMemo(() => {
    const map = {};
    normalizedStaff.forEach((s) => {
      map[String(s.value)] = s;
    });
    return map;
  }, [normalizedStaff]);

  const tutorialOptions = useMemo(() => {
    return (Array.isArray(tutorials) ? tutorials : [])
      .filter((t) => t && t.is_active !== false && t.title)
      .map((t) => {
        const rateNum = Number(t.default_unit_rate || 0);
        const uLabel = t.unit_label || 'ชิ้น';
        return {
          id: String(t.id),
          value: t.title,
          label: t.title,
          badge: t.code || t.category || '',
          sublabel:
            rateNum > 0
              ? `ค่าตอบแทน ${formatMoneyTHB(rateNum)} / ${uLabel}`
              : `หน่วยนับ: ${uLabel} · รอแจ้งค่าตอบแทน`,
          keywords: `${t.title} ${t.code || ''} ${t.category || ''}`,
          raw: t
        };
      });
  }, [tutorials]);

  const activeSubtotal = useMemo(
    () => sumActiveWorkAssignmentsCost(safeAssignments),
    [safeAssignments]
  );

  // Add / Edit Inline Form State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRowId, setEditingRowId] = useState(null);
  const [draft, setDraft] = useState(createEmptyDraft);
  const [isSaving, setIsSaving] = useState(false);

  // Reassign inline state for rejected rows
  const [reassigningRowId, setReassigningRowId] = useState(null);
  const [reassignStaffId, setReassignStaffId] = useState('');
  const [reassignStaffSearch, setReassignStaffSearch] = useState('');
  const [busyRowId, setBusyRowId] = useState(null);

  // Delete confirm dialog
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const openAddForm = () => {
    setEditingRowId(null);
    setDraft(createEmptyDraft());
    setIsFormOpen(true);
  };

  const openEditForm = (row) => {
    const staffEntry = row?.assignee_staff_id
      ? staffById[String(row.assignee_staff_id)]
      : null;
    setEditingRowId(row.id);
    setDraft({
      assigned_date: row.assigned_date ? String(row.assigned_date).slice(0, 10) : getNowDateString(),
      deadline_at: toLocalDateTimeInput(row.deadline_at),
      assignee_staff_id: row.assignee_staff_id ? String(row.assignee_staff_id) : '',
      assignee_label: staffEntry?.label || row.assignee_name || '',
      tutorial_id: row.tutorial_id ? String(row.tutorial_id) : '',
      title: row.title || '',
      description: row.description || '',
      steps_snapshot: Array.isArray(row.steps_snapshot) ? row.steps_snapshot : [],
      media_snapshot: Array.isArray(row.media_snapshot) ? row.media_snapshot : [],
      quantity: String(row.quantity ?? 1),
      unit_label: row.unit_label || 'ชิ้น',
      unit_rate: String(row.unit_rate ?? 0)
    });
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setEditingRowId(null);
    setDraft(createEmptyDraft());
  };

  const handleSaveDraft = async () => {
    const cleanTitle = draft.title.trim();
    if (!cleanTitle) {
      onToast?.('กรุณาระบุชื่องานหรือเลือกจากรายการย่อย / วิธีทำ', 'warning');
      return;
    }
    if (!draft.assigned_date) {
      onToast?.('กรุณาเลือกวันที่จ่ายงาน', 'warning');
      return;
    }
    const qtyNum = Number(draft.quantity);
    const rateNum = Number(draft.unit_rate);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      onToast?.('จำนวนชิ้นงานต้องมากกว่า 0', 'warning');
      return;
    }
    if (!Number.isFinite(rateNum) || rateNum < 0) {
      onToast?.('ค่าตอบแทนต่อหน่วยต้องไม่ติดลบ', 'warning');
      return;
    }

    const totalAmount = Math.round(qtyNum * rateNum * 100) / 100;
    const deadlineIso = toIsoOrNull(draft.deadline_at);
    const cleanUnit = draft.unit_label.trim() || 'ชิ้น';

    if (isLocalMode) {
      if (editingRowId) {
        const nextList = safeAssignments.map((row) => {
          if (row.id !== editingRowId) return row;
          const nextStatus =
            row.status === 'open' && draft.assignee_staff_id
              ? 'assigned'
              : row.status === 'assigned' && !draft.assignee_staff_id
                ? 'open'
                : row.status;
          return {
            ...row,
            assigned_date: draft.assigned_date.slice(0, 10),
            deadline_at: deadlineIso,
            assignee_staff_id: draft.assignee_staff_id || null,
            tutorial_id: draft.tutorial_id || null,
            title: cleanTitle,
            description: draft.description,
            steps_snapshot: draft.steps_snapshot,
            media_snapshot: draft.media_snapshot,
            quantity: qtyNum,
            unit_label: cleanUnit,
            unit_rate: rateNum,
            total_amount: totalAmount,
            effective_amount:
              nextStatus === 'rejected' || nextStatus === 'cancelled' ? 0 : totalAmount,
            status: nextStatus
          };
        });
        onChangeAssignments?.(nextList);
        onToast?.('อัปเดตรายการมอบหมายงานแล้ว', 'success');
      } else {
        const localRow = {
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          is_local_draft: true,
          project_id: projectId || null,
          tutorial_id: draft.tutorial_id || null,
          title: cleanTitle,
          description: draft.description,
          steps_snapshot: draft.steps_snapshot,
          media_snapshot: draft.media_snapshot,
          assignee_staff_id: draft.assignee_staff_id || null,
          assigned_date: draft.assigned_date.slice(0, 10),
          deadline_at: deadlineIso,
          quantity: qtyNum,
          unit_label: cleanUnit,
          unit_rate: rateNum,
          total_amount: totalAmount,
          effective_amount: totalAmount,
          status: draft.assignee_staff_id ? 'assigned' : 'open',
          created_by: resolveCurrentStaffId(userProfile) || null
        };
        onChangeAssignments?.([...safeAssignments, localRow]);
        onToast?.('เพิ่มรายการมอบหมายงานลงในโปรเจกต์แล้ว', 'success');
      }
      closeForm();
      return;
    }

    // Persisted Mode (existing projectId)
    setIsSaving(true);
    try {
      if (editingRowId) {
        const updated = await updateWorkAssignment(editingRowId, {
          assigned_date: draft.assigned_date.slice(0, 10),
          deadline_at: deadlineIso,
          assignee_staff_id: draft.assignee_staff_id || null,
          tutorial_id: draft.tutorial_id || null,
          title: cleanTitle,
          description: draft.description,
          steps_snapshot: draft.steps_snapshot,
          media_snapshot: draft.media_snapshot,
          quantity: qtyNum,
          unit_label: cleanUnit,
          unit_rate: rateNum
        });
        const nextList = safeAssignments.map((row) =>
          row.id === editingRowId ? { ...row, ...updated } : row
        );
        onChangeAssignments?.(nextList);
        onToast?.('บันทึกการแก้ไขงานเรียบร้อยแล้ว', 'success');
      } else {
        const created = await createWorkAssignment({
          project_id: String(projectId),
          tutorial_id: draft.tutorial_id || null,
          title: cleanTitle,
          description: draft.description,
          steps_snapshot: draft.steps_snapshot,
          media_snapshot: draft.media_snapshot,
          assignee_staff_id: draft.assignee_staff_id || null,
          assigned_date: draft.assigned_date.slice(0, 10),
          deadline_at: deadlineIso,
          quantity: qtyNum,
          unit_label: cleanUnit,
          unit_rate: rateNum,
          created_by: resolveCurrentStaffId(userProfile) || undefined
        });
        onChangeAssignments?.([...safeAssignments, created]);
        onToast?.('มอบหมายงานพนักงานเรียบร้อยแล้ว', 'success');
      }
      closeForm();
    } catch (err) {
      onToast?.(
        sanitizeUserError(err, 'ไม่สามารถบันทึกข้อมูลการมอบหมายงานได้'),
        'error'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleReopenRejected = async (row) => {
    if (isLocalMode || row.is_local_draft) {
      const nextList = safeAssignments.map((item) =>
        item.id === row.id
          ? {
              ...item,
              status: 'open',
              assignee_staff_id: null,
              rejection_reason: null,
              effective_amount: Number(item.total_amount ?? Number(item.quantity || 1) * Number(item.unit_rate || 0))
            }
          : item
      );
      onChangeAssignments?.(nextList);
      onToast?.('ปล่อยงานเป็นงานว่างแล้ว', 'success');
      return;
    }

    setBusyRowId(row.id);
    try {
      const res = await transitionWorkAssignment({
        assignmentId: row.id,
        action: 'reopen'
      });
      const nextList = safeAssignments.map((item) =>
        item.id === row.id
          ? {
              ...item,
              status: res?.to_status || 'open',
              assignee_staff_id: null,
              rejection_reason: null,
              effective_amount:
                res?.effective_amount ??
                Number(item.total_amount ?? Number(item.quantity || 1) * Number(item.unit_rate || 0))
            }
          : item
      );
      onChangeAssignments?.(nextList);
      onToast?.('ปล่อยงานเป็นงานว่างเรียบร้อยแล้ว', 'success');
    } catch (err) {
      onToast?.(sanitizeUserError(err, 'ไม่สามารถปล่อยเป็นงานว่างได้'), 'error');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleConfirmReassign = async (row) => {
    if (!reassignStaffId) return;
    if (isLocalMode || row.is_local_draft) {
      const nextList = safeAssignments.map((item) =>
        item.id === row.id
          ? {
              ...item,
              status: 'assigned',
              assignee_staff_id: reassignStaffId,
              rejection_reason: null,
              effective_amount: Number(item.total_amount ?? Number(item.quantity || 1) * Number(item.unit_rate || 0))
            }
          : item
      );
      onChangeAssignments?.(nextList);
      setReassigningRowId(null);
      setReassignStaffId('');
      setReassignStaffSearch('');
      onToast?.('มอบหมายพนักงานใหม่แล้ว', 'success');
      return;
    }

    setBusyRowId(row.id);
    try {
      const res = await transitionWorkAssignment({
        assignmentId: row.id,
        action: 'reassign',
        newAssignee: reassignStaffId
      });
      const nextList = safeAssignments.map((item) =>
        item.id === row.id
          ? {
              ...item,
              status: res?.to_status || 'assigned',
              assignee_staff_id: reassignStaffId,
              rejection_reason: null,
              effective_amount:
                res?.effective_amount ??
                Number(item.total_amount ?? Number(item.quantity || 1) * Number(item.unit_rate || 0))
            }
          : item
      );
      onChangeAssignments?.(nextList);
      setReassigningRowId(null);
      setReassignStaffId('');
      setReassignStaffSearch('');
      onToast?.('มอบหมายงานให้พนักงานใหม่เรียบร้อยแล้ว', 'success');
    } catch (err) {
      onToast?.(sanitizeUserError(err, 'ไม่สามารถมอบหมายคนใหม่ได้'), 'error');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (isLocalMode || deleteTarget.is_local_draft) {
      onChangeAssignments?.(safeAssignments.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
      onToast?.('ลบรายการมอบหมายงานแล้ว', 'success');
      return;
    }

    setIsDeleting(true);
    try {
      await deleteWorkAssignment(deleteTarget.id);
      onChangeAssignments?.(safeAssignments.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
      onToast?.('ลบรายการมอบหมายงานเรียบร้อยแล้ว', 'success');
    } catch (err) {
      onToast?.(sanitizeUserError(err, 'ไม่สามารถลบรายการงานได้'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const draftQty = Number(draft.quantity || 0);
  const draftRate = Number(draft.unit_rate || 0);
  const draftTotal =
    Number.isFinite(draftQty) && Number.isFinite(draftRate) && draftQty > 0 && draftRate >= 0
      ? Math.round(draftQty * draftRate * 100) / 100
      : 0;

  return (
    <div className="rounded-2xl border border-indigo-100 bg-indigo-50/30 p-3.5 sm:p-4 space-y-3">
      {/* Section Header */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
            <Briefcase className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-black text-slate-900 leading-snug">
              3.3B มอบหมายงานและค่าจ้างพนักงาน (Work Assignments)
            </h4>
            <p className="text-[11px] text-slate-500 font-medium">
              รวมต้นทุนค่าแรงรายชิ้นเข้าสรุปงบโปรเจกต์อัตโนมัติ
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-emerald-50 text-emerald-800 border border-emerald-200 tabular-nums">
            <span>รวม {formatMoneyTHB(activeSubtotal)}</span>
          </span>
          {canEdit && !isFormOpen && safeAssignments.length > 0 && (
            <button
              type="button"
              onClick={openAddForm}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>มอบหมายงานพนักงาน</span>
            </button>
          )}
        </div>
      </div>

      {/* Empty Strip */}
      {safeAssignments.length === 0 && !isFormOpen && (
        <div className="rounded-xl bg-white border border-dashed border-slate-200 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <span className="text-xs font-medium text-slate-500">
            ยังไม่มีการมอบหมายชิ้นงานในโปรเจกต์นี้
          </span>
          {canEdit && (
            <button
              type="button"
              onClick={openAddForm}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>+ มอบหมายงานพนักงาน</span>
            </button>
          )}
        </div>
      )}

      {/* Inline Add / Edit Form */}
      {isFormOpen && canEdit && (
        <div className="rounded-2xl bg-white border border-indigo-200 shadow-sm p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-indigo-900">
              {editingRowId ? 'แก้ไขรายการมอบหมายงาน' : 'เพิ่มรายการมอบหมายงานใหม่'}
            </span>
            <button
              type="button"
              onClick={closeForm}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="ปิดฟอร์ม"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* 1. วันที่จ่ายงาน */}
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-700">
                วันที่จ่ายงาน <span className="text-rose-500">*</span>
              </label>
              <ModernDateTimePicker
                value={draft.assigned_date}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, assigned_date: e?.target?.value || '' }))
                }
                hasTime={false}
                placeholder="เลือกวันที่จ่ายงาน"
                compact
              />
            </div>

            {/* 2. เดดไลน์ */}
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-700">เดดไลน์</label>
              <ModernDateTimePicker
                value={draft.deadline_at}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, deadline_at: e?.target?.value || '' }))
                }
                hasTime={true}
                placeholder="เลือกวันเวลาส่งมอบ"
                compact
              />
            </div>

            {/* 3. พนักงานรับผิดชอบ */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <label className="block text-[11px] font-bold text-slate-700">
                  พนักงานรับผิดชอบ
                </label>
                {!draft.assignee_staff_id && (
                  <span className="text-[10px] font-bold text-sky-700">
                    งานว่าง (เปิดรับทุกคน)
                  </span>
                )}
              </div>
              <DbCombobox
                value={draft.assignee_label}
                selectedValue={draft.assignee_staff_id}
                options={normalizedStaff}
                leftIcon={User}
                placeholder="เว้นว่าง = งานว่าง (เปิดรับทุกคน)"
                emptyText="ไม่พบรายชื่อพนักงาน"
                inputClassName="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                onChange={(val) => {
                  setDraft((prev) => ({
                    ...prev,
                    assignee_label: val,
                    assignee_staff_id: val ? prev.assignee_staff_id : ''
                  }));
                }}
                onSelectOption={(opt) => {
                  setDraft((prev) => ({
                    ...prev,
                    assignee_staff_id: opt?.value || '',
                    assignee_label: opt?.label || ''
                  }));
                }}
              />
            </div>

            {/* 4. รายการย่อย / วิธีทำ */}
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-700">
                รายการย่อย / วิธีทำ <span className="text-rose-500">*</span>
              </label>
              <DbCombobox
                value={draft.title}
                selectedValue={draft.title}
                options={tutorialOptions}
                leftIcon={BookOpen}
                placeholder="เลือกจากรายการย่อย/วิธีทำ หรือพิมพ์ชื่องานเอง..."
                emptyText="ไม่พบรายการย่อย/วิธีทำที่ตรงกัน (พิมพ์ชื่องานเองได้เลย)"
                inputClassName="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                onChange={(val) => {
                  setDraft((prev) => ({
                    ...prev,
                    title: val,
                    tutorial_id: ''
                  }));
                }}
                onSelectOption={(opt) => {
                  if (!opt) {
                    setDraft((prev) => ({
                      ...prev,
                      title: '',
                      tutorial_id: '',
                      steps_snapshot: [],
                      media_snapshot: []
                    }));
                    return;
                  }
                  const t = opt.raw || {};
                  setDraft((prev) => ({
                    ...prev,
                    tutorial_id: t.id ? String(t.id) : '',
                    title: t.title || opt.label || '',
                    unit_label: t.unit_label || prev.unit_label || 'ชิ้น',
                    unit_rate: String(t.default_unit_rate ?? 0),
                    description: t.description || prev.description || '',
                    steps_snapshot: Array.isArray(t.steps) ? t.steps : [],
                    media_snapshot: Array.isArray(t.media_items) ? t.media_items : []
                  }));
                }}
              />
            </div>
          </div>

          {/* 5. จำนวน × ค่าตอบแทน/หน่วย = ยอดรวม */}
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 items-end">
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-700">จำนวน *</label>
              <input
                type="number"
                min="1"
                step="any"
                value={draft.quantity}
                onChange={(e) => setDraft((prev) => ({ ...prev, quantity: e.target.value }))}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-700">หน่วยนับ</label>
              <input
                type="text"
                value={draft.unit_label}
                onChange={(e) => setDraft((prev) => ({ ...prev, unit_label: e.target.value }))}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-700">
                ค่าตอบแทน/หน่วย (฿)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={draft.unit_rate}
                onChange={(e) => setDraft((prev) => ({ ...prev, unit_rate: e.target.value }))}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div className="col-span-3 sm:col-span-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-right">
              <span className="block text-[10px] font-bold text-slate-500">ยอดรวม</span>
              {draftRate === 0 ? (
                <span className="text-xs font-extrabold text-amber-700">รอแจ้งค่าตอบแทน</span>
              ) : (
                <span className="text-sm font-black text-emerald-700 tabular-nums">
                  {formatMoneyTHB(draftTotal)}
                </span>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={isSaving}
              onClick={closeForm}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer disabled:opacity-50"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveDraft}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>{editingRowId ? 'บันทึกการแก้ไข' : 'เพิ่มรายการงาน'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Existing Assignment Rows */}
      {safeAssignments.length > 0 && (
        <div className="space-y-2.5">
          {safeAssignments.map((row) => {
            const statusMeta = WORK_STATUS_META[row.status] || WORK_STATUS_META.open;
            const staffEntry = row.assignee_staff_id
              ? staffById[String(row.assignee_staff_id)]
              : null;
            const assigneeName = row.assignee_name || staffEntry?.label || '';
            const qty = Number(row.quantity || 1);
            const rate = Number(row.unit_rate || 0);
            const unit = row.unit_label || 'ชิ้น';
            const rawTotal = Number(row.total_amount ?? qty * rate);
            const effAmt = computeEffectiveAmount(row);
            const isPendingRate =
              row.status !== 'rejected' &&
              row.status !== 'cancelled' &&
              rawTotal === 0 &&
              rate === 0;
            const deadlineInfo = getDeadlineStatus(row.deadline_at);
            const isUrgent =
              row.status !== 'paid' &&
              row.status !== 'cancelled' &&
              (deadlineInfo.urgency === 'overdue' || deadlineInfo.urgency === 'urgent');
            const isLockedRow = row.status === 'paid' || row.status === 'cancelled';

            return (
              <div
                key={row.id}
                className={`rounded-2xl bg-white border overflow-hidden ${
                  row.status === 'rejected' ? 'border-rose-200' : 'border-slate-200/90'
                }`}
              >
                {/* Row Main Content (Desktop Grid / Mobile Stacked) */}
                <div className="p-3 sm:p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
                  {/* Title + Tutorial & Dates */}
                  <div className="lg:col-span-4 min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {row.task_code && (
                        <span className="text-[10px] font-mono font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                          {row.task_code}
                        </span>
                      )}
                      <span className="text-sm font-extrabold text-slate-900 truncate">
                        {row.title || 'ชิ้นงาน'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="w-3 h-3 text-slate-400" aria-hidden="true" />
                        <span>จ่าย {formatThaiShortDate(row.assigned_date)}</span>
                      </span>
                      {row.deadline_at && (
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            isUrgent ? 'text-rose-600' : 'text-slate-500'
                          }`}
                        >
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          <span>ส่ง {formatDate(row.deadline_at)}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Assignee */}
                  <div className="lg:col-span-3">
                    {row.assignee_staff_id ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 max-w-full">
                        <User className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                        <span className="truncate">{assigneeName || 'พนักงาน'}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200">
                        <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>งานว่าง (เปิดรับทุกคน)</span>
                      </span>
                    )}
                  </div>

                  {/* Quantity × Rate = Total */}
                  <div className="lg:col-span-3 text-left lg:text-right">
                    <div className="text-[11px] font-semibold text-slate-500 tabular-nums">
                      {qty.toLocaleString('th-TH')} {unit} × {formatMoneyTHB(rate)}/{unit}
                    </div>
                    {isPendingRate ? (
                      <span className="inline-block mt-0.5 px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-amber-50 text-amber-800 border border-amber-200">
                        รอแจ้งค่าตอบแทน
                      </span>
                    ) : (
                      <div
                        className={`text-sm font-black tabular-nums ${
                          row.status === 'rejected' || row.status === 'cancelled'
                            ? 'text-slate-400 line-through'
                            : 'text-emerald-700'
                        }`}
                      >
                        {formatMoneyTHB(
                          row.status === 'rejected' || row.status === 'cancelled' ? 0 : effAmt
                        )}
                      </div>
                    )}
                  </div>

                  {/* Status + Action Buttons */}
                  <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-1.5 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                      <span>{statusMeta.shortLabel || statusMeta.label}</span>
                    </span>

                    <div className="flex items-center gap-1">
                      {!row.is_local_draft && typeof onOpenTaskDetail === 'function' && (
                        <button
                          type="button"
                          title="ดูรายละเอียดงาน"
                          aria-label="ดูรายละเอียดงาน"
                          onClick={() => onOpenTaskDetail(row.id)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 transition-colors cursor-pointer"
                        >
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                      {canEdit && !isLockedRow && (
                        <>
                          <button
                            type="button"
                            title="แก้ไขรายการงาน"
                            aria-label="แก้ไขรายการงาน"
                            onClick={() => openEditForm(row)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 transition cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            title="ลบรายการงาน"
                            aria-label="ลบรายการงาน"
                            onClick={() => setDeleteTarget(row)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Rejected Alert Strip */}
                {row.status === 'rejected' && (
                  <div className="px-3.5 py-2.5 bg-rose-50 border-t border-rose-200 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <div className="min-w-0 text-xs">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-extrabold text-rose-900">
                              พนักงานปฏิเสธงาน
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200">
                              ค่าจ้างถูกตัดเป็น ฿0
                            </span>
                          </div>
                          {row.rejection_reason && (
                            <p className="text-rose-800 mt-0.5 break-words">
                              เหตุผล: {row.rejection_reason}
                            </p>
                          )}
                        </div>
                      </div>

                      {canEdit && (
                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                          <button
                            type="button"
                            disabled={busyRowId === row.id}
                            onClick={() => handleReopenRejected(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white text-sky-800 border border-sky-200 hover:bg-sky-50 transition cursor-pointer disabled:opacity-50"
                          >
                            {busyRowId === row.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Sparkles className="w-3 h-3" />
                            )}
                            <span>ปล่อยเป็นงานว่าง</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyRowId === row.id}
                            onClick={() => {
                              if (reassigningRowId === row.id) {
                                setReassigningRowId(null);
                              } else {
                                setReassigningRowId(row.id);
                                setReassignStaffId('');
                                setReassignStaffSearch('');
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-50 transition cursor-pointer disabled:opacity-50"
                          >
                            <UserPlus className="w-3 h-3" />
                            <span>เลือกคนทำใหม่</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {canEdit && reassigningRowId === row.id && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                        <div className="flex-1">
                          <DbCombobox
                            value={reassignStaffSearch}
                            selectedValue={reassignStaffId}
                            options={normalizedStaff}
                            placeholder="เลือกพนักงานคนใหม่..."
                            inputClassName="w-full px-3 py-2 bg-white border border-rose-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            onChange={(val) => {
                              setReassignStaffSearch(val);
                              if (!val) setReassignStaffId('');
                            }}
                            onSelectOption={(opt) => {
                              setReassignStaffId(opt?.value || '');
                              setReassignStaffSearch(opt?.label || '');
                            }}
                          />
                        </div>
                        <button
                          type="button"
                          disabled={busyRowId === row.id || !reassignStaffId}
                          onClick={() => handleConfirmReassign(row)}
                          className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          {busyRowId === row.id && <Loader2 className="w-3 h-3 animate-spin" />}
                          <span>ยืนยันมอบหมาย</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Delete Confirm Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        type="danger"
        title="ยืนยันการลบรายการงาน"
        message={
          deleteTarget
            ? `ต้องการลบงาน "${deleteTarget.title || 'รายการนี้'}" ออกจากโปรเจกต์หรือไม่?`
            : ''
        }
        confirmText="ลบรายการ"
        cancelText="ยกเลิก"
        isLoading={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
