import { useAuth } from '../../contexts/useAuth';
import { AdminJudulView } from './AdminJudulView';
import { MahasiswaJudulView } from './MahasiswaJudulView';

export function PengajuanJudulPage() {
  const { user } = useAuth();

  if (user?.role === 'ADMIN') return <AdminJudulView />;
  return <MahasiswaJudulView />;
}
