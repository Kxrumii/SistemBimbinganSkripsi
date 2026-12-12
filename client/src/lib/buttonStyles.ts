import { cn } from './utils';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-white shadow-sm hover:bg-primary-hover',
  secondary: 'bg-surface-muted text-ink hover:bg-border-subtle',
  outline: 'border border-border-subtle bg-white text-carbon hover:border-border-hover hover:bg-surface-muted',
  ghost: 'text-carbon hover:bg-surface-muted',
  danger: 'bg-error text-white shadow-sm hover:bg-[#9c1414]',
};

// Target sentuh minimal 40 px di layar kecil; `sm` baru mengecil di ≥640 px.
const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: 'h-10 sm:h-9 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-base',
};

/** Kelas tombol, juga dipakai untuk `Link` yang tampil sebagai tombol. */
export function buttonClassName(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string): string {
  return cn(
    'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold select-none',
    'transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-standard active:scale-[0.98]',
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2',
    'disabled:opacity-50 disabled:pointer-events-none',
    VARIANT_CLASS[variant],
    SIZE_CLASS[size],
    className,
  );
}
