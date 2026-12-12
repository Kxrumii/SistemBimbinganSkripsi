import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../../contexts/useAuth';
import { useActionCounts } from '../../hooks/useActionCounts';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { cn } from '../../lib/utils';
import { getNavItems, getPageTitle } from '../../config/navigation';
import { ROLE_LABEL } from '../../lib/labels';
import { fadeTransition, panelEnter, panelExit } from '../../lib/motion';
import { Avatar } from '../ui/Avatar';
import { IconButton } from '../ui/IconButton';
import { BrandMark } from './BrandMark';
import { ProfileDialog } from './ProfileDialog';

/**
 * Navigasi di bawah 1024 px: bar atas sticky (tombol menu, judul halaman,
 * avatar) dan drawer hijau dari kiri. Sidebar desktop disembunyikan pada
 * breakpoint yang sama.
 *
 * Sengaja TANPA layoutId: "green-sidebar"/"active-pill" milik sidebar desktop.
 */
export function MobileNav() {
  const { user } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Tutup drawer setiap pindah halaman atau saat layar melebar ke desktop.
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      if (window.innerWidth >= 1024) setOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open]);

  if (!user) return null;
  const title = getPageTitle(location.pathname, user.role);

  return (
    <>
      <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-slate-200/80 bg-white/85 px-3 backdrop-blur-md supports-[backdrop-filter]:bg-white/75 lg:hidden print:hidden">
        <IconButton
          variant="brand"
          aria-label="Buka menu"
          aria-expanded={open}
          aria-controls="mobile-nav-drawer"
          icon={<Menu size={20} />}
          onClick={() => setOpen(true)}
        />
        <p className="min-w-0 flex-1 truncate font-heading text-base font-bold text-slate-900">{title}</p>
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          aria-haspopup="dialog"
          aria-label="Profil saya"
          className="-mr-1 inline-flex h-11 w-11 items-center justify-center rounded-full outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          <Avatar name={user.name} size="sm" />
        </button>
      </header>

      <AnimatePresence>
        {open && (
          <Drawer
            key="drawer"
            onClose={() => setOpen(false)}
            onOpenProfile={() => {
              setOpen(false);
              setProfileOpen(true);
            }}
          />
        )}
      </AnimatePresence>
      <ProfileDialog open={profileOpen} onClose={() => setProfileOpen(false)} />
    </>
  );
}

function Drawer({ onClose, onOpenProfile }: { onClose: () => void; onOpenProfile: () => void }) {
  const { user, logout } = useAuth();
  const { counts } = useActionCounts();
  const location = useLocation();
  const reduceMotion = useReducedMotion();
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useModalBehavior(panelRef, true, onClose, { initialFocus: closeRef });

  if (!user) return null;
  const menuItems = getNavItems(user.role);

  return (
    <div className="fixed inset-0 z-[95] lg:hidden print:hidden">
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: panelExit }}
        transition={fadeTransition}
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]"
      />
      <motion.aside
        ref={panelRef}
        id="mobile-nav-drawer"
        data-modal-panel
        role="dialog"
        aria-modal="true"
        aria-label="Menu navigasi"
        tabIndex={-1}
        initial={reduceMotion ? { opacity: 0 } : { x: '-100%' }}
        animate={reduceMotion ? { opacity: 1 } : { x: 0 }}
        exit={reduceMotion ? { opacity: 0 } : { x: '-100%', transition: panelExit }}
        transition={panelEnter}
        className="absolute inset-y-0 left-0 flex w-[300px] max-w-[85vw] flex-col justify-between overflow-y-auto rounded-r-[2rem] bg-brand-gradient text-white shadow-2xl outline-none"
      >
        <div className="flex flex-col gap-6">
          <div className="flex items-center gap-3 px-5 pt-5">
            <BrandMark />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="font-heading text-base font-bold tracking-tight text-white">Sistem Bimbingan</p>
              <p className="font-heading text-base font-bold tracking-tight text-white">Skripsi</p>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Tutup menu"
              className="-mr-1 inline-flex h-10 w-10 items-center justify-center rounded-xl text-emerald-100 transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-emerald-300/70 outline-none"
            >
              <X size={20} />
            </button>
          </div>

          <nav aria-label="Navigasi utama" className="flex flex-col gap-1.5 px-4">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path || location.pathname.startsWith(`${item.path}/`);
              const count = counts[item.id as keyof typeof counts] ?? 0;
              return (
                <Link
                  key={item.id}
                  to={item.path}
                  onClick={onClose}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'relative flex min-h-12 items-center gap-3 rounded-2xl px-3 outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-emerald-300/70',
                    isActive
                      ? 'border border-emerald-400/30 bg-emerald-500/20 text-white'
                      : 'text-emerald-100/80 hover:bg-white/10 hover:text-white active:bg-white/10',
                  )}
                >
                  <Icon size={20} className={cn('shrink-0', isActive ? 'text-emerald-300' : 'text-emerald-200')} aria-hidden="true" />
                  <span className={cn('flex-1 text-sm tracking-wide', isActive ? 'font-bold' : 'font-medium')}>{item.label}</span>
                  {count > 0 && (
                    <span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-tertiary">
                      {count}
                      <span className="sr-only"> perlu tindakan</span>
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-2 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6">
          <button
            type="button"
            onClick={onOpenProfile}
            aria-haspopup="dialog"
            className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3 text-left outline-none transition-colors hover:bg-white/10 active:bg-white/10 focus-visible:ring-2 focus-visible:ring-emerald-300/70"
          >
            <Avatar name={user.name} size="sm" variant="light" />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-semibold text-white">{user.name}</span>
              <span className="block truncate text-xs text-emerald-200/80">{ROLE_LABEL[user.role]}</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-emerald-200/80" aria-hidden="true" />
            <span className="sr-only">, buka profil saya</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              void logout();
            }}
            className="flex min-h-12 items-center gap-3 rounded-2xl px-3 text-sm font-medium text-rose-200 outline-none transition-colors hover:bg-white/10 hover:text-rose-100 focus-visible:ring-2 focus-visible:ring-emerald-300/70"
          >
            <LogOut size={20} className="shrink-0" aria-hidden="true" />
            Keluar
          </button>
        </div>
      </motion.aside>
    </div>
  );
}
