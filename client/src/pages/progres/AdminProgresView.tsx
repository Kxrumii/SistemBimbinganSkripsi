import { Search } from 'lucide-react';
import { useState } from 'react';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge, type StatusTone } from '../../components/ui/StatusBadge';
import { PROGRESS_STEPS } from '../../lib/labels';
import { DEMO_THESES, type DemoThesis } from '../../mocks/demoData';
import type { ProgressStep } from '../../types';

function stageLabel(stage: ProgressStep): string {
  return PROGRESS_STEPS.find((step) => step.key === stage)?.label ?? stage;
}

function stageTone(stage: ProgressStep): StatusTone {
  if (stage === 'COMPLETED') return 'success';
  if (stage === 'TITLE_APPROVED') return 'warning';
  return 'info';
}

const COLUMNS: DataTableColumn<DemoThesis>[] = [
  {
    key: 'studentName',
    header: 'Mahasiswa',
    render: (row) => (
      <>
        <p className="text-sm font-semibold text-slate-900">{row.studentName}</p>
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
    key: 'currentStage',
    header: 'Tahap',
    render: (row) => <StatusBadge label={stageLabel(row.currentStage)} tone={stageTone(row.currentStage)} />,
  },
  {
    key: 'supervisorName',
    header: 'Pembimbing',
    render: (row) =>
      row.supervisorName ? (
        <span className="text-sm text-slate-600">{row.supervisorName}</span>
      ) : (
        <span className="text-sm text-slate-400">Belum ditetapkan</span>
      ),
  },
];

export function AdminProgresView() {
  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | ProgressStep>('all');

  const total = DEMO_THESES.length;
  const inProgress = DEMO_THESES.filter((thesis) => thesis.status === 'ACTIVE').length;
  const completed = DEMO_THESES.filter((thesis) => thesis.status === 'COMPLETED').length;

  const keyword = query.trim().toLowerCase();
  const rows = DEMO_THESES.filter((thesis) => {
    if (stageFilter !== 'all' && thesis.currentStage !== stageFilter) return false;
    if (!keyword) return true;
    return (
      thesis.studentName.toLowerCase().includes(keyword) || thesis.title.toLowerCase().includes(keyword)
    );
  });

  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Pemantauan Seluruh Skripsi"
        title="Monitoring Progres"
        description="Daftar seluruh skripsi beserta tahapan terakhir dan pembimbing aktif."
        actions={
          <>
            <div className="relative w-full md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari nama atau judul..."
                className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
              />
            </div>
            <select
              value={stageFilter}
              onChange={(event) => setStageFilter(event.target.value as 'all' | ProgressStep)}
              className="appearance-none bg-white text-slate-700 text-sm px-4 py-2 pr-8 rounded-full border border-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="all">Semua Tahap</option>
              {PROGRESS_STEPS.map((step) => (
                <option key={step.key} value={step.key}>
                  {step.label}
                </option>
              ))}
            </select>
          </>
        }
      />

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <Card>
          <p className="text-sm font-semibold text-slate-500">Total Skripsi</p>
          <h2 className="text-3xl font-bold text-slate-900 mt-2">{total}</h2>
        </Card>
        <Card>
          <p className="text-sm font-semibold text-slate-500">Sedang Berjalan</p>
          <h2 className="text-3xl font-bold text-primary mt-2">{inProgress}</h2>
        </Card>
        <Card>
          <p className="text-sm font-semibold text-slate-500">Selesai</p>
          <h2 className="text-3xl font-bold text-emerald-600 mt-2">{completed}</h2>
        </Card>
      </section>

      <Card title="Daftar Skripsi" className="overflow-hidden">
        <DataTable
          columns={COLUMNS}
          rows={rows}
          getRowKey={(row) => row.id}
          emptyMessage="Tidak ada skripsi yang cocok dengan filter."
        />
      </Card>
    </div>
  );
}
