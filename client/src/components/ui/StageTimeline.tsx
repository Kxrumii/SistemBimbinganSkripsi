import { CheckCircle2, Lock, PlayCircle } from 'lucide-react';
import { PROGRESS_STEPS } from '../../lib/labels';
import type { ProgressStep } from '../../types';
import { cn } from '../../lib/utils';

export interface StageHistoryEntry {
  step: ProgressStep;
  at: string;
}

interface StageTimelineProps {
  currentStage: ProgressStep;
  history?: StageHistoryEntry[];
}

function formatDate(value?: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Menampilkan urutan tahapan skripsi. Tidak memakai persentase atau progress bar numerik.
 */
export function StageTimeline({ currentStage, history = [] }: StageTimelineProps) {
  const currentIndex = PROGRESS_STEPS.findIndex((step) => step.key === currentStage);
  const historyByStep = new Map(history.map((entry) => [entry.step, entry.at]));

  return (
    <div className="overflow-x-auto">
      <div className="relative min-w-[720px] pt-2 pb-2">
        <div className="absolute top-8 left-10 right-10 h-1 rounded-full bg-slate-100" aria-hidden="true" />

        <ol className="relative z-10 flex justify-between">
          {PROGRESS_STEPS.map((step, index) => {
            const isDone = currentIndex >= 0 && index < currentIndex;
            const isActive = index === currentIndex;
            const dateLabel = formatDate(historyByStep.get(step.key));

            return (
              <li key={step.key} className="flex w-32 flex-col items-center text-center">
                <div
                  className={cn(
                    'mb-4 flex h-12 w-12 items-center justify-center rounded-full border-4 border-white shadow-sm',
                    isDone && 'bg-primary text-white',
                    isActive && 'border-primary bg-white text-primary ring-4 ring-primary/20',
                    !isDone && !isActive && 'border-slate-200 bg-slate-50 text-slate-400',
                  )}
                >
                  {isDone ? <CheckCircle2 size={20} /> : isActive ? <PlayCircle size={20} /> : <Lock size={16} />}
                </div>
                <h3 className={cn('text-sm font-bold', isActive ? 'text-primary' : 'text-slate-800')}>
                  {step.label}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {dateLabel ?? (isActive ? 'Sedang berjalan' : 'Belum dimulai')}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
