import type { Transition } from 'framer-motion';

/**
 * Standar gerak aplikasi. Sama dengan token `--ease-*` di index.css.
 * - mikro (hover, tekan): 150 ms
 * - dialog, toast, tab: 200–250 ms
 * - panel besar (Sheet, drawer, sidebar): 280–320 ms
 * Keluar sekitar 70% dari durasi masuk. Hanya transform dan opacity yang
 * dianimasikan, kecuali lebar sidebar.
 */
export const EASE_STANDARD = [0.2, 0, 0, 1] as const;
export const EASE_EMPHASIZED = [0.32, 0.72, 0, 1] as const;

export const DURATION = {
  micro: 0.15,
  short: 0.22,
  medium: 0.3,
} as const;

export const panelEnter: Transition = { type: 'tween', duration: DURATION.medium, ease: EASE_EMPHASIZED };
export const panelExit: Transition = { type: 'tween', duration: DURATION.medium * 0.7, ease: EASE_STANDARD };
export const fadeTransition: Transition = { type: 'tween', duration: DURATION.short, ease: EASE_STANDARD };
