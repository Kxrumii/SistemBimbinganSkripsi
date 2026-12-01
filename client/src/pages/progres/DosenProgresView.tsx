import { CheckCircle2, Clock, FileText } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { StageTimeline } from '../../components/ui/StageTimeline';
import { useAuth } from '../../contexts/useAuth';
import { formatDate } from '../../lib/format';
import { PROGRESS_STEPS } from '../../lib/labels';
import { DEMO_STAGE_HISTORY, DEMO_THESES, type DemoThesis } from '../../mocks/demoData';

function stageLabel(key: string): string {
  return PROGRESS_STEPS.find((step) => step.key === key)?.label ?? key;
}

/**
 * Riwayat tahapan untuk sebuah skripsi. Data seed hanya mencatat riwayat
 * lengkap milik Andi Pratama; tahapan lain diturunkan dari riwayat tersebut
 * dengan membatasi sampai tahap saat ini.
 */
function stageHistoryFor(thesis: DemoThesis) {
  const currentIndex = PROGRESS_STEPS.findIndex((step) => step.key === thesis.currentStage);
  return DEMO_STAGE_HISTORY.filter((entry) => {
    const entryIndex = PROGRESS_STEPS.findIndex((step) => step.key === entry.step);
    return currentIndex < 0 || entryIndex <= currentIndex;
  });
}

export function DosenProgresView() {
  const { user } = useAuth();
  const myTheses = DEMO_THESES.filter((thesis) => thesis.supervisorId === user?.id);
  const [selectedId, setSelectedId] = useState<string | null>(myTheses[0]?.id ?? null);

  const thesis = myTheses.find((item) => item.id === selectedId) ?? myTheses[0] ?? null;
  const history = thesis ? stageHistoryFor(thesis) : [];
  const canComplete = thesis?.currentStage === 'REVISION_IN_PROGRESS';

  if (!thesis) {
    return (
      <div className="flex flex-col gap-8 max-w-7xl mx-auto">
        <PageHeader
          eyebrow="Pemantauan Mahasiswa"
          title="Monitoring Progres"
          description="Pantau tahapan skripsi mahasiswa bimbingan dan tandai penyelesaian setelah seluruh revisi selesai."
        />
        <EmptyState
          title="Belum ada mahasiswa bimbingan"
          description="Tahapan skripsi akan muncul di sini setelah Anda ditetapkan sebagai pembimbing."
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Pemantauan Mahasiswa"
        title="Monitoring Progres"
        description="Pantau tahapan skripsi mahasiswa bimbingan dan tandai penyelesaian setelah seluruh revisi selesai."
        actions={
          myTheses.length > 1 ? (
            <select
              value={thesis.id}
              onChange={(event) => setSelectedId(event.target.value)}
              className="appearance-none bg-white text-slate-700 text-sm px-4 py-2 pr-10 rounded-full border border-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium"
            >
              {myTheses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.studentName}
                </option>
              ))}
            </select>
          ) : (
            <StatusBadge label={thesis.studentName} tone="info" />
          )
        }
      />

      <Card
        title="Lini Masa Tahapan Skripsi"
        description={`Tahapan skripsi ${thesis.studentName}. Timeline berasal dari riwayat tahapan skripsi.`}
        actions={<StatusBadge label={`Tahap saat ini: ${stageLabel(thesis.currentStage)}`} tone="info" />}
      >
        <StageTimeline currentStage={thesis.currentStage} history={history} />
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card title="Riwayat Tahapan" className="lg:col-span-2">
          {history.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {history.map((entry) => (
                <li key={entry.step} className="py-3 flex items-center justify-between gap-4">
                  <span className="text-sm font-semibold text-slate-800">{stageLabel(entry.step)}</span>
                  <span className="text-xs text-slate-500 flex items-center gap-1.5">
                    <Clock size={12} /> {formatDate(entry.at)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Belum ada riwayat tahapan"
              description="Riwayat tahapan akan tercatat otomatis mengikuti aktivitas mahasiswa."
            />
          )}
        </Card>

        <Card title="Aksi Dosen">
          <div className="flex flex-col gap-4 h-full">
            <div className="flex items-start gap-3 text-sm text-slate-600">
              <FileText size={18} className="text-primary shrink-0 mt-0.5" />
              <p>
                Skripsi {thesis.studentName} berada pada tahap{' '}
                <strong className="text-slate-800">{stageLabel(thesis.currentStage)}</strong>. Tombol selesai hanya
                tersedia pada tahap <strong className="text-slate-800">Revisi Berjalan</strong>.
              </p>
            </div>

            {canComplete ? (
              <Button className="mt-auto w-full">
                <CheckCircle2 size={16} /> Tandai Skripsi Selesai
              </Button>
            ) : (
              <p className="mt-auto text-xs text-slate-400">Tombol penyelesaian belum tersedia pada tahap ini.</p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
