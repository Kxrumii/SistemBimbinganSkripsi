import { useState, type FormEvent } from 'react';
import { UserCheck } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Select, Textarea } from '../../components/ui/FormField';
import { Sheet } from '../../components/ui/Sheet';
import { useApiData } from '../../hooks/useApiData';
import { useRetained } from '../../hooks/useRetained';
import type { ThesisView } from '../../lib/monitoringApi';
import { assignSupervisor, errorMessage, fetchUsers, fieldErrors } from '../../lib/userManagementApi';

const REASON_MIN = 3;
const REASON_MAX = 500;

export interface AssignSupervisorSheetProps {
  thesis: ThesisView | null;
  onClose: () => void;
  onDone: (result: { replacing: boolean; supervisorName: string; thesis: ThesisView }) => void;
}

/** Tetapkan atau ganti pembimbing utama (UC-04). */
export function AssignSupervisorSheet({ thesis, onClose, onDone }: AssignSupervisorSheetProps) {
  const shown = useRetained(thesis);
  const open = thesis !== null;
  const lecturers = useApiData(
    () => (open ? fetchUsers({ role: 'DOSEN', status: 'ACTIVE', pageSize: 100 }) : Promise.resolve(null)),
    [open],
  );
  const [supervisorId, setSupervisorId] = useState('');
  const [endReason, setEndReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [lastThesis, setLastThesis] = useState<ThesisView | null>(null);
  if (thesis !== lastThesis) {
    setLastThesis(thesis);
    if (thesis) {
      setSupervisorId('');
      setEndReason('');
      setError('');
      setErrors({});
    }
  }

  const replacing = Boolean(shown?.supervisorId);
  const options = (lecturers.data?.items ?? []).filter((item) => item.id !== shown?.supervisorId);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!thesis) return;
    const local: Record<string, string> = {};
    if (!supervisorId) local.supervisorId = 'Pilih dosen pembimbing.';
    const reason = endReason.trim();
    if (replacing && reason.length < REASON_MIN) local.endReason = `Alasan penggantian minimal ${REASON_MIN} karakter.`;
    if (Object.keys(local).length > 0) {
      setErrors(local);
      return;
    }
    setBusy(true);
    setError('');
    setErrors({});
    try {
      await assignSupervisor(thesis.id, { supervisorId, ...(replacing ? { endReason: reason } : {}) });
      const supervisorName = options.find((item) => item.id === supervisorId)?.name ?? 'Dosen';
      onDone({ replacing, supervisorName, thesis });
    } catch (err) {
      setError(errorMessage(err, 'Gagal menetapkan pembimbing.'));
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={replacing ? 'Ganti Pembimbing' : 'Tetapkan Pembimbing'}
      description={shown ? `${shown.studentName} · ${shown.title}` : undefined}
      busy={busy}
      dirty={Boolean(supervisorId || endReason.trim())}
      onSubmit={submit}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy} className="mr-auto">
            Batal
          </Button>
          <Button type="submit" loading={busy} disabled={lecturers.loading}>
            {!busy && <UserCheck size={16} aria-hidden="true" />} {replacing ? 'Ganti Pembimbing' : 'Tetapkan'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {error && <Alert tone="danger">{error}</Alert>}
        {lecturers.error && <Alert tone="danger">{lecturers.error}</Alert>}
        {replacing && shown && (
          <Alert tone="warning" title={`Pembimbing saat ini: ${shown.supervisorName}`}>
            Penugasan lama ditutup dan tetap tersimpan sebagai riwayat. Akses dosen lama langsung dicabut.
          </Alert>
        )}
        <Select
          label="Dosen pembimbing"
          required
          disabled={lecturers.loading}
          value={supervisorId}
          error={errors.supervisorId}
          onChange={(event) => setSupervisorId(event.target.value)}
          data-autofocus
        >
          <option value="">{lecturers.loading ? 'Memuat dosen...' : 'Pilih dosen'}</option>
          {options.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
              {item.identityNumber ? ` (NIP ${item.identityNumber})` : ''}
            </option>
          ))}
        </Select>
        {replacing && (
          <Textarea
            label="Alasan penggantian"
            required
            rows={3}
            maxLength={REASON_MAX}
            placeholder="Contoh: pembimbing sebelumnya cuti studi."
            value={endReason}
            error={errors.endReason}
            onChange={(event) => setEndReason(event.target.value)}
          />
        )}
        {!replacing && (
          <p className="text-sm text-slate-600">
            Setelah ditetapkan, mahasiswa dapat mengajukan jadwal bimbingan dan mengunggah revisi.
          </p>
        )}
      </div>
    </Sheet>
  );
}
