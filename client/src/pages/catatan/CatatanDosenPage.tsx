import { useAuth } from '../../contexts/useAuth';
import { AdminCatatanView } from './AdminCatatanView';
import { DosenCatatanView } from './DosenCatatanView';
import { MahasiswaCatatanView } from './MahasiswaCatatanView';

export function CatatanDosenPage() {
  const { user } = useAuth();

  if (user?.role === 'DOSEN') return <DosenCatatanView />;
  if (user?.role === 'ADMIN') return <AdminCatatanView />;
  return <MahasiswaCatatanView />;
}
