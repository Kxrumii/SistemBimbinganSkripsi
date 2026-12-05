import { useAuth } from '../../contexts/useAuth';
import { AdminDashboard } from './AdminDashboard';
import { DosenDashboard } from './DosenDashboard';
import { MahasiswaDashboard } from './MahasiswaDashboard';

export function DashboardPage() {
  const { user } = useAuth();

  if (user?.role === 'ADMIN') return <AdminDashboard />;
  if (user?.role === 'DOSEN') return <DosenDashboard />;
  return <MahasiswaDashboard />;
}
