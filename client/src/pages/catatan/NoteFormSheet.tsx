import { useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Select, Textarea } from '../../components/ui/FormField';
import { Sheet } from '../../components/ui/Sheet';
import { useApiData } from '../../hooks/useApiData';
import { ApiClientError } from '../../lib/apiClient';
import { errorMessage, fieldErrors } from '../../lib/errors';
import { formatDate, formatDateTime } from '../../lib/format';
import { fetchThesisGuidanceSchedules } from '../../lib/guidanceApi';
import { createLecturerNote, type LecturerNote, type NoteCorrectionTarget } from '../../lib/lecturerNotesApi';
import type { ThesisView } from '../../lib/monitoringApi';
import { fetchThesisRevisions } from '../../lib/revisionApi';

const CONTENT_MAX = 5000;
// Batas pageSize server; cukup untuk pilihan tautan berkas dan sesi.
const OPTION_PAGE_SIZE = 100;

export interface NoteFormSheetProps {
  open: boolean;
  thesis: ThesisView;
  /** Catatan yang dikoreksi (atau koreksi terbarunya, DCR-002); `null` untuk catatan baru. */
  correcting: NoteCorrectionTarget | null;
  /** Sesi yang ditautkan otomatis (dari tombol "Tulis catatan sesi"). Koreksi memakai tautan catatan asal. */
  initialScheduleId?: string;
  onClose: () => void;
  onSaved: (note: LecturerNote) => void;
  /** Dipanggil saat server menolak karena catatan baru saja dikoreksi orang/tab lain, agar riwayat dimuat ulang. */
  onStale?: () => void;
}

export function NoteFormSheet({ open, thesis, correcting, initialScheduleId, onClose, onSaved, onStale }: NoteFormSheetProps) {
  const [content, setContent] = useState('');
  const [revisionId, setRevisionId] = useState('');
  const [scheduleId, setScheduleId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setContent('');
      // Koreksi mewarisi tautan catatan asal agar tetap muncul di sesi dan berkas yang sama
      // (mis. di kartu bimbingan); dosen masih dapat mengubahnya.
      setRevisionId(correcting?.revisionId ?? '');
      setScheduleId(correcting?.scheduleId ?? initialScheduleId ?? '');
      setError(null);
      setErrors({});
    }
  }

  const options = useApiData(
    async () => {
      if (!open) return null;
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
    [thesis.id, open],
  );

  // Tautan terpilih yang tidak ada di 100 opsi terbaru (sesi/berkas lama) tetap ditampilkan,
  // agar pilihan tidak terbaca "Tidak menautkan" padahal tautannya tetap dikirim.
  const loaded = Boolean(options.data);
  const extraSchedule =
    loaded && scheduleId && !options.data!.schedules.some((schedule) => schedule.id === scheduleId)
      ? {
          id: scheduleId,
          label:
            correcting?.schedule?.id === scheduleId
              ? `${formatDate(correcting.schedule.scheduledAt)} — ${correcting.schedule.topic}`
              : 'Sesi dari tautan',
        }
      : null;
  const extraRevision =
    loaded && revisionId && !options.data!.revisions.some((revision) => revision.id === revisionId)
      ? {
          id: revisionId,
          label:
            correcting?.revision?.id === revisionId
              ? `Versi ${correcting.revision.versionNumber} — ${correcting.revision.originalFileName}`
              : 'Berkas dari tautan',
        }
      : null;

  const trimmedLength = content.trim().length;
  const tooLong = trimmedLength > CONTENT_MAX;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (trimmedLength === 0) {
      setErrors({ content: 'Isi catatan wajib diisi.' });
      return;
    }
    if (tooLong) return;
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const created = await createLecturerNote(thesis.id, {
        content: content.trim(),
        ...(revisionId ? { revisionId } : {}),
        ...(scheduleId ? { scheduleId } : {}),
        ...(correcting ? { correctsNoteId: correcting.id } : {}),
      });
      onSaved(created);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err, 'Catatan gagal disimpan.'));
      if (err instanceof ApiClientError && err.code === 'NOTE_ALREADY_CORRECTED') onStale?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={correcting ? (correcting.chainOf ? 'Ralat Koreksi' : 'Tulis Koreksi') : 'Tulis Catatan'}
      description={`Untuk ${thesis.studentName}. Catatan tidak dapat diubah setelah disimpan.`}
      busy={busy}
      dirty={trimmedLength > 0}
      onSubmit={submit}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy} className="mr-auto">
            Batal
          </Button>
          <Button type="submit" loading={busy} disabled={tooLong}>
            {!busy && <Send size={16} aria-hidden="true" />} Simpan Catatan
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {error && <Alert tone="danger">{error}</Alert>}

        {correcting?.chainOf && (
          <Alert tone="info" title={`Catatan ${formatDateTime(correcting.chainOf.createdAt)} WIB sudah dikoreksi`}>
            Catatan tidak dapat diedit. Ralat ini dibuat atas koreksi terbarunya, sehingga riwayat perubahan tetap utuh.
          </Alert>
        )}
        {correcting && (
          <Alert
            tone="warning"
            title={`${correcting.chainOf ? 'Meralat koreksi' : 'Mengoreksi catatan'} ${formatDateTime(correcting.createdAt)} WIB`}
          >
            <span className="line-clamp-3 whitespace-pre-wrap break-words">“{correcting.content}”</span>
          </Alert>
        )}
        {errors.correctsNoteId && (
          <p role="alert" className="text-xs font-medium text-rose-600">
            Catatan yang dikoreksi: {errors.correctsNoteId}
          </p>
        )}

        <Textarea
          label="Isi catatan"
          required
          rows={7}
          placeholder="Tulis instruksi perbaikan atau umpan balik..."
          value={content}
          onChange={(event) => setContent(event.target.value)}
          disabled={busy}
          hint={`${trimmedLength.toLocaleString('id-ID')} / ${CONTENT_MAX.toLocaleString('id-ID')}`}
          error={errors.content ?? (tooLong ? 'Maksimal 5.000 karakter.' : undefined)}
          data-autofocus
        />

        {options.error && (
          <Alert tone="warning">Daftar berkas dan sesi gagal dimuat. Catatan tetap dapat disimpan tanpa tautan.</Alert>
        )}

        <Select
          label="Tautkan ke berkas revisi"
          hint={correcting?.revisionId ? 'Mengikuti catatan yang dikoreksi' : 'Opsional'}
          value={revisionId}
          onChange={(event) => setRevisionId(event.target.value)}
          disabled={busy || options.loading}
          error={errors.revisionId}
        >
          <option value="">Tidak menautkan berkas</option>
          {extraRevision && <option value={extraRevision.id}>{extraRevision.label}</option>}
          {options.data?.revisions.map((revision) => (
            <option key={revision.id} value={revision.id}>
              Versi {revision.versionNumber} — {revision.originalFileName}
            </option>
          ))}
        </Select>

        <Select
          label="Terkait sesi bimbingan"
          hint={correcting?.scheduleId ? 'Mengikuti catatan yang dikoreksi' : 'Opsional'}
          value={scheduleId}
          onChange={(event) => setScheduleId(event.target.value)}
          disabled={busy || options.loading}
          error={errors.scheduleId}
        >
          <option value="">Tidak menautkan sesi</option>
          {extraSchedule && <option value={extraSchedule.id}>{extraSchedule.label}</option>}
          {options.data?.schedules.map((schedule) => (
            <option key={schedule.id} value={schedule.id}>
              {formatDate(schedule.scheduledAt)} — {schedule.topic}
            </option>
          ))}
        </Select>
      </div>
    </Sheet>
  );
}
