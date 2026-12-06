import { MessageSquare } from 'lucide-react';
import { DemoDataNotice } from '../../components/ui/DemoDataNotice';
import { PageHeader } from '../../components/ui/PageHeader';
import { DEMO_NOTES, DEMO_REVISIONS, DEMO_THESIS } from '../../mocks/demoData';
import { CatatanTimeline } from './CatatanTimeline';

const VERSION_OPTIONS = [...DEMO_REVISIONS].sort(
  (a, b) => b.versionNumber - a.versionNumber,
);

export function MahasiswaCatatanView() {
  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-5xl mx-auto">
      <PageHeader
        eyebrow="Audit & Catatan Append-Only"
        title="Catatan Dosen Pembimbing"
        description={`Baca instruksi dan umpan balik dari ${DEMO_THESIS.supervisorName ?? 'dosen pembimbing'}. Catatan bersifat permanen; koreksi muncul sebagai entri baru yang merujuk catatan sebelumnya.`}
        actions={
          <select
            aria-label="Saring berdasarkan versi berkas"
            className="appearance-none bg-white text-slate-700 text-sm px-4 py-2 pr-10 rounded-full border border-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium max-w-full"
          >
            <option>Semua Versi</option>
            {VERSION_OPTIONS.map((revision) => (
              <option key={revision.id}>
                Versi {revision.versionNumber} - {revision.originalFileName}
              </option>
            ))}
          </select>
        }
      />

      <DemoDataNotice issue="SBS-10" />

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <MessageSquare size={18} className="text-primary" />
          Riwayat Catatan
        </h2>
        <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
          {DEMO_NOTES.length} Catatan
        </span>
      </div>

      <CatatanTimeline notes={DEMO_NOTES} />
    </div>
  );
}
