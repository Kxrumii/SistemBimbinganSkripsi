import { useEffect, useRef, useState, type FocusEvent, type ReactNode } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import { Link, useLocation } from 'react-router-dom';
import { LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useAuth } from '../../contexts/useAuth';
import { useActionCounts } from '../../hooks/useActionCounts';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { cn } from '../../lib/utils';
import { getNavItems } from '../../config/navigation';
import { ROLE_LABEL } from '../../lib/labels';
import { EASE_EMPHASIZED, EASE_STANDARD } from '../../lib/motion';
import { Avatar } from '../ui/Avatar';
import { ProfileDialog } from './ProfileDialog';
import { BrandMark } from './BrandMark';

/**
 * Sidebar desktop (≥1024 px): pill hijau melayang yang melebar saat hover atau
 * fokus keyboard.
 *
 * Supaya animasinya halus:
 * - Geometri setiap baris tetap. Kolom ikon 40 px selalu di posisi x yang sama
 *   dan tidak ada kelas tata letak yang berganti saat melebar, jadi ikon tidak
 *   pernah melompat.
 * - Hanya lebar pill yang dianimasikan (satu tween, tanpa overshoot).
 * - Opacity dan geser label diturunkan langsung dari lebar pill. Label baru
 *   terlihat setelah pill cukup lebar dan sudah hilang sebelum pill menyempit
 *   memotongnya, sehingga teks tidak pernah terpotong di tengah kata.
 */
const COLLAPSED = 72;
const EXPANDED = 280;
/** Rentang lebar tempat label memudar masuk/keluar (lihat `labelStyle`). */
const LABEL_FADE: [number, number] = [226, 272];
const OPEN_DELAY = 120;
const CLOSE_DELAY = 150;

function useLabelStyle(width: MotionValue<number>) {
  const opacity = useTransform(width, LABEL_FADE, [0, 1], { clamp: true });
  const x = useTransform(width, LABEL_FADE, [-6, 0], { clamp: true });
  return { opacity, x };
}

function Label({ width, children, className }: { width: MotionValue<number>; children: ReactNode; className?: string }) {
  const style = useLabelStyle(width);
  return (
    <motion.span style={style} className={cn('min-w-0 whitespace-nowrap', className)}>
      {children}
    </motion.span>
  );
}

function CountBadge({ count, width }: { count: number; width: MotionValue<number> }) {
  // Saat tertutup: titik angka kecil di pojok ikon. Saat terbuka: pill di ujung baris.
  const collapsedOpacity = useTransform(width, [COLLAPSED, COLLAPSED + 40], [1, 0], { clamp: true });
  const expanded = useLabelStyle(width);
  const text = count > 99 ? '99+' : String(count);
  return (
    <>
      <motion.span
        aria-hidden="true"
        style={{ opacity: collapsedOpacity }}
        className="pointer-events-none absolute left-[25px] top-0 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-amber-400 px-1 text-xs font-bold leading-none text-tertiary ring-2 ring-[#144536]"
      >
        {text}
      </motion.span>
      <motion.span
        style={expanded}
        className="ml-auto mr-3 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-tertiary"
      >
        {text}
        <span className="sr-only"> perlu tindakan</span>
      </motion.span>
    </>
  );
}

export function Sidebar() {
  const { user, logout } = useAuth();
  const { counts } = useActionCounts();
  const location = useLocation();
  const reduceMotion = useReducedMotion();
  const noHover = useMediaQuery('(hover: none)');
  const [expanded, setExpanded] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const width = useMotionValue(COLLAPSED);
  const timer = useRef<number | undefined>(undefined);
  const asideRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const controls = animate(width, expanded ? EXPANDED : COLLAPSED, reduceMotion
      ? { duration: 0 }
      : expanded
        ? { type: 'tween', duration: 0.28, ease: EASE_EMPHASIZED }
        : { type: 'tween', duration: 0.24, ease: EASE_STANDARD });
    return () => controls.stop();
  }, [expanded, reduceMotion, width]);

  // Pindah halaman menutup sidebar yang dibuka lewat sentuhan/klik tombol kunci.
  useEffect(() => {
    if (noHover) setExpanded(false);
  }, [location.pathname, noHover]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!user) return null;

  const schedule = (next: boolean, delay: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setExpanded(next), delay);
  };

  const onFocus = (event: FocusEvent<HTMLElement>) => {
    // Hanya fokus keyboard yang melebarkan; klik mouse sudah ditangani hover.
    if (event.target.matches(':focus-visible')) schedule(true, 0);
  };
  const onBlur = (event: FocusEvent<HTMLElement>) => {
    if (!asideRef.current?.contains(event.relatedTarget as Node | null)) schedule(false, 0);
  };

  const menuItems = getNavItems(user.role);
  const rowClass =
    'relative flex h-10 w-full items-center rounded-2xl outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-emerald-300/70';

  return (
    <motion.aside
      ref={asideRef}
      layoutId="green-sidebar"
      transition={{ layout: { type: 'tween', duration: 0.5, ease: EASE_EMPHASIZED } }}
      aria-label="Navigasi utama"
      style={{ width }}
      onMouseEnter={noHover ? undefined : () => schedule(true, OPEN_DELAY)}
      onMouseLeave={noHover ? undefined : () => schedule(false, CLOSE_DELAY)}
      onFocus={onFocus}
      onBlur={onBlur}
      className="fixed bottom-4 left-4 top-4 z-50 hidden flex-col justify-between overflow-hidden rounded-[2.5rem] bg-brand-gradient py-6 text-white shadow-2xl shadow-black/20 lg:flex print:hidden"
    >
      <div className="flex w-full flex-col gap-7">
        {/* Merek */}
        <div className="flex h-10 items-center px-4">
          <BrandMark />
          <Label width={width} className="ml-3 leading-tight">
            <span className="block font-heading text-base font-bold tracking-tight text-white">Sistem Bimbingan</span>
            <span className="block font-heading text-base font-bold tracking-tight text-white">Skripsi</span>
          </Label>
        </div>

        {/* Menu sesuai role */}
        <nav className="flex w-full flex-col gap-1.5 px-4">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path || location.pathname.startsWith(`${item.path}/`);
            const count = counts[item.id as keyof typeof counts] ?? 0;

            return (
              <Link
                key={item.id}
                to={item.path}
                aria-current={isActive ? 'page' : undefined}
                aria-label={count > 0 ? `${item.label}, ${count} perlu tindakan` : undefined}
                title={expanded ? undefined : item.label}
                className={cn(rowClass, isActive ? 'text-white' : 'text-emerald-100/75 hover:bg-white/10 hover:text-white')}
              >
                {isActive && (
                  <motion.span
                    layoutId="active-pill"
                    layoutDependency={location.pathname}
                    transition={reduceMotion ? { duration: 0 } : { type: 'tween', duration: 0.3, ease: EASE_EMPHASIZED }}
                    className="absolute inset-0 rounded-2xl border border-emerald-400/30 bg-emerald-500/20"
                  />
                )}
                <span className="relative flex h-10 w-10 shrink-0 items-center justify-center">
                  <Icon size={20} className={isActive ? 'text-emerald-300' : 'text-emerald-200'} aria-hidden="true" />
                </span>
                <Label width={width} className={cn('relative ml-1 text-sm tracking-wide', isActive ? 'font-bold' : 'font-medium')}>
                  {item.label}
                </Label>
                {count > 0 && <CountBadge count={count} width={width} />}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bawah: kunci sidebar (perangkat sentuh), keluar, profil */}
      <div className="flex w-full flex-col gap-1.5 px-4">
        {noHover && (
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
            className={cn(rowClass, 'text-emerald-100/75 hover:bg-white/10 hover:text-white')}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center">
              {expanded ? <PanelLeftClose size={20} aria-hidden="true" /> : <PanelLeftOpen size={20} aria-hidden="true" />}
            </span>
            <Label width={width} className="ml-1 text-sm font-medium">
              {expanded ? 'Ciutkan menu' : 'Perlebar menu'}
            </Label>
            {!expanded && <span className="sr-only">Perlebar menu</span>}
          </button>
        )}

        <button
          type="button"
          onClick={() => void logout()}
          title={expanded ? undefined : 'Keluar'}
          className={cn(rowClass, 'text-rose-200 hover:bg-white/10 hover:text-rose-100')}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center">
            <LogOut size={20} aria-hidden="true" />
          </span>
          <Label width={width} className="ml-1 text-sm font-medium">
            Keluar
          </Label>
        </button>

        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          aria-haspopup="dialog"
          title={expanded ? undefined : 'Profil saya'}
          className={cn(rowClass, 'mt-2 h-12 text-left hover:bg-white/10')}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center">
            <Avatar name={user.name} size="sm" variant="light" />
          </span>
          <Label width={width} className="ml-2 leading-tight">
            <span className="block max-w-[170px] truncate text-xs font-semibold text-white">{user.name}</span>
            <span className="block text-xs text-emerald-200/80">{ROLE_LABEL[user.role]}</span>
          </Label>
          <span className="sr-only">, buka profil saya</span>
        </button>
      </div>
      <ProfileDialog open={profileOpen} onClose={() => setProfileOpen(false)} />
    </motion.aside>
  );
}
