import { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { getPageTitle } from '../../config/navigation';
import { ActionCountsProvider } from '../../contexts/ActionCountsProvider';
import { useAuth } from '../../contexts/useAuth';
import { ToastProvider } from '../ui/ToastProvider';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';

/**
 * Bingkai aplikasi.
 * - Desktop (≥1024 px): sidebar hijau melayang + kanvas putih membulat yang
 *   menggulir sendiri.
 * - Layar kecil: bar atas sticky, konten langsung di latar terang dan
 *   digulir oleh dokumen (tanpa kanvas) agar lebar layar tidak terbuang.
 */
export function MainLayout() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  // Halaman baru selalu dibuka dari atas, dan judul tab mengikuti halaman.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
    if (user) document.title = `${getPageTitle(pathname, user.role)} · Sistem Bimbingan Skripsi`;
  }, [pathname, user]);

  return (
    <ToastProvider>
      <ActionCountsProvider>
        <div className="min-h-dvh w-full bg-canvas lg:h-dvh lg:overflow-hidden lg:bg-frame lg:p-4 print:h-auto print:min-h-0 print:overflow-visible print:bg-white print:p-0">
          <a
            href="#konten"
            className="sr-only z-[140] rounded-xl bg-white px-4 py-3 text-sm font-semibold text-primary shadow-lg focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
          >
            Lewati ke konten
          </a>
          <Sidebar />
          <MobileNav />

          <main
            id="konten"
            ref={mainRef}
            tabIndex={-1}
            className="relative px-4 pb-24 pt-5 outline-none sm:px-6 sm:pt-6 lg:ml-[84px] lg:h-full lg:overflow-y-auto lg:rounded-[2.5rem] lg:border lg:border-slate-200 lg:bg-white lg:px-8 lg:py-8 lg:shadow-sm print:ml-0 print:h-auto print:overflow-visible print:rounded-none print:border-0 print:p-0 print:shadow-none"
          >
            <Outlet />
          </main>
        </div>
      </ActionCountsProvider>
    </ToastProvider>
  );
}
