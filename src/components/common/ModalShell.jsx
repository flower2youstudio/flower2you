import React, { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useFocusTrap } from '../../hooks/useFocusTrap';

export function ModalShell({
  isOpen,
  onClose,
  title,
  subtitle,
  headerExtra,
  footer,
  size = 'max-w-2xl',
  zIndex = 120,
  closeOnBackdrop = true,
  children
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const subtitleId = useId();

  const canUseFocusTrap =
    Boolean(isOpen) &&
    typeof window !== 'undefined' &&
    typeof window.requestAnimationFrame === 'function';

  useFocusTrap(dialogRef, canUseFocusTrap, onClose);

  if (!isOpen || typeof document === 'undefined' || !document.body) {
    return null;
  }

  const hasHeader = Boolean(title || subtitle || headerExtra || onClose);

  return createPortal(
    <div
      style={{ zIndex }}
      className="fixed inset-0 flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:py-4"
    >
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm backdrop-animate-in"
        onClick={closeOnBackdrop && onClose ? onClose : undefined}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={subtitle ? subtitleId : undefined}
        tabIndex={-1}
        className={`relative z-10 w-full ${size} max-h-[calc(100dvh-1.5rem)] sm:max-h-[92dvh] bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-100 flex flex-col overflow-hidden outline-none modal-animate-in`}
      >
        {hasHeader && (
          <div className="flex items-start justify-between gap-3 px-4 sm:px-6 pt-3.5 pb-3 sm:pt-4 sm:pb-3.5 border-b border-slate-100 shrink-0">
            <div className="min-w-0 flex-1">
              {title && (
                <h2
                  id={titleId}
                  className="text-base sm:text-lg font-black text-slate-900 leading-snug"
                >
                  {title}
                </h2>
              )}
              {subtitle && (
                <p
                  id={subtitleId}
                  className="text-xs sm:text-sm text-slate-500 mt-0.5 leading-relaxed"
                >
                  {subtitle}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {headerExtra}
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="ปิดหน้าต่าง"
                  className="min-w-11 min-h-11 w-11 h-11 -mr-2 -mt-1.5 rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-main)]"
                >
                  <X aria-hidden="true" className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] px-4 sm:px-6 py-3.5 sm:py-4">
          {children}
        </div>

        {footer && (
          <div className="px-4 py-3 sm:px-6 sm:py-3.5 border-t border-slate-100 bg-white shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

export default ModalShell;
