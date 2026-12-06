import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';

export function MainLayout() {
  return (
    <div className="h-screen w-full bg-[#f1f5f9] p-3 sm:p-4 overflow-hidden relative print:h-auto print:overflow-visible print:bg-white print:p-0">
      <Sidebar />

      <main className="h-full bg-white rounded-[2.5rem] p-6 sm:p-8 overflow-y-auto shadow-sm border border-slate-200 relative z-10 ml-[64px] sm:ml-[68px] print:h-auto print:overflow-visible print:ml-0 print:p-0 print:rounded-none print:border-0 print:shadow-none">
        <Outlet />
      </main>
      
    </div>
  );
}