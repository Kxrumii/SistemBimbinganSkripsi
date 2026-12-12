import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/useAuth';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, initialized, signedOut } = useAuth();
  const location = useLocation();

  // Sesi masih dipulihkan dari server — tampilkan pemuat, jangan loncat ke login
  if (!initialized) {
    return (
      <div className="min-h-[100dvh] w-full bg-canvas flex items-center justify-center gap-3 text-sm text-slate-500">
        <Loader2 size={20} className="animate-spin text-primary" />
        <span>Memulihkan sesi...</span>
      </div>
    );
  }

  // Simpan tujuan agar setelah masuk pengguna kembali ke halaman yang dibuka, kecuali setelah Keluar.
  if (!user) {
    return <Navigate to="/login" replace state={signedOut ? null : { from: `${location.pathname}${location.search}` }} />;
  }
  return <>{children}</>;
}
