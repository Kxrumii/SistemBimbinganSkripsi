import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui/EmptyState';
import { PageContainer } from '../components/ui/PageContainer';
import { buttonClassName } from '../lib/buttonStyles';

/** Alamat yang tidak dikenal untuk pengguna yang sudah login. Tanpa login, RequireAuth mengarahkan ke /login. */
export function NotFoundPage() {
  return (
    <PageContainer>
      <EmptyState
        icon={Compass}
        className="mt-6 py-16"
        title="Halaman tidak ditemukan"
        description="Alamat yang Anda buka tidak tersedia atau sudah dipindahkan. Gunakan menu navigasi, atau kembali ke dashboard."
        action={
          <Link to="/app/dashboard" className={buttonClassName('primary', 'md')}>
            Kembali ke Dashboard
          </Link>
        }
      />
    </PageContainer>
  );
}
