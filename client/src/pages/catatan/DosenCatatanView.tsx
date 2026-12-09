import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { MessageSquare, Send, ShieldAlert } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Select, Textarea } from '../../components/ui/FormField';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatDate } from '../../lib/format';
import { fetchTheses, type ThesisView } from '../../lib/monitoringApi';
import {
  createLecturerNote,
  fetchThesisLecturerNotes,
  type LecturerNote,
} from '../../lib/lecturerNotesApi';
import { fetchThesisGuidanceSchedules } from '../../lib/guidanceApi';
import { fetchThesisRevisions } from '../../lib/revisionApi';
import { CatatanTimeline } from './CatatanTimeline';

function shortNoteId(id: string): string {
  return `#${id.slice(-4).toUpperCase()}`;
}

function noteSnippet(content: string): string {
  return content.length > 32 ? `${content.slice(0, 32)}…` : content;
}

export function DosenCatatanView() {
  const [theses, setTheses] = useState<ThesisView[]>([]);
  const [selectedThesisId, setSelectedThesisId] = useState('');
  const [notes, setNotes] = useState<LecturerNote[]>([]);
  const [revisions, setRevisions] = useState<
    Awaited<ReturnType<typeof fetchThesisRevisions>>['data']
  >([]);
  const [schedules, setSchedules] = useState<
    Awaited<ReturnType<typeof fetchThesisGuidanceSchedules>>['data']
  >([]);
  const [revisionId, setRevisionId] = useState('');
  const [scheduleId, setScheduleId] = useState('');
  const [correctsNoteId, setCorrectsNoteId] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadTheses() {
      try {
        setLoading(true);
        const result = await fetchTheses({ page: 1, pageSize: 100 });

        if (!active) return;

        setTheses(result.items);
        setSelectedThesisId(result.items[0]?.id ?? '');
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Gagal memuat daftar bimbingan.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadTheses();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedThesisId) {
      setNotes([]);
      setRevisions([]);
      setSchedules([]);
      return;
    }

    let active = true;

    async function loadThesisData() {
      try {
        setLoading(true);
        setError('');

        const [noteResult, revisionResult, scheduleResult] = await Promise.all([
          fetchThesisLecturerNotes(selectedThesisId, { page: 1, pageSize: 100 }),
          fetchThesisRevisions(selectedThesisId, { page: 1, pageSize: 100 }),
          fetchThesisGuidanceSchedules(selectedThesisId, { page: 1, pageSize: 100 }),
        ]);

        if (!active) return;

        setNotes(noteResult.data);
        setRevisions(revisionResult.data);
        setSchedules(scheduleResult.data);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Gagal memuat data catatan.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadThesisData();

    return () => {
      active = false;
    };
  }, [selectedThesisId]);

  const sortedNotes = useMemo(
    () => [...notes].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    ),
    [notes],
  );

  const sortedRevisions = useMemo(
    () => [...revisions].sort((a, b) => b.versionNumber - a.versionNumber),
    [revisions],
  );

  const sortedSchedules = useMemo(
    () => [...schedules].sort(
      (a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime(),
    ),
    [schedules],
  );

  const correctionCount = notes.filter((note) => note.correctsNoteId !== null).length;
  const latestVersion = sortedRevisions[0]?.versionNumber ?? 0;
  const selectedThesis = theses.find((thesis) => thesis.id === selectedThesisId);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedThesisId || !content.trim()) return;

    try {
      setSubmitting(true);
      setError('');

      await createLecturerNote(selectedThesisId, {
        content: content.trim(),
        ...(revisionId ? { revisionId } : {}),
        ...(scheduleId ? { scheduleId } : {}),
        ...(correctsNoteId ? { correctsNoteId } : {}),
      });

      const result = await fetchThesisLecturerNotes(selectedThesisId, {
        page: 1,
        pageSize: 100,
      });

      setNotes(result.data);
      setContent('');
      setRevisionId('');
      setScheduleId('');
      setCorrectsNoteId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Catatan gagal disimpan.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleCorrection(note: LecturerNote) {
    setCorrectsNoteId(note.id);
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Audit & Catatan Append-Only"
        title="Catatan Dosen Pembimbing"
        description="Tulis instruksi dan umpan balik untuk mahasiswa bimbingan. Koreksi dibuat sebagai catatan baru, bukan dengan mengubah catatan lama."
        actions={
          <select
            aria-label="Pilih mahasiswa bimbingan"
            value={selectedThesisId}
            onChange={(event) => setSelectedThesisId(event.target.value)}
            disabled={theses.length === 0}
            className="appearance-none bg-white text-slate-700 text-sm px-4 py-2 rounded-full border border-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium max-w-full"
          >
            {theses.length > 0 ? (
              theses.map((thesis) => (
                <option key={thesis.id} value={thesis.id}>
                  {thesis.studentName} - {thesis.title}
                </option>
              ))
            ) : (
              <option value="">Belum ada mahasiswa bimbingan</option>
            )}
          </select>
        }
      />

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-start">
        <div className="lg:col-span-7">
          <div className="flex items-center justify-between pb-6">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <MessageSquare size={18} className="text-primary" />
              Riwayat Kronologis
            </h2>
            <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
              {notes.length} Catatan
            </span>
          </div>

          {loading ? (
            <p className="text-sm text-slate-500">Memuat catatan...</p>
          ) : selectedThesisId ? (
            <CatatanTimeline
              notes={sortedNotes}
              canWrite
              onCorrect={handleCorrection}
            />
          ) : (
            <p className="text-sm text-slate-500">
              Belum ada mahasiswa yang ditetapkan sebagai bimbingan Anda.
            </p>
          )}
        </div>

        <div className="lg:col-span-5 flex flex-col gap-4 sm:gap-6 lg:gap-8 lg:sticky lg:top-8">
          <Card
            title="Tulis Catatan Baru"
            actions={<StatusBadge label={shortNoteId(sortedNotes[0]?.id ?? 'new')} />}
          >
            <form className="space-y-4" onSubmit={handleSubmit}>
              <Select
                label="Tautkan ke Berkas"
                hint="Opsional"
                value={revisionId}
                onChange={(event) => setRevisionId(event.target.value)}
                disabled={!selectedThesisId || submitting}
              >
                <option value="">-- Tidak menautkan berkas --</option>
                {sortedRevisions.map((revision) => (
                  <option key={revision.id} value={revision.id}>
                    Versi {revision.versionNumber} - {revision.originalFileName}
                  </option>
                ))}
              </Select>

              <Select
                label="Terkait Sesi Bimbingan"
                hint="Opsional"
                value={scheduleId}
                onChange={(event) => setScheduleId(event.target.value)}
                disabled={!selectedThesisId || submitting}
              >
                <option value="">-- Tidak menautkan sesi --</option>
                {sortedSchedules.map((schedule) => (
                  <option key={schedule.id} value={schedule.id}>
                    {formatDate(schedule.scheduledAt)} - {schedule.topic}
                  </option>
                ))}
              </Select>

              <Select
                label="Rujuk Catatan Sebelumnya"
                hint="Opsional"
                value={correctsNoteId}
                onChange={(event) => setCorrectsNoteId(event.target.value)}
                disabled={!selectedThesisId || submitting}
              >
                <option value="">-- Tidak merujuk catatan lain --</option>
                {sortedNotes.map((note) => (
                  <option key={note.id} value={note.id}>
                    {shortNoteId(note.id)} - {noteSnippet(note.content)}
                  </option>
                ))}
              </Select>

              <Textarea
                label="Isi Catatan / Umpan Balik"
                required
                placeholder="Tulis instruksi perbaikan..."
                value={content}
                onChange={(event) => setContent(event.target.value)}
                disabled={!selectedThesisId || submitting}
              />

              <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl flex items-start gap-2 text-slate-500">
                <ShieldAlert size={16} className="shrink-0 mt-0.5 text-slate-400" />
                <p className="text-xs leading-relaxed">
                  <strong className="text-slate-700">Prinsip Immutability:</strong> Catatan tidak dapat diubah atau
                  dihapus guna menjaga integritas rekam jejak.
                </p>
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <Button
                  variant="outline"
                  onClick={() => {
                    setContent('');
                    setRevisionId('');
                    setScheduleId('');
                    setCorrectsNoteId('');
                  }}
                  disabled={submitting}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  disabled={!selectedThesisId || !content.trim() || submitting}
                >
                  <Send size={16} /> {submitting ? 'Menyimpan...' : 'Simpan'}
                </Button>
              </div>
            </form>
          </Card>

          <Card
            title="Ringkasan Sesi"
            actions={<StatusBadge label={`Versi ${latestVersion} Aktif`} tone="success" />}
          >
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <p className="text-xs text-slate-500 font-medium mb-1">Total Catatan</p>
                <p className="text-2xl font-bold text-slate-900">{notes.length}</p>
              </div>
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <p className="text-xs text-slate-500 font-medium mb-1">Koreksi</p>
                <p className="text-2xl font-bold text-amber-600">{correctionCount}</p>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
              <span>
                Mahasiswa:{' '}
                <strong className="text-slate-800 font-semibold">
                  {selectedThesis?.studentName ?? 'Belum ada'}
                </strong>
              </span>
              <span>
                Berkas: <span className="font-mono">{revisions.length} versi</span>
              </span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
