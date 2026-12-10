import { cn } from '../../lib/utils';

/** Inisial nama tanpa gelar (mis. "Dr. Budi Santoso, M.Kom." menjadi "BS"). */
function initialsOf(name: string): string {
  const parts = name
    .split(',')[0]
    .trim()
    .split(/\s+/)
    .filter((part) => part && !part.includes('.'));
  if (parts.length === 0) return name.trim().slice(0, 1).toUpperCase() || '?';
  const letters = parts.length === 1 ? parts[0].slice(0, 2) : `${parts[0][0]}${parts[parts.length - 1][0]}`;
  return letters.toUpperCase();
}

export interface AvatarProps {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  /** `light` untuk latar hijau (sidebar/drawer), `brand` untuk latar putih. */
  variant?: 'light' | 'brand' | 'muted';
  className?: string;
}

const SIZE = { sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-14 w-14 text-lg' } as const;
const VARIANT = {
  light: 'bg-gradient-to-tr from-amber-200 to-emerald-200 text-tertiary',
  brand: 'bg-brand-gradient text-white',
  muted: 'bg-slate-100 text-slate-600',
} as const;

/** Inisial nama dalam lingkaran. Dekoratif: nama selalu ditulis di dekatnya. */
export function Avatar({ name, size = 'md', variant = 'brand', className }: AvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full font-bold',
        SIZE[size],
        VARIANT[variant],
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}
