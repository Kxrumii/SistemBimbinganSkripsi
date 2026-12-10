import { Check, Circle } from 'lucide-react';
import { PROGRESS_STEPS } from '../../lib/labels';
import { formatDate } from '../../lib/format';
import type { ProgressStep } from '../../types';
import { cn } from '../../lib/utils';

export interface StageHistoryEntry {
  step: ProgressStep;
  at: string;
}

interface StageTimelineProps {
  currentStage: ProgressStep;
  history?: StageHistoryEntry[];
  /** Skripsi dihentikan: tahap aktif tidak ditandai "sedang berjalan". */
  stopped?: boolean;
}

/**
 * Urutan tahapan skripsi (tanpa persentase), dengan keterangan pemicu tiap tahap. Horizontal di ≥768 px, vertikal di
 * layar kecil sehingga tidak perlu digulir menyamping.
 */
export function StageTimeline({ currentStage, history = [], stopped = false }: StageTimelineProps) {
  const currentIndex = PROGRESS_STEPS.findIndex((step) => step.key === currentStage);
  const historyByStep = new Map(history.map((entry) => [entry.step, entry.at]));
  const finished = currentStage === 'COMPLETED';

  return (
    <ol className="relative flex flex-col gap-0 md:flex-row md:justify-between" aria-label="Tahapan skripsi">
      {PROGRESS_STEPS.map((step, index) => {
        const isDone = currentIndex >= 0 && (index < currentIndex || (finished && index === currentIndex));
        const isActive = index === currentIndex && !finished;
        const at = historyByStep.get(step.key);
        const status = isDone
          ? at
            ? formatDate(at)
            : 'Selesai'
          : isActive
            ? stopped
              ? 'Dihentikan di tahap ini'
              : 'Sedang berjalan'
            : 'Belum dimulai';
        const isLast = index === PROGRESS_STEPS.length - 1;

        return (
          <li
            key={step.key}
            aria-current={isActive ? 'step' : undefined}
            className="relative flex gap-3 pb-5 last:pb-0 md:flex-1 md:flex-col md:items-center md:gap-0 md:pb-0 md:text-center"
          >
            {/* Garis penghubung */}
            {!isLast && (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute left-[15px] top-8 bottom-0 w-0.5 md:left-[calc(50%+20px)] md:right-[calc(-50%+20px)] md:top-[15px] md:bottom-auto md:h-0.5 md:w-auto',
                  isDone ? 'bg-primary' : 'bg-slate-200',
                )}
              />
            )}
            <span
              className={cn(
                'relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2',
                isDone && 'border-primary bg-primary text-white',
                isActive && (stopped ? 'border-rose-400 bg-white text-rose-500' : 'border-primary bg-white text-primary ring-4 ring-primary/15'),
                !isDone && !isActive && 'border-slate-200 bg-white text-slate-300',
              )}
            >
              {isDone ? <Check size={16} strokeWidth={3} /> : <Circle size={10} fill="currentColor" />}
            </span>
            <div className="min-w-0 pt-1 md:px-1 md:pt-3">
              <p className={cn('text-sm font-semibold leading-snug', isActive ? (stopped ? 'text-rose-700' : 'text-primary') : isDone ? 'text-slate-900' : 'text-slate-500')}>
                {step.label}
              </p>
              <p className={cn('mt-0.5 text-xs font-medium', isActive && !stopped ? 'text-primary' : 'text-slate-600')}>{status}</p>
              <p className="mt-1 text-xs leading-snug text-slate-500">{step.hint}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
