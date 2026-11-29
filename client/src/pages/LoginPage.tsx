import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { GraduationCap, User, Lock, Eye, EyeOff, ArrowRight, BookOpen } from 'lucide-react';
import { cn } from '../lib/utils';
import { motion } from 'framer-motion';

export function LoginPage() {
  const navigate = useNavigate();
  const { login, user } = useAuth();
  
  const [activeRole, setActiveRole] = useState<'MAHASISWA' | 'DOSEN'>('MAHASISWA');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (user) {
      navigate('/app/dashboard');
    }
  }, [user, navigate]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    
    setTimeout(() => {
      login(activeRole); 
    }, 800);
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="min-h-[100dvh] w-full bg-canvas flex items-center justify-center p-4 sm:p-8 lg:p-12"
    >
      
      {/* 
        Container Utama:
        overflow-hidden memastikan lengkungan sudut terlihat rapi
      */}
      <div className="w-full max-w-[1050px] lg:h-[680px] bg-surface relative lg:rounded-[2.5rem] shadow-[0_25px_60px_-15px_rgba(20,69,54,0.15)] lg:border border-border-subtle flex flex-col lg:block overflow-hidden">
        
        {/* ========================================================
            BLOK HIJAU (Header Mobile, Slider Desktop)
            ======================================================== */}
        <motion.div 
          layoutId="green-sidebar"
          transition={{ type: "spring", stiffness: 200, damping: 25 }}
          className={cn(
            // Mobile: tinggi tetap, melengkung di bawah
            "relative w-full h-[280px] flex flex-col justify-center items-center p-6 bg-gradient-to-br from-primary via-primary-hover to-tertiary text-white z-20 rounded-b-[2.5rem]",
            // Desktop: full height, absolute, geser kiri-kanan
            "lg:absolute lg:inset-y-0 lg:h-full lg:w-1/2 lg:rounded-b-none",
            activeRole === 'MAHASISWA' 
              ? "lg:translate-x-0 lg:rounded-r-[4rem]" 
              : "lg:translate-x-full lg:rounded-l-[4rem] lg:rounded-r-none"
          )}
        >
          <div className="absolute top-6 left-6 opacity-10 pointer-events-none lg:top-10 lg:left-10">
            <GraduationCap size={100} className="lg:w-[140px] lg:h-[140px]" />
          </div>

          <div className="relative z-20 text-center space-y-3 lg:space-y-6 max-w-sm">
            <div className="flex items-center justify-center gap-2 mb-1 lg:mb-2">
              <BookOpen size={24} className="lg:w-7 lg:h-7" />
              <span className="font-bold text-lg text-white font-heading lg:text-xl">SBS A4</span>
            </div>
            <h1 className="text-2xl lg:text-4xl font-bold tracking-tight text-white transition-opacity duration-700">
              {activeRole === 'MAHASISWA' ? 'Hello, Mahasiswa!' : 'Hello, Dosen!'}
            </h1>
            <p className="text-white/80 text-sm lg:text-base font-medium transition-opacity duration-700">
              {activeRole === 'MAHASISWA' 
                ? 'Masuk untuk memantau progres skripsi dan catatan revisi Anda.' 
                : 'Masuk untuk membimbing, memberikan catatan, dan menyetujui revisi.'}
            </p>
            
            <div className="pt-4 lg:pt-8">
              <button
                onClick={() => setActiveRole(activeRole === 'MAHASISWA' ? 'DOSEN' : 'MAHASISWA')}
                className="px-5 py-2 lg:px-6 lg:py-2.5 rounded-full border-2 border-white text-white font-semibold text-xs lg:text-sm hover:bg-white hover:text-primary transition-colors duration-300 shadow-lg"
              >
                Masuk sebagai {activeRole === 'MAHASISWA' ? 'Dosen' : 'Mahasiswa'}
              </button>
            </div>
          </div>
        </motion.div>

        {/* ========================================================
            WADAH FORM
            ======================================================== */}
        {/* Di mobile: mengisi sisa layar ke bawah. Di desktop: full screen overlay */}
        <div className="relative w-full flex-1 lg:absolute lg:inset-0 bg-surface min-h-[450px] lg:min-h-0">
          
          {/* ========================================================
              FORM DOSEN (KIRI)
              ======================================================== */}
          <div 
            className={cn(
              "absolute inset-0 flex flex-col justify-center p-6 sm:p-8 lg:p-12 transition-all duration-700",
              // KUNCI PERBAIKAN DESKTOP: left-0 dan right-auto
              "lg:inset-y-0 lg:left-0 lg:right-auto lg:w-1/2",
              activeRole === 'DOSEN' ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
            )}
          >
            <div className="w-full max-w-sm mx-auto space-y-4 lg:space-y-6">
              <div className="text-center lg:text-left space-y-2">
                <h2 className="text-2xl lg:text-3xl font-bold text-ink font-heading">Login Dosen</h2>
                <p className="text-slate-muted text-sm">Masuk untuk membimbing mahasiswa.</p>
              </div>

              <form onSubmit={handleLogin} className="space-y-3 lg:space-y-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink">NIDN / Email</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-muted">
                      <User size={18} />
                    </div>
                    <input type="text" required placeholder="197804152003121002" className="w-full pl-10 pr-4 py-2.5 lg:py-3 bg-surface-muted border border-border-subtle rounded-xl text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink">Kata Sandi</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-muted">
                      <Lock size={18} />
                    </div>
                    <input type={showPassword ? "text" : "password"} required placeholder="••••••••" className="w-full pl-10 pr-10 py-2.5 lg:py-3 bg-surface-muted border border-border-subtle rounded-xl text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-muted hover:text-ink transition-colors">
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={isLoading} className="w-full mt-2 bg-primary hover:bg-primary-hover text-white font-semibold py-3 lg:py-3.5 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 group disabled:opacity-70">
                  {isLoading && activeRole === 'DOSEN' ? (
                    <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>Masuk Dosen <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" /></>
                  )}
                </button>
              </form>
            </div>
          </div>

          {/* ========================================================
              FORM MAHASISWA (KANAN)
              ======================================================== */}
          <div 
            className={cn(
              "absolute inset-0 flex flex-col justify-center p-6 sm:p-8 lg:p-12 transition-all duration-700",
              // KUNCI PERBAIKAN DESKTOP: left-auto dan right-0
              "lg:inset-y-0 lg:left-auto lg:right-0 lg:w-1/2",
              activeRole === 'MAHASISWA' ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
            )}
          >
            <div className="w-full max-w-sm mx-auto space-y-4 lg:space-y-6">
              <div className="text-center lg:text-left space-y-2">
                <h2 className="text-2xl lg:text-3xl font-bold text-ink font-heading">Login Mahasiswa</h2>
                <p className="text-slate-muted text-sm">Pantau progres skripsi dan revisi Anda.</p>
              </div>

              <form onSubmit={handleLogin} className="space-y-3 lg:space-y-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink">NIM / Email</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-muted">
                      <User size={18} />
                    </div>
                    <input type="text" required placeholder="1247050031" className="w-full pl-10 pr-4 py-2.5 lg:py-3 bg-surface-muted border border-border-subtle rounded-xl text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-ink">Kata Sandi</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-muted">
                      <Lock size={18} />
                    </div>
                    <input type={showPassword ? "text" : "password"} required placeholder="••••••••" className="w-full pl-10 pr-10 py-2.5 lg:py-3 bg-surface-muted border border-border-subtle rounded-xl text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-muted hover:text-ink transition-colors">
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={isLoading} className="w-full mt-2 bg-primary hover:bg-primary-hover text-white font-semibold py-3 lg:py-3.5 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 group disabled:opacity-70">
                  {isLoading && activeRole === 'MAHASISWA' ? (
                    <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>Masuk Mahasiswa <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" /></>
                  )}
                </button>
              </form>
            </div>
          </div>

        </div>
      </div>
    </motion.div>
  );
}