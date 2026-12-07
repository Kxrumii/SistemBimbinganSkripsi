import { Outlet } from 'react-router-dom';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';

export function MainLayout() {
  return (
    <div className="h-dvh w-full bg-[#f1f5f9] p-2 sm:p-4 overflow-hidden relative print:h-auto print:overflow-visible print:bg-white print:p-0">
      <Sidebar />
      <MobileNav />

      <main className="h-full bg-white rounded-2xl sm:rounded-3xl lg:rounded-[2.5rem] p-4 sm:p-6 lg:p-8 pt-16 lg:pt-8 overflow-y-auto shadow-sm border border-slate-200 relative z-10 ml-0 lg:ml-[68px] print:h-auto print:overflow-visible print:ml-0 print:p-0 print:rounded-none print:border-0 print:shadow-none">
        <Outlet />
      </main>

    </div>
  );
}
