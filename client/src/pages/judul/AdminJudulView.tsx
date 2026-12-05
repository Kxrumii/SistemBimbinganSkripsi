import { CheckCircle2, Search, XCircle } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge, type StatusTone } from '../../components/ui/StatusBadge';
import { formatDate } from '../../lib/format';
import { SUBMISSION_STATUS_LABEL } from '../../lib/labels';
import { DEMO_TITLE_SUBMISSIONS } from '../../mocks/demoData';
import type { TitleSubmissionStatus } from '../../types';

interface SubmissionRow {
  id: string;
  student: string;
  title: string;
  submittedAt: string;
  status: TitleSubmissionStatus;
}

const STATUS_TONE: Record<TitleSubmissionStatus, StatusTone> = {
  DRAFT: 'neutral',
  SUBMITTED: 'info',
  UNDER_REVIEW: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  WITHDRAWN: 'neutral',
};

const COLUMNS: DataTableColumn<SubmissionRow>[] = [
  {
    key: 'student',
    header: 'Mahasiswa',
    render: (row) => (
      <>
        <p className="text-sm font-semibold text-slate-900">{row.student}</p>
        <p className="text-xs text-slate-400 font-mono">{row.id}</p>
      </>
    ),
  },
  {
    key: 'title',
    header: 'Judul',
    className: 'max-w-md',
  },
  {
    key: 'submittedAt',
    header: 'Diajukan',
    className: 'whitespace-nowrap text-slate-500',
  },
  {
    key: 'status',
    header: 'Status',
    render: (row) => <StatusBadge label={SUBMISSION_STATUS_LABEL[row.status]} tone={STATUS_TONE[row.status]} />,
  },
  {
    key: 'actions',
    header: 'Aksi',
    render: (row) =>
      row.status === 'UNDER_REVIEW' || row.status === 'SUBMITTED' ? (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="primary" className="gap-1.5">
            <CheckCircle2 size={14} /> Setujui
          </Button>
          <Button size="sm" variant="danger" className="gap-1.5">
            <XCircle size={14} /> Tolak
          </Button>
        </div>
      ) : (
        <div className="flex justify-end">
          <Button size="sm" variant="outline">
            Lihat Detail
          </Button>
        </div>
      ),
  },
];

export function AdminJudulView() {
  // Terbaru di atas; draf yang belum pernah diajukan (tanpa submittedAt) di bawah.
  const rows: SubmissionRow[] = [...DEMO_TITLE_SUBMISSIONS]
    .sort((a, b) => {
      const aTime = a.submittedAt ? new Date(a.submittedAt).getTime() : 0;
      const bTime = b.submittedAt ? new Date(b.submittedAt).getTime() : 0;
      return bTime - aTime;
    })
    .map((submission) => ({
      id: submission.id,
      student: submission.studentName,
      title: submission.title,
      submittedAt: submission.submittedAt ? formatDate(submission.submittedAt) : '—',
      status: submission.status,
    }));

  const countByStatus = (status: TitleSubmissionStatus) =>
    DEMO_TITLE_SUBMISSIONS.filter((submission) => submission.status === status).length;

  const summaryCards = [
    {
      label: 'Menunggu Tinjauan',
      value: countByStatus('SUBMITTED') + countByStatus('UNDER_REVIEW'),
      className: 'text-amber-600',
    },
    { label: 'Disetujui', value: countByStatus('APPROVED'), className: 'text-emerald-600' },
    { label: 'Ditolak', value: countByStatus('REJECTED'), className: 'text-rose-600' },
  ];

  const statusOptions = Object.values(SUBMISSION_STATUS_LABEL);

  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Manajemen Judul"
        title="Pengajuan Judul Skripsi"
        description="Tinjau pengajuan judul mahasiswa dan catat keputusan beserta alasannya."
        actions={
          <>
            <div className="relative w-full md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input
                type="text"
                placeholder="Cari nama atau judul..."
                className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
              />
            </div>
            <select className="appearance-none bg-white text-slate-700 text-sm px-4 py-2 pr-8 rounded-full border border-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20">
              <option>Semua Status</option>
              {statusOptions.map((label) => (
                <option key={label}>{label}</option>
              ))}
            </select>
          </>
        }
      />

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        {summaryCards.map((card) => (
          <Card key={card.label}>
            <p className="text-sm font-semibold text-slate-500">{card.label}</p>
            <h2 className={`text-3xl font-bold mt-2 ${card.className}`}>{card.value}</h2>
          </Card>
        ))}
      </section>

      <Card title="Daftar Pengajuan" className="overflow-hidden">
        <DataTable
          columns={COLUMNS}
          rows={rows}
          getRowKey={(row) => row.id}
          emptyMessage="Belum ada pengajuan judul."
        />
      </Card>
    </div>
  );
}
