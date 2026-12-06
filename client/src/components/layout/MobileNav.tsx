import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link, useLocation } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../../contexts/useAuth';
import { cn } from '../../lib/utils';
import { getNavItems } from '../../config/navigation';
import { ROLE_LABEL } from '../../lib/labels';

/**
 * Navigasi mobile (di bawah breakpoint lg): tombol hamburger mengambang di
 * kiri-atas plus drawer menu. Sidebar desktop (Sidebar.tsx) disembunyikan pada
 * breakpoint yang sama, jadi keduanya tidak pernah tampil bersamaan.
 *
 * Sengaja TANPA layoutId — layoutId "green-sidebar"/"active-pill" milik sidebar
 * desktop tidak boleh diperebutkan dua elemen.
 *
 * Aksesibilitas: selama drawer terbuka, fokus keyboard dikunci di tombol
 * hamburger (berfungsi sebagai tombol tutup) dan isi drawer, scroll halaman di
 * belakangnya dikunci, dan fokus kembali ke tombol hamburger saat ditutup.
 */
const FOCUSABLE = 'a[href], button:not([disabled])';

export function MobileNav() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const wasOpen = useRef(false);

  // Tutup drawer setiap pindah halaman.
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  // Fokus masuk ke drawer saat dibuka dan kembali ke tombol hamburger saat ditutup.
  useEffect(() => {
    if (open) {
      drawerRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    } else if (wasOpen.current) {
      toggleRef.current?.focus();
    }
    wasOpen.current = open;
  }, [open]);

  // Kunci scroll halaman di belakang drawer.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  // Esc menutup, Tab berputar di dalam drawer, dan layar yang melebar ke
  // breakpoint desktop menutup drawer.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        return;
      }
      if (event.key !== 'Tab' || !toggleRef.current || !drawerRef.current) return;
      const focusables = [
        toggleRef.current,
        ...drawerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
      ];
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      const inside = focusables.some((element) => element === active);
      if (event.shiftKey && (active === first || !inside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !inside)) {
        event.preventDefault();
        first.focus();
      }
    };
    const onResize = () => {
      if (window.innerWidth >= 1024) setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  if (!user) return null;

  const menuItems = getNavItems(user.role);

  return (
    <>
      {/* Tombol hamburger mengambang (44px) — hanya di bawah lg */}
      <button
        ref={toggleRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? 'Tutup menu' : 'Buka menu'}
        aria-expanded={open}
        aria-controls="mobile-nav-drawer"
        className="lg:hidden fixed top-3 left-3 z-[100] h-11 w-11 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-black/25 bg-gradient-to-b from-[#113d2f] via-[#144536] to-[#1b5e48] transition active:scale-95 print:hidden"
      >
        {open ? <X size={22} /> : <Menu size={22} />}
      </button>

      {/* Backdrop */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="mobile-nav-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setOpen(false)}
            className="lg:hidden fixed inset-0 z-[90] bg-slate-900/50 backdrop-blur-sm print:hidden"
          />
        )}
      </AnimatePresence>

      {/* Panel drawer */}
      <AnimatePresence>
        {open && (
          <motion.aside
            ref={drawerRef}
            key="mobile-nav-drawer"
            id="mobile-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'tween', duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
            className="lg:hidden fixed inset-y-0 left-0 z-[95] w-[300px] max-w-[85vw] flex flex-col justify-between overflow-y-auto bg-gradient-to-b from-[#113d2f] via-[#144536] to-[#1b5e48] text-white shadow-2xl print:hidden"
          >
            <div className="flex flex-col gap-6">
              {/* Brand Header (ruang atas dibiarkan untuk tombol X mengambang) */}
              <div className="flex items-center gap-4 px-5 pt-16">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20 shrink-0">
                  <svg className="w-6 h-6 text-emerald-300" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>
                </div>
                <div className="overflow-hidden whitespace-nowrap leading-tight">
                  <h1 className="font-bold text-lg tracking-tight text-white">SBS A4</h1>
                  <p className="text-[11px] font-medium text-emerald-200/70 tracking-wide">Sistem Bimbingan</p>
                </div>
              </div>

              {/* Navigation Menu (dinamis berdasarkan role, selalu berlabel) */}
              <nav className="flex flex-col gap-2 px-4">
                {menuItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = location.pathname.startsWith(item.path);

                  return (
                    <Link
                      key={item.id}
                      to={item.path}
                      onClick={() => setOpen(false)}
                      className={cn(
                        'relative flex items-center gap-4 px-4 py-3 rounded-2xl transition-all duration-200',
                        isActive
                          ? 'text-white'
                          : 'text-emerald-100/70 hover:bg-white/10 hover:text-white active:bg-white/10',
                      )}
                    >
                      {isActive && (
                        <span className="absolute inset-0 rounded-2xl bg-emerald-500/20 border border-emerald-400/30" />
                      )}
                      <Icon
                        size={20}
                        className={cn('relative shrink-0', isActive ? 'text-emerald-300' : 'text-emerald-200')}
                      />
                      <span className={cn('relative text-sm tracking-wide', isActive ? 'font-bold' : 'font-medium')}>
                        {item.label}
                      </span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            {/* Bottom Section: User Profile & Logout */}
            <div className="flex flex-col gap-3 px-4 pb-6">
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/5 border border-white/10">
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-200 to-emerald-200 text-tertiary font-bold text-xs flex items-center justify-center shrink-0">
                  {user.name.substring(0, 2).toUpperCase()}
                </div>
                <div className="overflow-hidden leading-tight flex-1">
                  <p className="text-xs font-semibold text-white truncate">{user.name}</p>
                  <p className="text-[10px] text-emerald-200/70 truncate">{ROLE_LABEL[user.role]}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  void logout();
                }}
                className="flex items-center gap-4 px-4 py-3 rounded-xl text-xs text-rose-300 hover:text-rose-200 hover:bg-white/5 transition"
              >
                <LogOut size={20} className="shrink-0" />
                <span className="font-medium">Keluar</span>
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
