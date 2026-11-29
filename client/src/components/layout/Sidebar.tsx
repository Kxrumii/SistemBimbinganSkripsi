import { useState } from 'react';
import { motion } from 'framer-motion';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { 
  LayoutGrid, FileText, Calendar, CheckSquare, MessageSquare, BarChart3, 
  Settings, LogOut 
} from 'lucide-react';
import { cn } from '../../lib/utils';

const MENU_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid, path: '/app/dashboard' },
  { id: 'judul', label: 'Pengajuan Judul', icon: FileText, path: '/app/judul' },
  { id: 'jadwal', label: 'Jadwal Bimbingan', icon: Calendar, path: '/app/jadwal' },
  { id: 'revisi', label: 'Berkas Revisi', icon: CheckSquare, path: '/app/revisi', badge: 3 },
  { id: 'catatan', label: 'Catatan Dosen', icon: MessageSquare, path: '/app/catatan' },
  { id: 'progres', label: 'Monitoring Progres', icon: BarChart3, path: '/app/progres' },
];

export function Sidebar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [isExpanded, setIsExpanded] = useState(false);

  if (!user) return null;

  return (
    <motion.aside 
      layoutId="green-sidebar"
      initial={false}
      animate={{ width: isExpanded ? 260 : 72 }}
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
      onMouseEnter={() => setIsExpanded(true)}
      onMouseLeave={() => setIsExpanded(false)}
      className="fixed top-3 left-3 sm:top-4 sm:left-4 h-[calc(100vh-24px)] sm:h-[calc(100vh-32px)] flex flex-col justify-between py-6 bg-gradient-to-b from-[#113d2f] via-[#144536] to-[#1b5e48] text-white z-50 shadow-2xl rounded-[2.5rem] overflow-hidden"
    >
      <div className="flex flex-col gap-6 w-full">
        {/* Brand Header */}
        <div className={cn(
          "flex items-center h-10 shrink-0 transition-all duration-300",
          isExpanded ? "px-6" : "justify-center w-full"
        )}>
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20 shrink-0">
            <svg className="w-6 h-6 text-emerald-300" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>
          </div>
          
          <motion.div 
            animate={{ width: isExpanded ? 'auto' : 0, opacity: isExpanded ? 1 : 0, marginLeft: isExpanded ? 16 : 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden whitespace-nowrap"
          >
            <h1 className="font-bold text-lg leading-tight tracking-tight text-white">SBS A4</h1>
            <p className="text-[11px] font-medium text-emerald-200/70 tracking-wide">Sistem Bimbingan</p>
          </motion.div>
        </div>

        {/* Navigation Menu */}
        <nav className="flex flex-col gap-2 w-full px-4">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;

            return (
              <Link
                key={item.id}
                to={item.path}
                className={cn(
                  "relative flex items-center rounded-2xl transition-all duration-300 group",
                  // Gunakan mx-auto agar saat mengecil (w-10) posisinya tepat di tengah
                  isExpanded ? "px-4 py-3 gap-4 w-full" : "w-10 h-10 justify-center mx-auto p-0",
                  isActive ? "text-white" : "text-emerald-100/70 hover:bg-white/10 hover:text-white"
                )}
              >
                {/* Active Pill (Kotak penanda menu) */}
                {isActive && (
                  <motion.div
                    layoutId="active-pill"
                    className="absolute inset-0 bg-emerald-500/20 border border-emerald-400/30 rounded-2xl -z-10"
                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                  />
                )}

                {/* Ikon */}
                <Icon 
                  size={20} 
                  className={cn(
                    "shrink-0 transition-colors z-10", 
                    isActive ? "text-emerald-300" : "text-emerald-200"
                  )} 
                />

                {/* Teks Menu */}
                <motion.div 
                  animate={{ width: isExpanded ? 'auto' : 0, opacity: isExpanded ? 1 : 0 }}
                  transition={{ duration: 0.3 }}
                  className="overflow-hidden whitespace-nowrap z-10"
                >
                  <span className={cn("text-sm tracking-wide", isActive ? "font-bold" : "font-medium")}>
                    {item.label}
                  </span>
                </motion.div>

                {/* Badge Angka */}
                <motion.div
                  animate={{ width: isExpanded ? 'auto' : 0, opacity: isExpanded ? 1 : 0 }}
                  transition={{ duration: 0.3 }}
                  // HANYA gunakan ml-auto saat expanded. Jika collapsed, jangan pakai ml-auto
                  // agar tidak mendorong ikon ke kiri.
                  className={cn("overflow-hidden z-10", isExpanded && "ml-auto")}
                >
                  {item.badge && (
                    <span className="bg-amber-400 text-forest-950 text-[10px] font-bold h-5 w-5 rounded-full flex items-center justify-center shrink-0">
                      {item.badge}
                    </span>
                  )}
                </motion.div>

                {/* Badge Titik (Saat Collapsed) */}
                {!isExpanded && item.badge && (
                  <span className="absolute top-0 right-0 w-2.5 h-2.5 bg-amber-400 rounded-full ring-2 ring-[#113d2f] z-20" />
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom Section */}
      <div className="flex flex-col gap-3 w-full px-4">
        <div className="flex flex-col gap-1 w-full">
           <button className={cn(
             "flex items-center text-xs text-emerald-100/60 hover:text-white transition rounded-xl hover:bg-white/5",
             isExpanded ? "px-4 py-3 gap-4 w-full" : "w-10 h-10 justify-center mx-auto p-0"
           )}>
             <Settings size={20} className="shrink-0" />
             <motion.div animate={{ width: isExpanded ? 'auto' : 0, opacity: isExpanded ? 1 : 0 }} className="overflow-hidden whitespace-nowrap">
               <span>Pengaturan</span>
             </motion.div>
           </button>

           <button onClick={logout} className={cn(
             "flex items-center text-xs text-rose-300 hover:text-rose-200 transition rounded-xl hover:bg-white/5",
             isExpanded ? "px-4 py-3 gap-4 w-full" : "w-10 h-10 justify-center mx-auto p-0"
           )}>
             <LogOut size={20} className="shrink-0" />
             <motion.div animate={{ width: isExpanded ? 'auto' : 0, opacity: isExpanded ? 1 : 0 }} className="overflow-hidden whitespace-nowrap">
               <span>Keluar</span>
             </motion.div>
           </button>
        </div>

        
      </div>
    </motion.aside>
  );
}