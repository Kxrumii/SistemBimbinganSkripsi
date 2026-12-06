import { useState } from 'react';
import { motion } from 'framer-motion';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/useAuth';
import { LogOut } from 'lucide-react';
import { cn } from '../../lib/utils';
import { getNavItems } from '../../config/navigation';
import { ROLE_LABEL } from '../../lib/labels';

export function Sidebar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [isExpanded, setIsExpanded] = useState(false);

  if (!user) return null;

  // Mengambil menu sesuai role user yang sedang login
  const menuItems = getNavItems(user.role);

  return (
    <motion.aside 
      layoutId="green-sidebar"
      initial={false}
      animate={{ width: isExpanded ? 260 : 72 }}
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
      onMouseEnter={() => setIsExpanded(true)}
      onMouseLeave={() => setIsExpanded(false)}
      className="fixed top-3 left-3 sm:top-4 sm:left-4 hidden lg:flex h-[calc(100vh-24px)] sm:h-[calc(100vh-32px)] flex-col justify-between py-6 bg-gradient-to-b from-[#113d2f] via-[#144536] to-[#1b5e48] text-white z-50 shadow-2xl rounded-[2.5rem] overflow-hidden print:hidden"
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

        {/* Navigation Menu (Dinamis berdasarkan role) */}
        <nav className="flex flex-col gap-2 w-full px-4">
          {menuItems.map((item) => {
            const Icon = item.icon;
            // Cek apakah path saat ini cocok dengan menu
            const isActive = location.pathname.startsWith(item.path);

            return (
              <Link
                key={item.id}
                to={item.path}
                className={cn(
                  "relative flex items-center rounded-2xl transition-all duration-300 group",
                  isExpanded ? "px-4 py-3 gap-4 w-full" : "w-10 h-10 justify-center mx-auto p-0",
                  isActive ? "text-white" : "text-emerald-100/70 hover:bg-white/10 hover:text-white"
                )}
              >
                {/* Active Pill */}
                {isActive && (
                  <motion.div
                    layoutId="active-pill"
                    className="absolute inset-0 bg-emerald-500/20 border border-emerald-400/30 rounded-2xl -z-10"
                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                  />
                )}

                <Icon 
                  size={20} 
                  className={cn(
                    "shrink-0 transition-colors z-10", 
                    isActive ? "text-emerald-300" : "text-emerald-200"
                  )} 
                />

                <motion.div 
                  animate={{ width: isExpanded ? 'auto' : 0, opacity: isExpanded ? 1 : 0 }}
                  transition={{ duration: 0.3 }}
                  className="overflow-hidden whitespace-nowrap z-10"
                >
                  <span className={cn("text-sm tracking-wide", isActive ? "font-bold" : "font-medium")}>
                    {item.label}
                  </span>
                </motion.div>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom Section: User Profile & Logout */}
      <div className="flex flex-col gap-3 w-full px-4">
        
        {/* Tombol Logout */}
        <button onClick={logout} className={cn(
          "flex items-center text-xs text-rose-300 hover:text-rose-200 transition rounded-xl hover:bg-white/5",
          isExpanded ? "px-4 py-3 gap-4 w-full" : "w-10 h-10 justify-center mx-auto p-0"
        )}>
          <LogOut size={20} className="shrink-0" />
          <motion.div animate={{ width: isExpanded ? 'auto' : 0, opacity: isExpanded ? 1 : 0 }} className="overflow-hidden whitespace-nowrap">
            <span>Keluar</span>
          </motion.div>
        </button>

        {/* Profil User */}
        <div className={cn(
          "flex items-center rounded-2xl bg-white/5 border border-white/10 transition-all duration-300 mt-2",
          isExpanded ? "p-3 gap-3 w-full" : "w-10 h-10 justify-center p-0 mx-auto"
        )}>
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-200 to-emerald-200 text-forest-950 font-bold text-xs flex items-center justify-center shrink-0">
            {user.name.substring(0, 2).toUpperCase()}
          </div>
          <motion.div 
            animate={{ width: isExpanded ? 'auto' : 0, opacity: isExpanded ? 1 : 0 }}
            className="overflow-hidden leading-tight whitespace-nowrap flex-1"
          >
            <p className="text-xs font-semibold text-white truncate">{user.name}</p>
            <p className="text-[10px] text-emerald-200/70 truncate">{ROLE_LABEL[user.role]}</p>
          </motion.div>
        </div>
      </div>
    </motion.aside>
  );
}