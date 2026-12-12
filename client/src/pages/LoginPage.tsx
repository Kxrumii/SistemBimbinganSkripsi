import { useEffect, useId, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, BookOpen, Eye, EyeOff, GraduationCap, Lock, Mail } from 'lucide-react';
import { useAuth } from '../contexts/useAuth';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { errorMessage } from '../lib/errors';
import { EASE_EMPHASIZED } from '../lib/motion';
import { cn } from '../lib/utils';

/** Akun persona anggota kelompok untuk demo (CLR-016). Data lain di seed tetap sintetis. */
const DEMO_ACCOUNTS: { role: string; accounts: { name: string; email: string }[] }[] = [
  { role: 'Admin', accounts: [{ name: 'Admin Prodi', email: 'admin@seed.example.test' }] },
  {
    role: 'Dosen',
    accounts: [
      { name: 'Fahri', email: 'fahri@seed.example.test' },
      { name: 'Alden', email: 'alden@seed.example.test' },
      { name: 'Aldi', email: 'aldi@seed.example.test' },
    ],
  },
  {
    role: 'Mahasiswa',
    accounts: [
      { name: 'Azkiya', email: 'azkiya@seed.example.test' },
      { name: 'Azmi', email: 'azmi@seed.example.test' },
      { name: 'Aulia', email: 'aulia@seed.example.test' },
    ],
  },
];

/** Daftar akun demo tampil kecuali `VITE_SHOW_DEMO_ACCOUNTS=false` saat build. */
const SHOW_DEMO_ACCOUNTS = import.meta.env.VITE_SHOW_DEMO_ACCOUNTS !== 'false';

const inputClass =
  'h-12 w-full rounded-xl border border-border-subtle bg-surface-muted pl-11 text-sm text-ink placeholder:text-slate-400 transition-[border-color,box-shadow,background-color] duration-150 focus:border-primary focus:bg-white focus:outline-none focus:ring-4 focus:ring-primary/15';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, user, sessionExpired } = useAuth();
  const emailId = useId();
  const passwordId = useId();
  const errorId = useId();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const from = (location.state as { from?: string } | null)?.from;

  useEffect(() => {
    if (user) navigate(from && from.startsWith('/app') ? from : '/app/dashboard', { replace: true });
  }, [user, navigate, from]);

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(errorMessage(err, 'Tidak dapat terhubung ke server. Coba lagi.'));
      setIsLoading(false);
    }
  };

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="flex min-h-dvh w-full items-center justify-center bg-canvas p-0 sm:p-8 lg:p-12"
    >
      <div className="relative flex w-full max-w-[1050px] flex-col overflow-hidden bg-surface sm:rounded-[2.5rem] sm:border sm:border-border-subtle sm:shadow-[0_25px_60px_-15px_rgba(20,69,54,0.15)] lg:h-[680px] lg:flex-row">
        {/* Blok hijau: berubah menjadi sidebar setelah masuk (layoutId sama). */}
        <motion.div
          layoutId="green-sidebar"
          transition={{ type: 'tween', duration: 0.5, ease: EASE_EMPHASIZED }}
          className="relative z-20 flex h-[220px] w-full flex-col items-center justify-center rounded-b-[2.5rem] bg-gradient-to-br from-primary via-primary-hover to-tertiary p-6 text-white lg:h-full lg:w-1/2 lg:rounded-b-none lg:rounded-r-[4rem] lg:p-12"
        >
          <div className="pointer-events-none absolute left-6 top-6 opacity-10 lg:left-10 lg:top-10" aria-hidden="true">
            <GraduationCap size={100} className="lg:h-[160px] lg:w-[160px]" />
          </div>
          <div className="relative z-20 max-w-sm space-y-3 text-center lg:space-y-6">
            <div className="mb-1 flex items-center justify-center gap-2 lg:mb-4">
              <BookOpen size={28} className="lg:h-9 lg:w-9" aria-hidden="true" />
              <span className="font-heading text-xl font-bold text-white lg:text-3xl">SBS A4</span>
            </div>
            <p className="font-heading text-2xl font-bold tracking-tight text-white lg:text-4xl">Selamat Datang</p>
            <p className="text-sm font-medium text-white/85 lg:text-base">
              Sistem Bimbingan Skripsi. Masuk untuk mengelola pengajuan judul, jadwal, revisi, dan catatan bimbingan.
            </p>
          </div>
        </motion.div>

        {/* Form masuk */}
        <div className="flex w-full flex-col justify-center px-5 py-8 sm:p-10 lg:w-1/2 lg:p-16">
          <div className="mx-auto w-full max-w-sm space-y-6">
            <div className="space-y-2 text-center lg:text-left">
              <h1 className="font-heading text-2xl font-bold text-ink lg:text-3xl">Masuk ke Akun</h1>
              <p className="text-sm text-slate-muted">Masukkan email kampus dan kata sandi Anda.</p>
            </div>

            {sessionExpired && !error && (
              <Alert tone="warning" title="Sesi Anda telah berakhir">
                Silakan masuk lagi untuk melanjutkan.
              </Alert>
            )}
            {error && (
              <Alert tone="danger" role="alert">
                <span id={errorId}>{error}</span>
              </Alert>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor={emailId} className="text-sm font-semibold text-ink">
                  Email
                </label>
                <div className="relative">
                  <Mail size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-muted" aria-hidden="true" />
                  <input
                    id={emailId}
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="email@kampus.ac.id"
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? errorId : undefined}
                    className={`${inputClass} pr-4`}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor={passwordId} className="text-sm font-semibold text-ink">
                  Kata Sandi
                </label>
                <div className="relative">
                  <Lock size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-muted" aria-hidden="true" />
                  <input
                    id={passwordId}
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Kata sandi"
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? errorId : undefined}
                    className={`${inputClass} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    aria-pressed={showPassword}
                    className="absolute right-1 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-muted transition-colors hover:text-ink"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <Button type="submit" size="lg" loading={isLoading} className="group mt-2 w-full">
                {isLoading ? 'Memeriksa...' : 'Masuk'}
                {!isLoading && (
                  <ArrowRight size={18} className="transition-transform duration-150 group-hover:translate-x-1" aria-hidden="true" />
                )}
              </Button>
            </form>

            {/* CLR-011: tidak ada reset password mandiri; akun dikelola admin program studi. */}
            <p className="-mt-2 text-center text-xs text-slate-500">Lupa password? Hubungi admin program studi.</p>

            {SHOW_DEMO_ACCOUNTS && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold text-slate-600">Akun demo</p>
                <p className="mt-0.5 text-xs text-slate-500">Pilih akun untuk mengisi email, lalu masukkan kata sandi demo.</p>
                <dl className="mt-3 space-y-2.5">
                  {DEMO_ACCOUNTS.map((group) => (
                    <div key={group.role} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <dt className="w-20 shrink-0 text-xs font-medium text-slate-500">{group.role}</dt>
                      <dd className="flex flex-1 flex-wrap gap-1.5">
                        {group.accounts.map((account) => (
                          <button
                            key={account.email}
                            type="button"
                            title={account.email}
                            aria-label={`Gunakan akun demo ${account.name} (${group.role})`}
                            onClick={() => {
                              setEmail(account.email);
                              document.getElementById(passwordId)?.focus();
                            }}
                            className={cn(
                              'min-h-9 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                              email === account.email
                                ? 'border-primary bg-primary/10 text-primary'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-primary/40 hover:text-primary',
                            )}
                          >
                            {account.name}
                          </button>
                        ))}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.main>
  );
}
