import { useState, useEffect, type FormEvent } from 'react';
import { History, UserCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { ErrorState } from '../../components/ui/ErrorState';
import { FilterSelect, type FilterOption } from '../../components/ui/FilterSelect';
import { Select, Textarea } from '../../components/ui/FormField';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { SearchInput } from '../../components/ui/SearchInput';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useFetched } from '../../hooks/useFetched';
import {
  assignSupervisor,
  errorMessage,
  fetchAssignments,
  fetchTheses,
  fetchUsers,
  fieldErrors,
  formatWhen,
  stageLabel,
  thesisStatusLabel,
  type SupervisorAssignment,
  type ThesisRow,
} from '../../lib/userManagementApi';

const STATUS_FILTER: FilterOption[] = [
  { value: 'all', label: 'Semua status' },
  { value: 'ACTIVE', label: 'Aktif' },
  { value: 'COMPLETED', label: 'Selesai' },
  { value: 'CANCELLED', label: 'Dihentikan' },
];

// ---------------------------------------------------------------------------
// Dialog tetapkan atau ganti pembimbing (UC-04)
// ---------------------------------------------------------------------------

function AssignDialog({
  thesis,
  onClose,
  onDone,
}: {
  thesis: ThesisRow;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const lecturers = useFetched(
    (signal) => fetchUsers({ role: 'DOSEN', status: 'ACTIVE', pageSize: 100 }, signal),
    'dosen-aktif',
  );
  const [supervisorId, setSupervisorId] = useState('');
  const [endReason, setEndReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});

  const replacing = thesis.supervisor !== null;
  const options = (lecturers.data?.items ?? []).filter((item) => item.id !== thesis.supervisor?.id);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setFields({});

    if (!supervisorId) {
      setFields({ supervisorId: 'Pilih dosen pembimbing.' });
      return;
    }
    const reason = endReason.trim();
    if (replacing && reason.length < 3) {
      setFields({ endReason: 'Alasan penggantian wajib diisi (minimal 3 karakter).' });
      return;
    }

    setSaving(true);
    try {
      await assignSupervisor(thesis.id, { supervisorId, ...(replacing ? { endReason: reason } : {}) });
      onDone(replacing ? 'Pembimbing berhasil diganti.' : 'Pembimbing berhasil ditetapkan.');
    } catch (err) {
      setError(errorMessage(err, 'Gagal menetapkan pembimbing.'));
      setFields(fieldErrors(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      title={replacing ? 'Ganti Pembimbing' : 'Tetapkan Pembimbing'}
      description={`${thesis.student.name}: ${thesis.title}`}
      busy={saving}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}
        {lecturers.error && <p className="text-sm text-rose-600">{lecturers.error}</p>}
        {replacing && (
          <p className="text-sm text-slate-600">
            Pembimbing saat ini: <strong>{thesis.supervisor?.name}</strong>. Penugasan lama akan ditutup dan tetap
            tersimpan sebagai riwayat, dan akses dosen lama langsung dicabut.
          </p>
        )}
        <Select
          label="Dosen pembimbing"
          required
          disabled={lecturers.loading}
          value={supervisorId}
          error={fields['supervisorId']}
          onChange={(event) => setSupervisorId(event.target.value)}
        >
          <option value="">{lecturers.loading ? 'Memuat dosen...' : 'Pilih dosen'}</option>
          {options.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </Select>
        {replacing && (
          <Textarea
            label="Alasan penggantian"
            required
            maxLength={500}
            value={endReason}
            error={fields['endReason']}
            onChange={(event) => setEndReason(event.target.value)}
          />
        )}
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" disabled={saving || lecturers.loading}>
            {saving ? 'Menyimpan...' : replacing ? 'Ganti Pembimbing' : 'Tetapkan'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Dialog riwayat pembimbing (ADMIN melihat seluruh riwayat)
// ---------------------------------------------------------------------------

function HistoryDialog({ thesis, onClose }: { thesis: ThesisRow; onClose: () => void }) {
  const history = useFetched((signal) => fetchAssignments(thesis.id, signal), `riwayat|${thesis.id}`);

  const columns: DataTableColumn<SupervisorAssignment>[] = [
    {
      key: 'supervisor',
      header: 'Dosen',
      render: (row) => <span className="font-semibold text-slate-900">{row.supervisor.name}</span>,
    },
    { key: 'assignedAt', header: 'Ditetapkan', className: 'whitespace-nowrap', render: (row) => formatWhen(row.assignedAt) },
    {
      key: 'endedAt',
      header: 'Berakhir',
      className: 'whitespace-nowrap',
      render: (row) => (row.endedAt ? formatWhen(row.endedAt) : <StatusBadge label="Aktif" tone="success" />),
    },
    { key: 'endReason', header: 'Alasan', className: 'wrap-anywhere', render: (row) => row.endReason ?? '-' },
    { key: 'assignedBy', header: 'Oleh', render: (row) => row.assignedBy?.name ?? '-' },
  ];

  return (
    <Dialog title="Riwayat Pembimbing" description={`${thesis.student.name}: ${thesis.title}`} wide onClose={onClose}>
      {history.error ? (
        <ErrorState message={history.error} onRetry={history.reload} />
      ) : history.loading ? (
        <LoadingState label="Memuat riwayat..." />
      ) : (
        <DataTable
          columns={columns}
          rows={history.data ?? []}
          getRowKey={(row) => row.id}
          emptyMessage="Belum ada pembimbing yang pernah ditetapkan."
        />
      )}
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Halaman
// ---------------------------------------------------------------------------

export function SkripsiPembimbingPage() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('');
  const [assigning, setAssigning] = useState<ThesisRow | null>(null);
  const [historyOf, setHistoryOf] = useState<ThesisRow | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const list = useFetched(
    (signal) => fetchTheses({ q: query, status: status === 'all' ? undefined : status, page }, signal),
    `${query}|${status}|${page}`,
  );

  const columns: DataTableColumn<ThesisRow>[] = [
    {
      key: 'student',
      header: 'Mahasiswa',
      render: (row) => (
        <>
          <p className="text-sm font-semibold text-slate-900 wrap-anywhere">{row.student.name}</p>
          {row.student.email && <p className="text-xs text-slate-400 wrap-anywhere">{row.student.email}</p>}
        </>
      ),
    },
    { key: 'title', header: 'Judul', className: 'max-w-md wrap-anywhere' },
    {
      key: 'stage',
      header: 'Tahap',
      render: (row) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge label={stageLabel(row.currentStage)} tone="info" />
          {row.status !== 'ACTIVE' && (
            <StatusBadge label={thesisStatusLabel(row.status)} tone={row.status === 'CANCELLED' ? 'danger' : 'neutral'} />
          )}
        </div>
      ),
    },
    {
      key: 'supervisor',
      header: 'Pembimbing aktif',
      render: (row) =>
        row.supervisor ? (
          <span className="font-semibold text-slate-900">{row.supervisor.name}</span>
        ) : (
          <span className="text-slate-400">Belum ditetapkan</span>
        ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (row) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            size="sm"
            variant="primary"
            disabled={row.status !== 'ACTIVE'}
            title={row.status !== 'ACTIVE' ? 'Skripsi sudah selesai atau dihentikan (baca-saja)' : undefined}
            onClick={() => setAssigning(row)}
          >
            <UserCheck size={14} />
            {row.supervisor ? 'Ganti' : 'Tetapkan'}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setHistoryOf(row)}>
            <History size={14} />
            Riwayat
          </Button>
        </div>
      ),
    },
  ];

  const meta = list.data?.meta;

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Administrasi"
        title="Skripsi & Pembimbing"
        description="Tetapkan atau ganti satu dosen pembimbing utama per skripsi. Riwayat penugasan selalu tersimpan."
        actions={
          <>
            <SearchInput value={search} onChange={setSearch} placeholder="Cari judul atau nama mahasiswa..." />
            <FilterSelect
              value={status}
              onChange={(value) => {
                setStatus(value);
                setPage(1);
              }}
              options={STATUS_FILTER}
              className="shrink-0"
            />
          </>
        }
      />

      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </div>
      )}

      {list.error ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : (
        <Card title="Daftar Skripsi" className="overflow-hidden">
          {list.loading && !list.data ? (
            <LoadingState label="Memuat daftar skripsi..." />
          ) : (
            <DataTable
              columns={columns}
              rows={list.data?.items ?? []}
              getRowKey={(row) => row.id}
              emptyMessage="Belum ada skripsi. Skripsi dibuat saat pengajuan judul disetujui."
            />
          )}
        </Card>
      )}

      <Pagination page={page} totalPages={meta?.totalPages ?? 1} totalItems={meta?.totalItems ?? 0} onChange={setPage} />

      {assigning && (
        <AssignDialog
          thesis={assigning}
          onClose={() => setAssigning(null)}
          onDone={(message) => {
            setNotice(message);
            setAssigning(null);
            list.reload();
          }}
        />
      )}
      {historyOf && <HistoryDialog thesis={historyOf} onClose={() => setHistoryOf(null)} />}
    </div>
  );
}

export default SkripsiPembimbingPage;