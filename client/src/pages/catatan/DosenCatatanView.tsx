import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Send, ShieldAlert, X } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Select, Textarea } from '../../components/ui/FormField';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useApiData } from '../../hooks/useApiData';
import { ApiClientError } from '../../lib/apiClient';
import { formatDate } from '../../lib/format';
import { fetchThesisGuidanceSchedules } from '../../lib/guidanceApi';
import { createLecturerNote, shortNoteId, type LecturerNote } from '../../lib/lecturerNotesApi';
import { fetchTheses, type ThesisView } from '../../lib/monitoringApi';
import { fetchThesisRevisions } from '../../lib/revisionApi';
import { NotesHistory } from './NotesHistory';

const CONTENT_MAX = 5000;
// Batas pageSize server; cukup untuk pilihan tautan berkas dan sesi.
const OPTION_PAGE_SIZE = 100;

type FieldErrors = Partial<Record<'content' | 'revisionId' | 'scheduleId' | 'correctsNoteId', string>>;

export function DosenCatatanView() {
  // Daftar skripsi sudah ter-scope ke bimbingan aktif dosen (RBAC-07).
  const thesisList = useApiData(() => fetchTheses({ pageSize: OPTION_PAGE_SIZE }), []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [correcting, setCorrecting] = useState<LecturerNote | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const theses = thesisList.data?.items ?? [];
  const thesis = theses.find((item) => item.id === selectedId) ?? theses[0] ?? null;
  const writable = thesis?.status === 'ACTIVE';

  const selectThesis = (id: string) => {
    setSelectedId(id);
    setCorrecting(null);
  };

  const header = (
    <PageHeader
      eyebrow="Audit & Catatan Append-Only"
      title="Catatan Dosen Pembimbing"
      description="Tulis instruksi dan umpan balik untuk mahasiswa bimbingan. Koreksi dibuat sebagai catatan baru, bukan dengan mengubah catatan lama."
    />
  );

  if (thesisList.loading) {
    return (
      <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
        {header}
        <LoadingState label="Memuat mahasiswa bimbingan..." />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      {header}

      {thesisList.error ? (
        <ErrorState message={thesisList.error} onRetry={thesisList.reload} />
      ) : !thesis ? (
        <EmptyState
          title="Belum ada mahasiswa bimbingan"
          description="Catatan dapat ditulis setelah admin menetapkan Anda sebagai pembimbing."
        />
      ) : (
        <>
          <div className="max-w-2xl">
            <Select
              label="Mahasiswa bimbingan"
              value={thesis.id}
              onChange={(event) => selectThesis(event.target.value)}
            >
              {theses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.studentName} — {item.title}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-start">
            <div className="lg:col-span-7 min-w-0">
              <NotesHistory
                key={thesis.id}
                thesisId={thesis.id}
                reloadKey={reloadKey}
                emptyDescription="Belum ada catatan untuk mahasiswa ini."
                onCorrect={writable ? setCorrecting : undefined}
              />
            </div>

            <div className="lg:col-span-5 min-w-0 lg:sticky lg:top-8">
              {writable ? (
                <NoteForm
                  key={thesis.id}
                  thesis={thesis}
                  correcting={correcting}
                  onCancelCorrection={() => setCorrecting(null)}
                  onSaved={() => {
                    setCorrecting(null);
                    setReloadKey((key) => key + 1);
                  }}
                />
              ) : (
                <Card title="Catatan Baru">
                  <p className="text-sm text-slate-600">
                    Skripsi sudah {thesis.status === 'COMPLETED' ? 'selesai' : 'dihentikan'} dan bersifat baca-saja.
                    Catatan lama tetap dapat dibaca.
                  </p>
                </Card>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

interface NoteFormProps {
  thesis: ThesisView;
  correcting: LecturerNote | null;
  onCancelCorrection: () => void;
  onSaved: () => void;
}

function NoteForm({ thesis, correcting, onCancelCorrection, onSaved }: NoteFormProps) {
  const [content, setContent] = useState('');
  const [revisionId, setRevisionId] = useState('');
  const [scheduleId, setScheduleId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  // Di layar sempit form berada di bawah riwayat; bawa ke form saat koreksi dipilih.
  useEffect(() => {
    if (correcting) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [correcting]);

  const options = useApiData(
    async () => {
      const [revisions, schedules] = await Promise.all([
        fetchThesisRevisions(thesis.id, { pageSize: OPTION_PAGE_SIZE }),
        fetchThesisGuidanceSchedules(thesis.id, { pageSize: OPTION_PAGE_SIZE }),
      ]);
      return {
        revisions: [...revisions.data].sort((a, b) => b.versionNumber - a.versionNumber),
        schedules: [...schedules.data].sort(
          (a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime(),
        ),
      };
    },
    [thesis.id],
  );

  const trimmedLength = content.trim().length;
  const tooLong = trimmedLength > CONTENT_MAX;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || trimmedLength === 0 || tooLong) return;

    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);
    setNotice(null);
    try {
      const created = await createLecturerNote(thesis.id, {
        content: content.trim(),
        ...(revisionId ? { revisionId } : {}),
        ...(scheduleId ? { scheduleId } : {}),
        ...(correcting ? { correctsNoteId: correcting.id } : {}),
      });
      setContent('');
      setRevisionId('');
      setScheduleId('');
      setNotice(
        created.correctsNoteId
          ? `Koreksi untuk catatan ${shortNoteId(created.correctsNoteId)} tersimpan.`
          : 'Catatan tersimpan.',
      );
      onSaved();
    } catch (err) {
      if (err instanceof ApiClientError && err.details.length > 0) {
        setFieldErrors(Object.fromEntries(err.details.map((detail) => [detail.field, detail.message])));
      }
      setFormError(err instanceof Error ? err.message : 'Catatan gagal disimpan.');
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setContent('');
    setRevisionId('');
    setScheduleId('');
    setFieldErrors({});
    setFormError(null);
    setNotice(null);
    onCancelCorrection();
  };

  return (
    <div ref={formRef} className="scroll-mt-4">
      <Card title={correcting ? 'Tulis Koreksi' : 'Tulis Catatan Baru'} description={`Untuk ${thesis.studentName}`}>
        <form className="space-y-4" onSubmit={(event) => void handleSubmit(event)}>
          {correcting && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800 flex items-start justify-between gap-3">
              <p className="min-w-0 wrap-anywhere">
                Mengoreksi catatan <strong>{shortNoteId(correcting.id)}</strong>: “
                {correcting.content.length > 80 ? `${correcting.content.slice(0, 80)}…` : correcting.content}”
              </p>
              <button
                type="button"
                onClick={onCancelCorrection}
                className="shrink-0 rounded-lg p-1 text-amber-700 hover:bg-amber-100"
                aria-label="Batalkan koreksi"
              >
                <X size={16} />
              </button>
            </div>
          )}
          {fieldErrors.correctsNoteId && (
            <p role="alert" className="text-xs font-medium text-rose-600">
              Catatan yang dikoreksi: {fieldErrors.correctsNoteId}
            </p>
          )}

          {options.error && <ErrorState message={options.error} onRetry={options.reload} />}

          <Select
            label="Tautkan ke berkas revisi"
            hint="Opsional"
            value={revisionId}
            onChange={(event) => setRevisionId(event.target.value)}
            disabled={submitting || options.loading}
            error={fieldErrors.revisionId}
          >
            <option value="">Tidak menautkan berkas</option>
            {options.data?.revisions.map((revision) => (
              <option key={revision.id} value={revision.id}>
                Versi {revision.versionNumber} — {revision.originalFileName}
              </option>
            ))}
          </Select>

          <Select
            label="Terkait sesi bimbingan"
            hint="Opsional"
            value={scheduleId}
            onChange={(event) => setScheduleId(event.target.value)}
            disabled={submitting || options.loading}
            error={fieldErrors.scheduleId}
          >
            <option value="">Tidak menautkan sesi</option>
            {options.data?.schedules.map((schedule) => (
              <option key={schedule.id} value={schedule.id}>
                {formatDate(schedule.scheduledAt)} — {schedule.topic}
              </option>
            ))}
          </Select>

          <Textarea
            label="Isi catatan"
            required
            rows={6}
            placeholder="Tulis instruksi perbaikan atau umpan balik..."
            value={content}
            onChange={(event) => setContent(event.target.value)}
            disabled={submitting}
            hint={`${trimmedLength.toLocaleString('id-ID')} / ${CONTENT_MAX.toLocaleString('id-ID')}`}
            error={fieldErrors.content ?? (tooLong ? 'Maksimal 5.000 karakter' : undefined)}
          />

          <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl flex items-start gap-2 text-slate-500">
            <ShieldAlert size={16} className="shrink-0 mt-0.5 text-slate-400" aria-hidden="true" />
            <p className="text-xs leading-relaxed">
              Catatan tidak dapat diubah atau dihapus setelah disimpan. Untuk meralat, pilih{' '}
              <strong className="text-slate-700">Buat Koreksi</strong> pada catatan lama.
            </p>
          </div>

          {formError && (
            <p role="alert" className="text-sm font-medium text-rose-600 wrap-anywhere">
              {formError}
            </p>
          )}
          {notice && (
            <p role="status" className="text-sm font-medium text-emerald-700">
              {notice}
            </p>
          )}

          <div className="pt-2 flex flex-wrap justify-end gap-3">
            <Button variant="outline" onClick={reset} disabled={submitting}>
              Batal
            </Button>
            <Button type="submit" disabled={submitting || trimmedLength === 0 || tooLong}>
              <Send size={16} /> {submitting ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
