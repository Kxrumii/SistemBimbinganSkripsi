import { useAuth } from '../../contexts/useAuth';
import { DosenRevisiView } from './DosenRevisiView';
import { MahasiswaRevisiView } from './MahasiswaRevisiView';

export function BerkasRevisiPage() {
  const { user } = useAuth();

  if (user?.role === 'DOSEN') return <DosenRevisiView />;
  return <MahasiswaRevisiView />;
}
