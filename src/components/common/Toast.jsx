import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

const TONE_CONFIG = {
  success: {
    border: 'border-emerald-200/80',
    iconBg: 'bg-emerald-100 text-emerald-700',
    titleColor: 'text-emerald-800',
    title: 'สำเร็จ',
    Icon: CheckCircle
  },
  warning: {
    border: 'border-amber-200/80',
    iconBg: 'bg-amber-100 text-amber-700',
    titleColor: 'text-amber-800',
    title: 'คำเตือน',
    Icon: AlertTriangle
  },
  info: {
    border: 'border-sky-200/80',
    iconBg: 'bg-sky-100 text-sky-700',
    titleColor: 'text-sky-800',
    title: 'ข้อมูล',
    Icon: Info
  },
  error: {
    border: 'border-rose-200/80',
    iconBg: 'bg-rose-100 text-rose-700',
    titleColor: 'text-rose-800',
    title: 'แจ้งเตือน',
    Icon: AlertCircle
  }
};

const Toast = ({ message, type, onClose, zIndex = 400 }) => {
  const onCloseRef = useRef(onClose);
  const remainingRef = useRef(3000);
  const startedAtRef = useRef(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    remainingRef.current = 3000;
  }, [message, type]);

  useEffect(() => {
    if (isPaused) return undefined;
    startedAtRef.current = Date.now();
    const timer = setTimeout(() => {
      onCloseRef.current?.();
    }, remainingRef.current);

    return () => {
      clearTimeout(timer);
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(500, remainingRef.current - elapsed);
    };
  }, [isPaused, message, type]);

  if (typeof document === 'undefined' || !document.body) return null;

  const toneKey = TONE_CONFIG[type] ? type : 'error';
  const tone = TONE_CONFIG[toneKey];
  const isError = toneKey === 'error';
  const ToneIcon = tone.Icon;

  return createPortal(
    <div
      style={{ zIndex }}
      className="fixed top-6 left-1/2 -translate-x-1/2 animate-in slide-in-from-top-2 fade-in duration-300 pointer-events-none w-full flex justify-center px-4"
    >
      <div
        role={isError ? 'alert' : 'status'}
        aria-live={isError ? 'assertive' : 'polite'}
        aria-atomic="true"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocus={() => setIsPaused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) {
            setIsPaused(false);
          }
        }}
        className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.12)] border min-w-[280px] max-w-md w-auto bg-white text-slate-800 ${tone.border}`}
      >
        <div className={`p-2 rounded-full shrink-0 ${tone.iconBg}`}>
          <ToneIcon aria-hidden="true" className="w-5 h-5" />
        </div>
        <div className="flex flex-col flex-1 min-w-0">
          <span className={`font-bold text-sm ${tone.titleColor}`}>
            {tone.title}
          </span>
          <span className="text-sm font-medium text-slate-600 line-clamp-2 break-words leading-snug">
            {message}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onCloseRef.current?.()}
          aria-label="ปิดการแจ้งเตือน"
          className="ml-1 min-w-9 min-h-9 flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-400"
        >
          <X aria-hidden="true" className="w-4 h-4" />
        </button>
      </div>
    </div>,
    document.body
  );
};

export default Toast;
