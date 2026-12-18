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

  const compactMobile = Boolean(isManager);

  return (
    <article
      className={`group relative flex flex-col h-full bg-white ${
        compactMobile ? 'rounded-xl sm:rounded-2xl' : 'rounded-2xl'
      } border overflow-clip transition-colors duration-150 has-[button[data-card-trigger]:focus-visible]:ring-2 has-[button[data-card-trigger]:focus-visible]:ring-[var(--theme-main)]/40 ${borderClass}`}
    >
      {/* Top Row: Unread indicator + Code + Optional Project Tag + Status Pill */}
      <div
        className={`flex items-center justify-between ${
          compactMobile
            ? 'px-2 pt-2 pb-1.5 sm:px-3.5 sm:pt-3 sm:pb-2.5 gap-1 sm:gap-2'
            : 'px-3.5 pt-3 pb-2.5 gap-2'
        }`}
      >
        <div className={`flex items-center min-w-0 flex-wrap ${compactMobile ? 'gap-1 sm:gap-1.5' : 'gap-1.5'}`}>
          {task.is_unread && (
            <span
              className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-rose-500 ring-2 sm:ring-4 ring-rose-100 shrink-0"
              title="มีการอัปเดตใหม่"
              aria-label="มีการอัปเดตใหม่"
            />
          )}
          {task.task_code && (
            <span
              className={`font-mono font-bold text-slate-600 bg-slate-100 rounded-md shrink-0 ${
                compactMobile
                  ? 'text-[10px] sm:text-[11px] px-1.5 py-0.5 sm:px-2'
                  : 'text-[11px] px-2 py-0.5'
              }`}
            >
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
          className={`inline-flex items-center rounded-full font-bold border shrink-0 whitespace-nowrap ${
            compactMobile
              ? 'gap-1 sm:gap-1.5 px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-[11px]'
              : 'gap-1.5 px-2.5 py-1 text-[11px]'
          } ${statusMeta.badgeClass}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`} aria-hidden="true" />
          <span>{statusMeta.shortLabel || statusMeta.label}</span>
        </span>
      </div>

      {/* Prominent 4:3 Photo Frame */}
      <div className={compactMobile ? 'px-2 sm:px-3.5' : 'px-3.5'}>
        <div
          className={`relative aspect-[4/3] w-full overflow-hidden bg-slate-100 border border-slate-200/60 ${
            compactMobile ? 'rounded-lg sm:rounded-xl' : 'rounded-xl'
          }`}
        >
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
              <span
                className={`font-bold tracking-wide text-slate-500 select-none ${
                  compactMobile ? 'text-xs sm:text-sm' : 'text-sm'
                }`}
              >
                photo
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Card Body & Footer */}
      <div
        className={`flex flex-col flex-1 min-w-0 ${
          compactMobile ? 'p-2 sm:p-3.5 gap-1.5 sm:gap-2.5' : 'p-3.5 gap-2.5'
        }`}
      >
        <h3 className="min-w-0">
          <button
            type="button"
            data-card-trigger
            onClick={() => onClick?.(task)}
            className={`w-full text-left font-extrabold text-slate-900 leading-snug line-clamp-2 group-hover:text-[var(--theme-main)] transition-colors cursor-pointer focus-visible:outline-none after:content-[''] after:absolute after:inset-0 ${
              compactMobile ? 'text-xs sm:text-[15px]' : 'text-sm sm:text-[15px]'
            }`}
          >
            {task.title || 'งานที่มอบหมาย'}
          </button>
        </h3>

        {/* Meta Chips: Deadline + Assigned Date */}
        <div className={`flex flex-wrap items-center ${compactMobile ? 'gap-1 sm:gap-1.5' : 'gap-1.5'}`}>
          {task.deadline_at ? (
            <span
              className={`inline-flex items-center rounded-lg font-bold border max-w-full ${
                compactMobile
                  ? 'gap-0.5 sm:gap-1 px-1.5 py-0.5 sm:px-2 text-[10px] sm:text-[11px]'
                  : 'gap-1 px-2 py-0.5 text-[11px]'
              } ${
                isUrgentDeadline
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : isSoonDeadline
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-slate-50 text-slate-600 border-slate-200/80'
              }`}
            >
              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{deadlineInfo.label}</span>
            </span>
          ) : (
            <span
              className={`inline-flex items-center rounded-lg font-medium bg-slate-50 text-slate-500 border border-slate-200/70 max-w-full ${
                compactMobile
                  ? 'gap-0.5 sm:gap-1 px-1.5 py-0.5 sm:px-2 text-[10px] sm:text-[11px]'
                  : 'gap-1 px-2 py-0.5 text-[11px]'
              }`}
            >
              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">ไม่ระบุกำหนดส่ง</span>
            </span>
          )}

          {task.assigned_date && (
            <span
              className={`inline-flex items-center rounded-lg font-medium bg-slate-50 text-slate-600 border border-slate-200/70 max-w-full ${
                compactMobile
                  ? 'gap-0.5 sm:gap-1 px-1.5 py-0.5 sm:px-2 text-[10px] sm:text-[11px]'
                  : 'gap-1 px-2 py-0.5 text-[11px]'
              }`}
            >
              <CalendarDays className="w-3 h-3 shrink-0 text-slate-400" aria-hidden="true" />
              <span className="truncate">จ่ายงาน {formatShortThaiDate(task.assigned_date)}</span>
            </span>
          )}
        </div>

        {/* Rejected Compact Note */}
        {task.status === 'rejected' && (
          <div
            className={`bg-rose-50 border border-rose-200/90 text-rose-700 font-bold flex items-center gap-1.5 ${
              compactMobile
                ? 'px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl text-[10px] sm:text-xs'
                : 'px-2.5 py-1.5 rounded-xl text-xs'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">ปฏิเสธงาน · ค่าจ้าง ฿0</span>
          </div>
        )}

        {/* Footer: Quantity + Wage + Assignee + Quick Claim */}
        <div
          className={`mt-auto border-t border-slate-100 ${
            compactMobile
              ? 'pt-2 sm:pt-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2'
              : 'pt-2.5 flex items-center justify-between gap-2 flex-wrap'
          }`}
        >
          <div className={`flex items-center flex-wrap ${compactMobile ? 'gap-1 sm:gap-2' : 'gap-2'}`}>
            <span
              className={`inline-flex items-center gap-1 font-bold text-slate-700 bg-slate-100/90 rounded-lg tabular-nums ${
                compactMobile
                  ? 'text-[10px] sm:text-xs px-1.5 py-0.5 sm:px-2 sm:py-1'
                  : 'text-xs px-2 py-1'
              }`}
            >
              <Package className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
              <span>
                {quantity.toLocaleString('th-TH')} {unitLabel}
              </span>
            </span>

            {comp.isDailyWage ? (
              <span
                className={`inline-flex items-center gap-1 rounded-lg font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 max-w-full ${
                  compactMobile
                    ? 'px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-xs'
                    : 'px-2.5 py-1 text-xs'
                }`}
                title={
                  comp.attendanceLabel
                    ? `จับคู่เวลาเข้างาน: ${comp.attendanceLabel}`
                    : 'ค่าตอบแทนแบบเหมารายวัน'
                }
              >
                <span className="truncate">ค่าตอบแทนรายวัน</span>
                {comp.attendanceDate && (
                  <span className="text-[10px] font-semibold text-indigo-500 shrink-0">
                    · {formatShortThaiDate(comp.attendanceDate)}
                  </span>
                )}
              </span>
            ) : comp.isPendingRate ? (
              <span
                className={`inline-flex items-center gap-1 rounded-lg font-bold bg-amber-50 text-amber-800 border border-amber-200 ${
                  compactMobile
                    ? 'px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-xs'
                    : 'px-2.5 py-1 text-xs'
                }`}
              >
                รอแจ้งค่าตอบแทน
              </span>
            ) : (
              <span
                className={`font-black tabular-nums ${
                  compactMobile ? 'text-xs sm:text-sm' : 'text-sm'
                } ${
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

          <div
            className={`flex items-center gap-2 ${
              compactMobile ? 'min-w-0 sm:ml-auto' : 'ml-auto'
            }`}
          >
            {task.assignee_staff_id ? (
              <span
                className={`inline-flex items-center rounded-full font-bold bg-slate-100 text-slate-700 ${
                  compactMobile
                    ? 'gap-1 sm:gap-1.5 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-xs max-w-full sm:max-w-[140px]'
                    : 'gap-1.5 px-2.5 py-1 text-xs max-w-[140px]'
                }`}
              >
                <User className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                <span className="truncate">{assigneeName || 'พนักงาน'}</span>
              </span>
            ) : isHeldDraft ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full font-bold bg-slate-100 text-slate-600 border border-slate-200 ${
                  compactMobile
                    ? 'px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-xs'
                    : 'px-2.5 py-1 text-xs'
                }`}
              >
                <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>รอจ่ายงาน</span>
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1 rounded-full font-bold bg-sky-50 text-sky-700 border border-sky-200 ${
                  compactMobile
                    ? 'px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-xs'
                    : 'px-2.5 py-1 text-xs'
                }`}
              >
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
