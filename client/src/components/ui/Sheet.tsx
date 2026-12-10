import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { MD_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { fadeTransition, panelEnter, panelExit } from '../../lib/motion';
import { registerOverlay } from '../../lib/overlayRegistry';
import { cn } from '../../lib/utils';
import { Button } from './Button';
import { IconButton } from './IconButton';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** Tombol aksi; selalu terlihat di bawah panel. */
  footer?: ReactNode;
  /** Bila diisi, isi dan footer dibungkus `<form>` (tombol `type="submit"` di footer ikut terhubung). */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  /** Selama `busy`, panel tidak bisa ditutup. */
  busy?: boolean;
  /** Form sudah diubah: menutup panel meminta konfirmasi dulu. */
  dirty?: boolean;
  size?: 'md' | 'lg';
}

/**
 * Panel form/detail yang dibuka dari tombol.
 * - ≥768 px: panel melayang dari kanan (480/640 px), daftar di belakang tetap terlihat.
 * - <768 px: bottom sheet dengan pegangan; bisa digeser turun untuk menutup.
 * Focus trap, Esc, klik latar, kunci scroll, dan fokus kembali ke pemicu.
 */
export function Sheet(props: SheetProps) {
  return createPortal(
    <AnimatePresence>{props.open && <SheetPanel key="sheet" {...props} />}</AnimatePresence>,
    document.body,
  );
}

function SheetPanel({
  onClose,
  title,
  description,
  children,
  footer,
  onSubmit,
  busy = false,
  dirty = false,
  size = 'md',
}: SheetProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const isDesktop = useMediaQuery(MD_QUERY);
  const reduceMotion = useReducedMotion();
  const dragControls = useDragControls();
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const requestClose = () => {
    if (busy) return;
    if (dirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  // Toast menyingkir dari area footer selama panel terbuka.
  useEffect(() => registerOverlay(size === 'lg' ? 'lg' : 'md'), [size]);

  useModalBehavior(panelRef, true, () => {
    if (confirmDiscard) setConfirmDiscard(false);
    else requestClose();
  });

  const hidden = reduceMotion ? { opacity: 0 } : isDesktop ? { x: '105%' } : { y: '100%' };
  const shown = reduceMotion ? { opacity: 1 } : isDesktop ? { x: 0 } : { y: 0 };

  const body = (
    <>
      <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">{children}</div>
      {confirmDiscard ? (
        <div
          role="alert"
          className="flex flex-col gap-3 border-t border-amber-200 bg-amber-50 px-5 py-4 sm:px-6 pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <p className="text-sm font-medium text-amber-900">
            Perubahan belum disimpan. Tutup panel dan buang isian?
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmDiscard(false)} data-autofocus>
              Lanjut mengisi
            </Button>
            <Button variant="danger" onClick={onClose}>
              Buang perubahan
            </Button>
          </div>
        </div>
      ) : (
        footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-white px-5 py-4 sm:px-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )
      )}
    </>
  );

  return (
    <div className="fixed inset-0 z-[110] print:hidden">
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: panelExit }}
        transition={fadeTransition}
        onClick={requestClose}
      />

      <motion.div
        ref={panelRef}
        data-modal-panel
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        initial={hidden}
        animate={shown}
        exit={{ ...hidden, transition: panelExit }}
        transition={panelEnter}
        drag={!isDesktop && !reduceMotion ? 'y' : false}
        dragControls={dragControls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.7 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 110 || info.velocity.y > 600) requestClose();
        }}
        className={cn(
          'absolute flex flex-col bg-white outline-none',
          'inset-x-0 bottom-0 max-h-[92dvh] rounded-t-3xl shadow-2xl',
          'md:inset-x-auto md:bottom-3 md:right-3 md:top-3 md:max-h-none md:rounded-3xl md:shadow-sheet',
          size === 'lg' ? 'md:w-[640px]' : 'md:w-[480px]',
          'md:max-w-[calc(100vw-1.5rem)]',
        )}
      >
        {/* Pegangan geser (mobile) */}
        <div
          data-sheet-handle
          className="flex justify-center pt-3 pb-1 md:hidden touch-none cursor-grab active:cursor-grabbing"
          onPointerDown={(event) => dragControls.start(event)}
          aria-hidden="true"
        >
          <span className="h-1.5 w-10 rounded-full bg-slate-300" />
        </div>

        <header
          className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 pb-4 pt-2 md:pt-5 sm:px-6"
          onPointerDown={(event) => {
            if (!isDesktop && !(event.target as HTMLElement).closest('button')) dragControls.start(event);
          }}
        >
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-bold text-slate-900 leading-snug">
              {title}
            </h2>
            {description && (
              <div id={descriptionId} className="mt-1 text-sm text-slate-500 wrap-break-word">
                {description}
              </div>
            )}
          </div>
          <IconButton aria-label="Tutup panel" icon={<X size={18} />} onClick={requestClose} disabled={busy} className="-mr-2 -mt-1" />
        </header>

        {onSubmit ? (
          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
            {body}
          </form>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">{body}</div>
        )}
      </motion.div>
    </div>
  );
}
