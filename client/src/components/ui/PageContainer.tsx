import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

/** Pembungkus isi halaman: lebar maksimum dan jarak antar-bagian yang seragam. */
export function PageContainer({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mx-auto flex w-full max-w-7xl flex-col gap-5 sm:gap-6', className)}>{children}</div>;
}
