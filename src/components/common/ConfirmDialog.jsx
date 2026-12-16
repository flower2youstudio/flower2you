import React, { useCallback, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Info, CheckCircle2 } from 'lucide-react';
import { useFocusTrap } from '../../hooks/useFocusTrap';

/**
 * Custom Confirmation Dialog to replace native browser `window.confirm()` and `window.alert()`.
 * Fully themed with Tailwind CSS and glassmorphism backdrop.
 */
const ConfirmDialog = ({
  isOpen,
  title = 'ยืนยันการดำเนินการ',
  message,
  confirmText = 'ยืนยัน',
  cancelText = 'ยกเลิก',
  type = 'danger', // 'danger' | 'warning' | 'info' | 'success'
  onConfirm,
  onCancel,
  isLoading = false
}) => {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef(null);

  const handleEscape = useCallback((e) => {
    if (isLoading || !onCancel || e?.defaultPrevented) return;
    e?.preventDefault?.();
    onCancel();
  }, [isLoading, onCancel]);

  const canUseFocusTrap =
    Boolean(isOpen) &&
    typeof window !== 'undefined' &&
    typeof window.requestAnimationFrame === 'function';

  useFocusTrap(dialogRef, canUseFocusTrap, !isLoading && onCancel ? handleEscape : undefined);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleWindowKeyDown = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !isLoading && onCancel) {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen || typeof document === 'undefined' || !document.body) return null;

  const iconMap = {
    danger: <AlertTriangle aria-hidden="true" className="w-8 h-8 text-rose-600" />,
    warning: <AlertTriangle aria-hidden="true" className="w-8 h-8 text-amber-600" />,
    info: <Info aria-hidden="true" className="w-8 h-8 text-indigo-600" />,
    success: <CheckCircle2 aria-hidden="true" className="w-8 h-8 text-emerald-700" />
  };

  const bgMap = {
    danger: 'bg-rose-100',
    warning: 'bg-amber-100',
    info: 'bg-indigo-100',
    success: 'bg-emerald-100'
  };

  const btnMap = {
    danger: 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-200 focus-visible:ring-rose-500',
    warning: 'bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-amber-200 focus-visible:ring-amber-500',
    info: 'bg-[var(--theme-main)] hover:bg-[var(--theme-hover)] text-[var(--theme-on-main)] focus-visible:ring-[var(--theme-main)]',
    success: 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-emerald-200 focus-visible:ring-emerald-600'
  };

  return createPortal(
    <div className="fixed inset-0 z-[170] flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm"
        onClick={!isLoading && onCancel ? onCancel : undefined}
      />
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={message ? descId : undefined}
        tabIndex={-1}
        className="bg-white rounded-3xl shadow-2xl border border-slate-100 p-6 sm:p-7 w-full max-w-sm max-h-[90dvh] overflow-y-auto relative z-10 animate-in zoom-in-95 duration-200 outline-none"
      >
        <div className="flex flex-col items-center text-center gap-4">
          <div className={`p-4 rounded-2xl ${bgMap[type] || bgMap.danger}`}>
            {iconMap[type] || iconMap.danger}
          </div>
          <div className="space-y-1.5">
            <h3 id={titleId} className="text-lg font-black text-slate-800">{title}</h3>
            {message && (
              <p id={descId} className="text-sm text-slate-600 leading-relaxed font-medium">
                {message}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2.5 w-full mt-2">
            {cancelText ? (
              <button
                type="button"
                autoFocus={type === 'danger'}
                data-autofocus={type === 'danger' ? 'true' : undefined}
                onClick={onCancel}
                disabled={isLoading}
                className="flex-1 h-11 px-4 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-bold whitespace-nowrap inline-flex items-center justify-center transition-colors active:scale-[0.98] disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-1"
              >
                {cancelText}
              </button>
            ) : null}
            <button
              type="button"
              onClick={onConfirm}
              disabled={isLoading}
              className={`flex-1 h-11 px-4 rounded-xl border border-transparent text-sm font-bold whitespace-nowrap transition-colors active:scale-[0.98] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-2 ${btnMap[type] || btnMap.danger}`}
            >
              {isLoading && (
                <span aria-hidden="true" className="inline-block w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
              )}
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ConfirmDialog;
