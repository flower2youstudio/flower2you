import React, { useState } from 'react';
import {
  Clock,
  CalendarDays,
  User,
  Sparkles,
  Package,
  AlertCircle,
  Loader2,
  Hand,
  Play
} from 'lucide-react';
import {
  getTaskStatusMeta,
  isHeldForAssignTask,
  getDeadlineStatus,
  computeEffectiveAmount,
  resolveTaskCardMedia,
  resolveTaskCompensation
} from '../../utils/workHubMath';
import { formatDate, processImageUrl } from '../../utils/formatters.jsx';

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
  attendanceRecords = [],
  media = null,
  hideProjectTag = false,
  onClick,
  onQuickClaim = null,
  claimingId = null
}) {
  const [failedSrc, setFailedSrc] = useState('');

  if (!task) return null;

  const statusMeta = getTaskStatusMeta(task);
  const isHeldDraft = isHeldForAssignTask(task);
  const deadlineInfo = getDeadlineStatus(task.deadline_at);
  const isFinalStatus = task.status === 'paid' || task.status === 'cancelled';
  const isUrgentDeadline =
    !isFinalStatus && (deadlineInfo.urgency === 'overdue' || deadlineInfo.urgency === 'urgent');
  const isSoonDeadline = !isFinalStatus && deadlineInfo.urgency === 'soon';

  const quantity = Number(task.quantity || 1);
  const unitLabel = task.unit_label || 'ชิ้น';
  const effectiveAmount = computeEffectiveAmount(task);
  const comp = resolveTaskCompensation(task, attendanceRecords);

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

  const resolvedMedia = media || resolveTaskCardMedia(task);
  const imgSrc = resolvedMedia?.url ? processImageUrl(resolvedMedia.url) : '';
  const showImage = Boolean(imgSrc && failedSrc !== imgSrc);

  const borderClass =
    task.status === 'rejected' || isUrgentDeadline
      ? 'border-rose-200 hover:border-rose-300'
      : task.is_unread
        ? 'border-[var(--theme-main)]/40 hover:border-[var(--theme-main)]/70'
        : 'border-slate-200/85 hover:border-slate-300';

  return (
    <article
      className={`group relative flex flex-col h-full bg-white rounded-2xl border overflow-clip transition-colors duration-150 has-[button[data-card-trigger]:focus-visible]:ring-2 has-[button[data-card-trigger]:focus-visible]:ring-[var(--theme-main)]/40 ${borderClass}`}
    >
      {/* Top Row: Unread indicator + Code + Optional Project Tag + Status Pill */}
      <div className="px-3.5 pt-3 pb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          {task.is_unread && (
            <span
              className="w-2.5 h-2.5 rounded-full bg-rose-500 ring-4 ring-rose-100 shrink-0"
              title="มีการอัปเดตใหม่"
              aria-label="มีการอัปเดตใหม่"
            />
          )}
          {task.task_code && (
            <span className="text-[11px] font-mono font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md shrink-0">
              {task.task_code}
            </span>
          )}
          {!hideProjectTag && projectTag && (
            <span className="text-xs font-semibold text-slate-700 bg-slate-100/90 border border-slate-200/80 px-2 py-0.5 rounded-md truncate max-w-[180px] sm:max-w-[220px]">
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

      {/* Prominent 4:3 Photo Frame */}
      <div className="px-3.5">
        <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-slate-100 border border-slate-200/60">
          {showImage ? (
            <>
              <img
                src={imgSrc}
                alt={task.title || 'ภาพประกอบงาน'}
                referrerPolicy="no-referrer"
                loading="lazy"
                onError={() => setFailedSrc(imgSrc)}
                className="block w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
              />
              {resolvedMedia?.isVideo && (
                <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900/75 text-white text-[10px] font-bold">
                  <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                  <span>วิดีโอ</span>
                </span>
              )}
            </>
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-slate-200/80 text-slate-500">
              <span className="text-sm font-bold tracking-wide text-slate-500 select-none">
                photo
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Card Body & Footer */}
      <div className="p-3.5 flex flex-col flex-1 gap-2.5 min-w-0">
        <h3 className="min-w-0">
          <button
            type="button"
            data-card-trigger
            onClick={() => onClick?.(task)}
            className="w-full text-left text-sm sm:text-[15px] font-extrabold text-slate-900 leading-snug line-clamp-2 group-hover:text-[var(--theme-main)] transition-colors cursor-pointer focus-visible:outline-none after:content-[''] after:absolute after:inset-0"
          >
            {task.title || 'งานที่มอบหมาย'}
          </button>
        </h3>

        {/* Meta Chips: Deadline + Assigned Date */}
        <div className="flex flex-wrap items-center gap-1.5">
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
          <div className="px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200/90 text-rose-700 text-xs font-bold flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">ปฏิเสธงาน · ค่าจ้าง ฿0</span>
          </div>
        )}

        {/* Footer: Quantity + Wage + Assignee + Quick Claim */}
        <div className="mt-auto pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 bg-slate-100/90 px-2 py-1 rounded-lg tabular-nums">
              <Package className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
              <span>
                {quantity.toLocaleString('th-TH')} {unitLabel}
              </span>
            </span>

            {comp.isDailyWage ? (
              <span
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200"
                title={
                  comp.attendanceLabel
                    ? `จับคู่เวลาเข้างาน: ${comp.attendanceLabel}`
                    : 'ค่าตอบแทนแบบเหมารายวัน'
                }
              >
                <span>ค่าตอบแทนรายวัน</span>
                {comp.attendanceDate && (
                  <span className="text-[10px] font-semibold text-indigo-500">
                    · {formatShortThaiDate(comp.attendanceDate)}
                  </span>
                )}
              </span>
            ) : comp.isPendingRate ? (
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
            ) : isHeldDraft ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
                <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>รอจ่ายงาน</span>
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
                className="relative z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-[var(--theme-main)] hover:bg-[var(--theme-hover)] text-[var(--theme-on-main)] transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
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
    </article>
  );
}
