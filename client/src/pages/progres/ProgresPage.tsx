import { useAuth } from '../../contexts/useAuth';
import { AdminProgresView } from './AdminProgresView';
import { DosenProgresView } from './DosenProgresView';
import { MahasiswaProgresView } from './MahasiswaProgresView';

export function ProgresPage() {
  const { user } = useAuth();

  if (user?.role === 'ADMIN') return <AdminProgresView />;
  if (user?.role === 'DOSEN') return <DosenProgresView />;
  return <MahasiswaProgresView />;
}
