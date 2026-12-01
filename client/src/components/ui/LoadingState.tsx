import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface LoadingStateProps {
  label?: string;
  className?: string;
}

export function LoadingState({ label = 'Memuat data...', className }: LoadingStateProps) {
  return (
    <div className={cn('flex items-center justify-center gap-3 py-10 text-sm text-slate-500', className)}>
      <Loader2 size={20} className="animate-spin text-primary" />
      <span>{label}</span>
    </div>
  );
}
