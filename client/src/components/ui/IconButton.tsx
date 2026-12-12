import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../lib/utils';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Wajib: nama tombol untuk pembaca layar. */
  'aria-label': string;
  icon: ReactNode;
  variant?: 'ghost' | 'outline' | 'brand';
}

/** Tombol ikon 40 × 40 px (target sentuh minimal). */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ icon, variant = 'ghost', className, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
        'transition-[background-color,color,transform] duration-150 ease-standard active:scale-95',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2',
        'disabled:opacity-50 disabled:pointer-events-none',
        variant === 'ghost' && 'text-slate-500 hover:bg-slate-100 hover:text-slate-900',
        variant === 'outline' && 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900',
        variant === 'brand' && 'bg-brand-gradient text-white shadow-md shadow-primary/25',
        className,
      )}
      {...props}
    >
      {icon}
    </button>
  ),
);

IconButton.displayName = 'IconButton';
