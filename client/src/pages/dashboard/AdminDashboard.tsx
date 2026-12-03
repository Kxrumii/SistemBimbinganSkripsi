import { BookOpen, Clock, FileText, UserCheck, Users } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import {
  PROGRESS_STEPS,
  SUBMISSION_STATUS_LABEL,
} from '../../lib/labels';
import {
  DEMO_TITLE_SUBMISSIONS,
  DEMO_THESES,
  DEMO_USERS,
} from '../../mocks/demoData';
import type { TitleSubmissionStatus } from '../../types';

const WAITING_STATUSES: TitleSubmissionStatus[] = ['SUBMITTED', 'UNDER_REVIEW'];

const SUBMISSION_STATUSES: TitleSubmissionStatus[] = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'WITHDRAWN',
];

function stageLabel(stage: string): string {
  return PROGRESS_STEPS.find((step) => step.key === stage)?.label ?? stage;
}

interface ThesisRow {
  id: string;
  student: string;
  title: string;
  stage: string;
}

const THESIS_COLUMNS: DataTableColumn<ThesisRow>[] = [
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
    key: 'stage',
    header: 'Tahap',
    render: (row) => <StatusBadge label={row.stage} tone="info" />,
  },
];

export function AdminDashboard() {
  const pendingSubmissions = DEMO_TITLE_SUBMISSIONS.filter((submission) =>
    WAITING_STATUSES.includes(submission.status),
  );

  const activeTheses = DEMO_THESES.filter((thesis) => thesis.status === 'ACTIVE');

  const thesesWithoutSupervisor: ThesisRow[] = DEMO_THESES.filter(
    (thesis) => thesis.supervisorId === null,
  ).map((thesis) => ({
    id: thesis.id,
    student: thesis.studentName,
    title: thesis.title,
    stage: stageLabel(thesis.currentStage),
  }));

  const summaryCards = [
    { label: 'Total Pengguna', value: String(DEMO_USERS.length), hint: 'Admin, dosen, mahasiswa', icon: Users },
    {
      label: 'Pengajuan Menunggu',
      value: String(pendingSubmissions.length),
      hint: 'Perlu ditinjau',
      icon: Clock,
    },
    {
      label: 'Skripsi Aktif',
      value: String(activeTheses.length),
      hint: 'Sedang berjalan',
      icon: BookOpen,
    },
    {
      label: 'Belum Ada Pembimbing',
      value: String(thesesWithoutSupervisor.length),
      hint: 'Perlu penetapan',
      icon: UserCheck,
    },
  ];

  const submissionSummary = SUBMISSION_STATUSES.map((status) => ({
    status,
    count: DEMO_TITLE_SUBMISSIONS.filter((submission) => submission.status === status).length,
  })).filter((item) => item.count > 0);

  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Ringkasan Administrasi"
        title="Dashboard Administrator"
        description="Ringkasan pengajuan judul, tahapan skripsi, dan pengguna sistem."
      />

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label}>
              <div className="flex justify-between items-center mb-4">
                <span className="text-sm font-semibold text-slate-500">{card.label}</span>
                <Icon size={20} className="text-primary" />
              </div>
              <h2 className="text-3xl font-bold text-slate-900">{card.value}</h2>
              <p className="text-xs text-slate-500 mt-1">{card.hint}</p>
            </Card>
          );
        })}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Pengajuan Judul per Status" actions={<FileText size={18} className="text-slate-400" />}>
          <ul className="divide-y divide-slate-100">
            {submissionSummary.map((item) => (
              <li key={item.status} className="py-3 flex items-center justify-between">
                <span className="text-sm text-slate-600">{SUBMISSION_STATUS_LABEL[item.status]}</span>
                <span className="text-sm font-bold text-slate-900">{item.count} pengajuan</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card
          title="Skripsi Belum Ada Pembimbing"
          actions={
            <StatusBadge
              label={`${thesesWithoutSupervisor.length} skripsi`}
              tone={thesesWithoutSupervisor.length > 0 ? 'warning' : 'neutral'}
            />
          }
        >
          <DataTable
            columns={THESIS_COLUMNS}
            rows={thesesWithoutSupervisor}
            getRowKey={(row) => row.id}
            emptyMessage="Semua skripsi sudah memiliki pembimbing."
          />
        </Card>
      </div>
    </div>
  );
}
