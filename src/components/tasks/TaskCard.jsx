import React from 'react';
import {
  Clock,
  CalendarDays,
  User,
  Sparkles,
  Package,
  AlertCircle,
  Loader2,
  Hand
} from 'lucide-react';
import {
  WORK_STATUS_META,
  getDeadlineStatus,
  computeEffectiveAmount
} from '../../utils/workHubMath';
import { formatDate } from '../../utils/formatters';

function resolveStaffDisplay(staffId, staffMap) {
  if (!staffId) return '';
  const entry = staffMap?.[staffId];
  if (!entry) return '';
  if (typeof entry === 'string') return entry;
  return entry.nickname || entry.full_name || entry.name || '';
}

function formatMoneyTHB(amount) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return '฿0';
  return `฿${num.toLocaleString('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

function formatShortThaiDate(dateStr) {
  if (!dateStr) return '';
  const clean = String(dateStr).slice(0, 10);
  const formatted = formatDate(`${clean}T00:00:00`);
  return formatted ? formatted.split(' ')[0] : clean;
}

export default function TaskCard({
  task,
  isManager = false,
  staffMap = {},
  onClick,
  onQuickClaim = null,
  claimingId = null
}) {
  if (!task) return null;

  const statusMeta = WORK_STATUS_META[task.status] || WORK_STATUS_META.open;
  const deadlineInfo = getDeadlineStatus(task.deadline_at);
  const isFinalStatus = task.status === 'paid' || task.status === 'cancelled';
  const isUrgentDeadline =
    !isFinalStatus && (deadlineInfo.urgency === 'overdue' || deadlineInfo.urgency === 'urgent');
  const isSoonDeadline = !isFinalStatus && deadlineInfo.urgency === 'soon';

  const quantity = Number(task.quantity || 1);
  const unitLabel = task.unit_label || 'ชิ้น';
  const rawTotal = Number(task.total_amount ?? quantity * Number(task.unit_rate || 0));
  const effectiveAmount = computeEffectiveAmount(task);
  const isPendingRate =
    task.status !== 'rejected' &&
    task.status !== 'cancelled' &&
    rawTotal === 0;

  const assigneeName =
    task.assignee_name ||
    resolveStaffDisplay(task.assignee_staff_id, staffMap) ||
    '';

  const isClaimingThis = Boolean(claimingId && claimingId === task.id);
  const showQuickClaim =
    task.status === 'open' && !isManager && typeof onQuickClaim === 'function';

  const projectTag = task.project_id
    ? task.project_name
      ? `[${task.project_id}] ${task.project_name}`
      : `[${task.project_id}]`
    : task.project_name || '';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onClick?.(task)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.(task);
        }
      }}
      className={`group relative w-full text-left bg-white rounded-2xl border p-4 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--theme-main)]/40 ${
        task.status === 'rejected'
          ? 'border-rose-200 hover:border-rose-300 shadow-[0_2px_10px_rgb(244,63,94,0.06)]'
          : isUrgentDeadline
            ? 'border-rose-200/90 hover:border-rose-300 shadow-[0_2px_10px_rgb(244,63,94,0.05)]'
            : task.is_unread
              ? 'border-[var(--theme-main)]/40 hover:border-[var(--theme-main)]/70 shadow-[0_2px_12px_rgb(15,23,42,0.06)]'
              : 'border-slate-200/80 hover:border-slate-300 hover:shadow-md shadow-[0_2px_8px_rgb(15,23,42,0.03)]'
      }`}
    >
      {/* Top Row: Code + Unread indicator + Status Pill */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          {task.is_unread && (
            <span
              className="w-2.5 h-2.5 rounded-full bg-rose-500 ring-4 ring-rose-100 shrink-0"
              title="มีการอัปเดตใหม่"
              aria-label="มีการอัปเดตใหม่"
            />
          )}
          {task.task_code && (
            <span className="text-[11px] font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md shrink-0">
              {task.task_code}
            </span>
          )}
          {projectTag && (
            <span className="text-xs font-semibold text-slate-700 bg-slate-100/90 border border-slate-200/80 px-2 py-0.5 rounded-md truncate max-w-[200px] sm:max-w-[260px]">
              {projectTag}
            </span>
          )}
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 ${statusMeta.badgeClass}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} aria-hidden="true" />
          <span>{statusMeta.shortLabel || statusMeta.label}</span>
        </span>
      </div>

      {/* Task Title */}
      <h3 className="text-sm sm:text-base font-extrabold text-slate-900 leading-snug line-clamp-2 group-hover:text-[var(--theme-main)] transition-colors mb-2.5">
        {task.title || 'งานที่มอบหมาย'}
      </h3>

      {/* Meta Chips: Deadline + Assigned Date */}
      <div className="flex flex-wrap items-center gap-1.5 mb-3">
        {task.deadline_at ? (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold border ${
              isUrgentDeadline
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : isSoonDeadline
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-slate-50 text-slate-600 border-slate-200/80'
            }`}
          >
            <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{deadlineInfo.label}</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium bg-slate-50 text-slate-500 border border-slate-200/70">
            <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>ไม่ระบุกำหนดส่ง</span>
          </span>
        )}

        {task.assigned_date && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium bg-slate-50 text-slate-600 border border-slate-200/70">
            <CalendarDays className="w-3 h-3 shrink-0 text-slate-400" aria-hidden="true" />
            <span>จ่ายงาน {formatShortThaiDate(task.assigned_date)}</span>
          </span>
        )}
      </div>

      {/* Rejected Compact Note */}
      {task.status === 'rejected' && (
        <div className="mb-3 px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200/90 text-rose-700 text-xs font-bold flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">ปฏิเสธงาน · ค่าจ้าง ฿0</span>
        </div>
      )}

      {/* Bottom Row: Quantity + Wage + Assignee */}
      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 bg-slate-100/90 px-2 py-1 rounded-lg tabular-nums">
            <Package className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
            <span>
              {quantity.toLocaleString('th-TH')} {unitLabel}
            </span>
          </span>

          {isPendingRate ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
              รอแจ้งค่าตอบแทน
            </span>
          ) : (
            <span
              className={`text-sm font-black tabular-nums ${
                task.status === 'rejected' || task.status === 'cancelled'
                  ? 'text-slate-400 line-through'
                  : 'text-emerald-700'
              }`}
            >
              {formatMoneyTHB(
                task.status === 'rejected' || task.status === 'cancelled'
                  ? 0
                  : effectiveAmount
              )}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          {task.assignee_staff_id ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 max-w-[140px]">
              <User className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
              <span className="truncate">{assigneeName || 'พนักงาน'}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200">
              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>งานว่างรอรับ</span>
            </span>
          )}

          {showQuickClaim && (
            <button
              type="button"
              disabled={isClaimingThis}
              onClick={(e) => {
                e.stopPropagation();
                onQuickClaim(task);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-[var(--theme-main)] hover:bg-[var(--theme-hover)] text-[var(--theme-on-main)] shadow-sm transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
            >
              {isClaimingThis ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Hand className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>รับงานนี้</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
