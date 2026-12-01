import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/useAuth';
import { GraduationCap, Mail, Lock, Eye, EyeOff, ArrowRight, BookOpen, AlertCircle } from 'lucide-react';
import { motion } from 'framer-motion';

export function LoginPage() {
  const navigate = useNavigate();
  const { login, user } = useAuth();
  
  // State untuk form
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      navigate('/app/dashboard');
    }
  }, [user, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    
    try {
      // Memanggil fungsi login dari AuthContext (email + password)
      await login(email, password);
      // Navigasi ditangani oleh useEffect di atas
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Email atau password salah');
      setIsLoading(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="min-h-[100dvh] w-full bg-canvas flex items-center justify-center p-4 sm:p-8 lg:p-12"
    >
      <div className="w-full max-w-[1050px] lg:h-[680px] bg-surface relative lg:rounded-[2.5rem] shadow-[0_25px_60px_-15px_rgba(20,69,54,0.15)] lg:border border-border-subtle flex flex-col lg:flex-row overflow-hidden">
        
        {/* ========================================================
            BLOK HIJAU (Kiri pada Desktop, Atas pada Mobile)
            ======================================================== */}
        <motion.div 
          layoutId="green-sidebar"
          transition={{ type: "spring", stiffness: 200, damping: 25 }}
          className="relative w-full lg:w-1/2 h-[240px] lg:h-full flex flex-col justify-center items-center p-6 lg:p-12 bg-gradient-to-br from-primary via-primary-hover to-tertiary text-white z-20 rounded-b-[2.5rem] lg:rounded-b-none lg:rounded-r-[4rem]"
        >
          <div className="absolute top-6 left-6 opacity-10 pointer-events-none lg:top-10 lg:left-10">
            <GraduationCap size={100} className="lg:w-[160px] lg:h-[160px]" />
          </div>

          <div className="relative z-20 text-center space-y-3 lg:space-y-6 max-w-sm">
            <div className="flex items-center justify-center gap-2 mb-1 lg:mb-4">
              <BookOpen size={28} className="lg:w-9 lg:h-9" />
              <span className="font-bold text-xl lg:text-3xl text-white font-heading">SBS A4</span>
            </div>
            <h1 className="text-2xl lg:text-4xl font-bold tracking-tight text-white">
              Selamat Datang
            </h1>
            <p className="text-white/80 text-sm lg:text-base font-medium">
              Sistem Bimbingan Skripsi Terpadu. Masuk untuk mengelola progres akademik Anda.
            </p>
          </div>
        </motion.div>

        {/* ========================================================
            FORM LOGIN (Kanan pada Desktop, Bawah pada Mobile)
            ======================================================== */}
        <div className="w-full lg:w-1/2 flex flex-col justify-center p-8 lg:p-16">
          <div className="w-full max-w-sm mx-auto space-y-6">
            
            <div className="text-center lg:text-left space-y-2">
              <h2 className="text-2xl lg:text-3xl font-bold text-ink font-heading">Masuk ke Akun</h2>
              <p className="text-slate-muted text-sm">Silakan masukkan email dan kata sandi Anda.</p>
            </div>

            {/* Pesan Error jika login gagal */}
            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-red-600 text-sm">
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
                <p>{error}</p>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              {/* Input Email */}
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-ink">Email</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-muted">
                    <Mail size={18} />
                  </div>
                  <input 
                    type="email" 
                    required 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="email@kampus.ac.id" 
                    className="w-full pl-10 pr-4 py-3 bg-surface-muted border border-border-subtle rounded-xl text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" 
                  />
                </div>
              </div>

              {/* Input Password */}
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-ink">Kata Sandi</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-muted">
                    <Lock size={18} />
                  </div>
                  <input 
                    type={showPassword ? "text" : "password"} 
                    required 
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••" 
                    className="w-full pl-10 pr-10 py-3 bg-surface-muted border border-border-subtle rounded-xl text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" 
                  />
                  <button 
                    type="button" 
                    onClick={() => setShowPassword(!showPassword)} 
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-muted hover:text-ink transition-colors"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <button 
                type="submit" 
                disabled={isLoading} 
                className="w-full mt-4 bg-primary hover:bg-primary-hover text-white font-semibold py-3.5 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 group disabled:opacity-70"
              >
                {isLoading ? (
                  <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>Masuk ke Sistem <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" /></>
                )}
              </button>
            </form>

            <div className="mt-6 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500 text-center">
              <strong>Mode Demo:</strong> Gunakan email berikut untuk menguji role:
              <br />
              <span className="font-mono text-slate-700">admin@seed.example.test</span> • 
              <span className="font-mono text-slate-700">dosen1@seed.example.test</span> • 
              <span className="font-mono text-slate-700">mhs1@seed.example.test</span>
            </div>

          </div>
        </div>
      </div>
    </motion.div>
  );
}