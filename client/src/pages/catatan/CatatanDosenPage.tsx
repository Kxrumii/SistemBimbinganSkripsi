import { useAuth } from '../../contexts/useAuth';
import { DosenCatatanView } from './DosenCatatanView';
import { MahasiswaCatatanView } from './MahasiswaCatatanView';

export function CatatanDosenPage() {
  const { user } = useAuth();

  if (user?.role === 'DOSEN') return <DosenCatatanView />;
  return <MahasiswaCatatanView />;
}
