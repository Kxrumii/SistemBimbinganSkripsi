import { useAuth } from '../../contexts/useAuth';
import { DosenJadwalView } from './DosenJadwalView';
import { MahasiswaJadwalView } from './MahasiswaJadwalView';

export function JadwalBimbinganPage() {
  const { user } = useAuth();

  if (user?.role === 'DOSEN') return <DosenJadwalView />;
  return <MahasiswaJadwalView />;
}
