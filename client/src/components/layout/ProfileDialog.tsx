import { LogOut } from 'lucide-react';
import { useAuth } from '../../contexts/useAuth';
import { useApiData } from '../../hooks/useApiData';
import { identityLabel } from '../../lib/identityNumber';
import { ROLE_LABEL } from '../../lib/labels';
import { fetchDashboardSummary } from '../../lib/monitoringApi';
import { ActiveSupervisor } from '../ui/ActiveSupervisor';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { LoadingState } from '../ui/LoadingState';

export interface ProfileDialogProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Profil akun yang sedang login, hanya baca. Data akun dikelola admin program studi
 * (UC-02, CLR-011), jadi tidak ada form ubah profil atau ganti password di sini.
 */
export function ProfileDialog({ open, onClose }: ProfileDialogProps) {
  const { user, logout } = useAuth();
  if (!user) return null;
  const label = identityLabel(user.role);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Profil Saya"
      description="Data akun dikelola oleh admin program studi."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Tutup
          </Button>
          <Button
            variant="outline"
            className="text-rose-700"
            onClick={() => {
              onClose();
              void logout();
            }}
          >
            <LogOut size={16} aria-hidden="true" /> Keluar
          </Button>
        </>
      }
    >
      <div className="flex items-center gap-4">
        <Avatar name={user.name} size="lg" />
        <div className="min-w-0">
          <p className="font-semibold leading-snug text-slate-900 wrap-anywhere">{user.name}</p>
          <p className="text-sm text-slate-500">{ROLE_LABEL[user.role]}</p>
        </div>
      </div>
      <dl className="mt-5 divide-y divide-slate-100 rounded-2xl border border-slate-200 text-sm">
        <ProfileRow label="Email" value={user.email} />
        {label && <ProfileRow label={label} value={user.identityNumber ?? '—'} mono />}
        {user.role === 'MAHASISWA' && open && (
          <div className="px-4 py-3">
            <dt className="text-xs font-medium text-slate-500">Dosen pembimbing</dt>
            <dd className="mt-1">
              <StudentSupervisor />
            </dd>
          </div>
        )}
      </dl>
    </Dialog>
  );
}

function ProfileRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="px-4 py-3">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className={mono ? 'mt-0.5 font-mono text-slate-900 tabular-nums wrap-anywhere' : 'mt-0.5 text-slate-900 wrap-anywhere'}>
        {value}
      </dd>
    </div>
  );
}

/** Pembimbing aktif skripsi mahasiswa; skripsi yang dihentikan tidak lagi punya pembimbing yang berjalan. */
function StudentSupervisor() {
  const summary = useApiData(() => fetchDashboardSummary(), []);
  if (summary.loading) return <LoadingState label="Memuat pembimbing..." className="justify-start py-1" />;
  if (summary.error) return <p className="text-sm text-rose-600">{summary.error}</p>;
  const thesis = summary.data?.role === 'MAHASISWA' ? summary.data.thesis : null;
  if (thesis?.status === 'CANCELLED') {
    return <p className="text-sm text-slate-500">Skripsi sebelumnya dihentikan; pembimbing ditetapkan setelah judul baru disetujui.</p>;
  }
  return <ActiveSupervisor thesisId={thesis?.id} />;
}
