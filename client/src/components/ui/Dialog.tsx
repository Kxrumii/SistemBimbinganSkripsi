import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { EASE_EMPHASIZED, fadeTransition, panelExit } from '../../lib/motion';
import { registerOverlay } from '../../lib/overlayRegistry';
import { cn } from '../../lib/utils';
import { IconButton } from './IconButton';

export interface DialogProps {
  /** Default `true` agar pemanggil lama (`{open && <Dialog/>}`) tetap jalan; berikan nilai agar ada animasi keluar. */
  open?: boolean;
  title: string;
  description?: ReactNode;
  onClose: () => void;
  /** Saat true, dialog tidak bisa ditutup (sedang menyimpan). */
  busy?: boolean;
  wide?: boolean;
  /** Tombol aksi di bawah dialog. */
  footer?: ReactNode;
  role?: 'dialog' | 'alertdialog';
  children?: ReactNode;
}

/** Dialog kecil di tengah layar untuk konfirmasi singkat. Form panjang memakai `Sheet`. */
export function Dialog({ open = true, ...props }: DialogProps) {
  return createPortal(
    <AnimatePresence>{open && <DialogPanel key="dialog" {...props} />}</AnimatePresence>,
    document.body,
  );
}

function DialogPanel({ title, description, onClose, busy = false, wide = false, footer, role = 'dialog', children }: DialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => registerOverlay('dialog'), []);

  useModalBehavior(panelRef, true, () => {
    if (!busy) onClose();
  });

  return (
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-3 sm:p-4 print:hidden">
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: panelExit }}
        transition={fadeTransition}
        onClick={() => {
          if (!busy) onClose();
        }}
      />
      <motion.div
        ref={panelRef}
        data-modal-panel
        role={role}
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 4, transition: panelExit }}
        transition={{ type: 'tween', duration: 0.22, ease: EASE_EMPHASIZED }}
        className={cn(
          'relative flex w-full max-h-[88dvh] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl outline-none',
          wide ? 'max-w-3xl' : 'max-w-md',
        )}
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-5 sm:px-6 sm:pt-6">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-bold text-slate-900 leading-snug">
              {title}
            </h2>
            {description && (
              <div id={descriptionId} className="mt-1.5 text-sm text-slate-600 wrap-break-word">
                {description}
              </div>
            )}
          </div>
          <IconButton aria-label="Tutup dialog" icon={<X size={18} />} disabled={busy} onClick={onClose} className="-mr-2 -mt-1" />
        </div>
        {children && <div className="overflow-y-auto px-5 pb-2 pt-4 sm:px-6">{children}</div>}
        {footer && (
          <div className="mt-2 flex flex-col-reverse gap-2 px-5 pb-5 pt-3 sm:flex-row sm:justify-end sm:px-6 sm:pb-6">
            {footer}
          </div>
        )}
        {!footer && <div className="h-5 sm:h-6" />}
      </motion.div>
    </div>
  );
}
