import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { EASE_EMPHASIZED, panelExit } from '../../lib/motion';
import { cn } from '../../lib/utils';
import { ToastContext, type ToastOptions, type ToastTone } from './toast-context';

interface ToastItem extends ToastOptions {
  id: number;
}

const ICON: Record<ToastTone, { icon: typeof Info; className: string }> = {
  success: { icon: CheckCircle2, className: 'text-emerald-500' },
  info: { icon: Info, className: 'text-sky-500' },
  warning: { icon: AlertTriangle, className: 'text-amber-500' },
  danger: { icon: XCircle, className: 'text-rose-500' },
};

const MAX_TOASTS = 3;

/** Toast di pojok kanan bawah (desktop) atau bawah layar (mobile); dibacakan lewat `aria-live`. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((items) => items.filter((item) => item.id !== id));
  }, []);

  const show = useCallback((options: ToastOptions) => {
    const id = nextId.current++;
    setToasts((items) => [...items, { ...options, id }].slice(-MAX_TOASTS));
  }, []);

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-relevant="additions"
        className="toast-region pointer-events-none fixed inset-x-3 bottom-3 z-[130] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[380px] print:hidden"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <ToastCard key={toast.id} toast={toast} dismiss={dismiss} />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({ toast, dismiss }: { toast: ToastItem; dismiss: (id: number) => void }) {
  // `dismiss` stabil (useCallback), sehingga timer tidak dimulai ulang saat toast lain muncul.
  const onDismiss = useCallback(() => dismiss(toast.id), [dismiss, toast.id]);
  const reduceMotion = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const tone = toast.tone ?? 'success';
  const { icon: Icon, className } = ICON[tone];
  const duration = toast.action ? 8000 : 4500;

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(onDismiss, duration);
    return () => window.clearTimeout(timer);
  }, [paused, duration, onDismiss]);

  return (
    <motion.div
      layout={!reduceMotion}
      role={tone === 'danger' ? 'alert' : 'status'}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, transition: panelExit }}
      transition={{ type: 'tween', duration: 0.25, ease: EASE_EMPHASIZED }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/10"
    >
      <Icon size={20} className={cn('mt-0.5 shrink-0', className)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-900">{toast.title}</p>
        {toast.description && <p className="mt-0.5 text-sm text-slate-600 wrap-break-word">{toast.description}</p>}
        {toast.action &&
          (toast.action.to ? (
            <Link
              to={toast.action.to}
              onClick={() => {
                toast.action?.onClick?.();
                onDismiss();
              }}
              className="mt-2 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-primary hover:text-primary-hover"
            >
              {toast.action.label} <ArrowRight size={14} aria-hidden="true" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => {
                toast.action?.onClick?.();
                onDismiss();
              }}
              className="mt-2 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-primary hover:text-primary-hover"
            >
              {toast.action.label} <ArrowRight size={14} aria-hidden="true" />
            </button>
          ))}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Tutup notifikasi"
        className="-mr-2 -mt-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
      >
        <X size={16} />
      </button>
    </motion.div>
  );
}
