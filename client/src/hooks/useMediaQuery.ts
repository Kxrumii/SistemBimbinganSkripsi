import { useSyncExternalStore } from 'react';

/** `true` bila media query cocok; ikut berubah saat layar diubah ukurannya. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Breakpoint `md` Tailwind (768 px). */
export const MD_QUERY = '(min-width: 768px)';
/** Breakpoint `lg` Tailwind (1024 px), batas sidebar desktop. */
export const LG_QUERY = '(min-width: 1024px)';
