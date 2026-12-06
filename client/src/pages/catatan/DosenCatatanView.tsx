import { MessageSquare, Send, ShieldAlert } from 'lucide-react';
import { DemoDataNotice } from '../../components/ui/DemoDataNotice';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Select, Textarea } from '../../components/ui/FormField';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatDate } from '../../lib/format';
import {
  DEMO_IDS,
  DEMO_NOTES,
  DEMO_REVISIONS,
  DEMO_SCHEDULES,
  DEMO_THESES,
  DEMO_USERS,
} from '../../mocks/demoData';
import { CatatanTimeline } from './CatatanTimeline';

const STUDENTS = DEMO_THESES.filter((thesis) => thesis.supervisorId === DEMO_IDS.users.dosen1);

const MY_NOTES = DEMO_NOTES.filter((note) =>
  STUDENTS.some((thesis) => thesis.id === note.thesisId),
);

const CORRECTION_COUNT = MY_NOTES.filter((note) => note.correctsNoteId !== null).length;

const SORTED_NOTES = [...MY_NOTES].sort(
  (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
);

const SORTED_REVISIONS = [...DEMO_REVISIONS].sort((a, b) => b.versionNumber - a.versionNumber);

const SORTED_SCHEDULES = [...DEMO_SCHEDULES].sort(
  (a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime(),
);

const LATEST_VERSION = SORTED_REVISIONS[0]?.versionNumber ?? 0;

const ACTIVE_STUDENT = STUDENTS[0];
const ACTIVE_STUDENT_ID = ACTIVE_STUDENT?.studentId;
const ACTIVE_STUDENT_USER = ACTIVE_STUDENT_ID
  ? DEMO_USERS.find((user) => user.id === ACTIVE_STUDENT_ID)
  : undefined;

function shortNoteId(id: string): string {
  return `#${id.slice(-4).toUpperCase()}`;
}

function noteSnippet(content: string): string {
  return content.length > 32 ? `${content.slice(0, 32)}…` : content;
}

export function DosenCatatanView() {
  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Audit & Catatan Append-Only"
        title="Catatan Dosen Pembimbing"
        description="Tulis instruksi dan umpan balik untuk mahasiswa bimbingan. Koreksi dibuat sebagai catatan baru, bukan dengan mengubah catatan lama."
        actions={
          <select
            aria-label="Pilih mahasiswa bimbingan"
            className="appearance-none bg-white text-slate-700 text-sm px-4 py-2 pr-10 rounded-full border border-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium max-w-full"
          >
            {STUDENTS.length > 0 ? (
              STUDENTS.map((thesis) => (
                <option key={thesis.id}>{thesis.studentName}</option>
              ))
            ) : (
              <option>Belum ada mahasiswa bimbingan</option>
            )}
          </select>
        }
      />

      <DemoDataNotice issue="SBS-10" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-start">
        <div className="lg:col-span-7">
          <div className="flex items-center justify-between pb-6">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <MessageSquare size={18} className="text-primary" />
              Riwayat Kronologis
            </h2>
            <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
              {MY_NOTES.length} Catatan
            </span>
          </div>

          <CatatanTimeline notes={MY_NOTES} canWrite />
        </div>

        <div className="lg:col-span-5 flex flex-col gap-4 sm:gap-6 lg:gap-8 lg:sticky lg:top-8">
          <Card
            title="Tulis Catatan Baru"
            actions={<StatusBadge label={shortNoteId(SORTED_NOTES[0]?.id ?? 'new')} />}
          >
            <form className="space-y-4" onSubmit={(event) => event.preventDefault()}>
              <Select label="Tautkan ke Berkas" hint="Opsional">
                <option value="">-- Tidak menautkan berkas --</option>
                {SORTED_REVISIONS.map((revision) => (
                  <option key={revision.id} value={revision.id}>
                    Versi {revision.versionNumber} - {revision.originalFileName}
                  </option>
                ))}
              </Select>

              <Select label="Terkait Sesi Bimbingan" hint="Opsional">
                <option value="">-- Tidak menautkan sesi --</option>
                {SORTED_SCHEDULES.map((schedule) => (
                  <option key={schedule.id} value={schedule.id}>
                    {formatDate(schedule.scheduledAt)} - {schedule.topic}
                  </option>
                ))}
              </Select>

              <Select label="Rujuk Catatan Sebelumnya" hint="Opsional">
                <option value="">-- Tidak merujuk catatan lain --</option>
                {SORTED_NOTES.map((note) => (
                  <option key={note.id} value={note.id}>
                    {shortNoteId(note.id)} - {noteSnippet(note.content)}
                  </option>
                ))}
              </Select>

              <Textarea label="Isi Catatan / Umpan Balik" required placeholder="Tulis instruksi perbaikan..." />

              <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl flex items-start gap-2 text-slate-500">
                <ShieldAlert size={16} className="shrink-0 mt-0.5 text-slate-400" />
                <p className="text-xs leading-relaxed">
                  <strong className="text-slate-700">Prinsip Immutability:</strong> Catatan tidak dapat diubah atau
                  dihapus guna menjaga integritas rekam jejak.
                </p>
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <Button variant="outline">Batal</Button>
                <Button type="submit" disabled>
                  <Send size={16} /> Simpan
                </Button>
              </div>
            </form>
          </Card>

          <Card
            title="Ringkasan Sesi"
            actions={<StatusBadge label={`Versi ${LATEST_VERSION} Aktif`} tone="success" />}
          >
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <p className="text-xs text-slate-500 font-medium mb-1">Total Catatan</p>
                <p className="text-2xl font-bold text-slate-900">{MY_NOTES.length}</p>
              </div>
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <p className="text-xs text-slate-500 font-medium mb-1">Koreksi</p>
                <p className="text-2xl font-bold text-amber-600">{CORRECTION_COUNT}</p>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
              <span>
                Mahasiswa:{' '}
                <strong className="text-slate-800 font-semibold">
                  {ACTIVE_STUDENT?.studentName ?? 'Belum ada'}
                </strong>
              </span>
              <span>
                NIM: <span className="font-mono">{ACTIVE_STUDENT_USER?.identityNumber ?? '—'}</span>
              </span>
            </div>
            {STUDENTS.length === 0 && (
              <p className="text-xs text-slate-500 mt-3">
                Belum ada mahasiswa yang ditetapkan sebagai bimbingan Anda.
              </p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
