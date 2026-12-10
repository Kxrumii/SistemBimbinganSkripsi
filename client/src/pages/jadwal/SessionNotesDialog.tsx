import { MessageSquare, PenLine } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Dialog } from '../../components/ui/Dialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { ListSkeleton } from '../../components/ui/Skeleton';
import { useApiData } from '../../hooks/useApiData';
import { buttonClassName } from '../../lib/buttonStyles';
import { formatDateTime } from '../../lib/format';
import type { GuidanceSchedule } from '../../lib/guidanceApi';
import { fetchThesisLecturerNotes, type LecturerNote } from '../../lib/lecturerNotesApi';
import { fetchThesis } from '../../lib/monitoringApi';
import { CatatanTimeline } from '../catatan/CatatanTimeline';

const PAGE_SIZE = 100;
const MAX_PAGES = 10;

/**
 * Catatan yang tertaut ke satu sesi, ditambah koreksi atas catatan itu (koreksi
 * tidak selalu menyimpan `scheduleId`). Koreksi yang menautkan sesi lain tetap ikut
 * di sini agar pembaca sesi ini tahu catatannya sudah diralat; di kartu bimbingan
 * koreksi semacam itu tampil di sesi yang ditautkannya, dan catatan aslinya bertanda "diralat". API catatan hanya menyaring per tanggal,
 * jadi seluruh catatan skripsi dimuat per 100 lalu disaring di sini.
 */
async function fetchSessionNotes(thesisId: string, scheduleId: string): Promise<LecturerNote[]> {
  const all: LecturerNote[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await fetchThesisLecturerNotes(thesisId, { page, pageSize: PAGE_SIZE });
    all.push(...result.data);
    if (page >= result.meta.totalPages) break;
  }
  const ids = new Set(all.filter((note) => note.scheduleId === scheduleId).map((note) => note.id));
  // Koreksi bisa berantai: ulangi sampai tidak ada catatan baru yang masuk.
  let grew = true;
  while (grew) {
    grew = false;
    for (const note of all) {
      if (!ids.has(note.id) && note.correctsNoteId && ids.has(note.correctsNoteId)) {
        ids.add(note.id);
        grew = true;
      }
    }
  }
  return all.filter((note) => ids.has(note.id));
}

export interface SessionNotesDialogProps {
  schedule: Pick<GuidanceSchedule, 'id' | 'thesisId' | 'topic' | 'scheduledAt'> | null;
  /** Nama pihak lain (pembimbing untuk mahasiswa, mahasiswa untuk dosen). */
  counterpart?: string;
  /** Dosen pembimbing: tampilkan tombol menulis catatan untuk sesi ini (hanya bila skripsinya masih aktif). */
  canWrite?: boolean;
  onClose: () => void;
}

export function SessionNotesDialog({ schedule, counterpart, canWrite = false, onClose }: SessionNotesDialogProps) {
  const notes = useApiData(
    () => (schedule ? fetchSessionNotes(schedule.thesisId, schedule.id) : Promise.resolve(null)),
    [schedule?.id, schedule?.thesisId],
  );
  // Catatan baru hanya untuk skripsi aktif; skripsi selesai/dihentikan bersifat baca-saja.
  const thesis = useApiData(
    () => (schedule && canWrite ? fetchThesis(schedule.thesisId) : Promise.resolve(null)),
    [schedule?.thesisId, canWrite],
  );
  const writable = canWrite && thesis.data?.status === 'ACTIVE';

  if (!schedule) return null;

  const thesisParam = encodeURIComponent(schedule.thesisId);
  const scheduleParam = encodeURIComponent(schedule.id);

  let body;
  if (notes.loading) body = <ListSkeleton rows={2} label="Memuat catatan sesi..." />;
  else if (notes.error) body = <ErrorState message={notes.error} onRetry={notes.reload} />;
  else if (!notes.data || notes.data.length === 0)
    body = (
      <EmptyState
        icon={MessageSquare}
        title="Belum ada catatan untuk sesi ini"
        description={
          writable
            ? 'Tulis catatan agar mahasiswa tahu hasil dan tindak lanjut sesi ini.'
            : 'Catatan dari pembimbing untuk sesi ini akan tampil di sini.'
        }
      />
    );
  else body = <CatatanTimeline notes={notes.data} markCorrected />;

  return (
    <Dialog
      title="Catatan Sesi"
      description={
        <>
          {schedule.topic} · {formatDateTime(schedule.scheduledAt)} WIB
          {counterpart ? ` · ${counterpart}` : ''}
        </>
      }
      onClose={onClose}
      wide
      footer={
        <>
          <Link
            to={`/app/catatan?thesis=${thesisParam}`}
            className={buttonClassName('ghost', 'sm', writable ? 'mr-auto' : undefined)}
          >
            Semua catatan
          </Link>
          {writable && (
            <Link
              to={`/app/catatan?thesis=${thesisParam}&schedule=${scheduleParam}&open=new`}
              className={buttonClassName('primary', 'sm')}
            >
              <PenLine size={14} aria-hidden="true" /> Tulis Catatan Sesi
            </Link>
          )}
        </>
      }
    >
      {body}
    </Dialog>
  );
}
