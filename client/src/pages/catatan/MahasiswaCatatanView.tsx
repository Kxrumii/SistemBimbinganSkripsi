import { useEffect, useMemo, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { useAuth } from '../../contexts/useAuth';
import { fetchTheses, fetchThesis } from '../../lib/monitoringApi';
import type { ThesisDetailView } from '../../lib/monitoringApi';
import { fetchThesisLecturerNotes } from '../../lib/lecturerNotesApi';
import type { LecturerNote } from '../../lib/lecturerNotesApi';
import { CatatanTimeline } from './CatatanTimeline';

export function MahasiswaCatatanView() {
  const { user } = useAuth();
  const [thesis, setThesis] = useState<ThesisDetailView | null>(null);
  const [notes, setNotes] = useState<LecturerNote[]>([]);
  const [versionFilter, setVersionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function load() {
      if (!user?.id) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');

      try {
        const thesisResult = await fetchTheses({ page: 1, pageSize: 100 });
        const ownThesis = thesisResult.items.find(
          (item) => item.studentId === user.id,
        );

        if (!ownThesis) {
          if (active) {
            setThesis(null);
            setNotes([]);
          }
          return;
        }

        const [detail, noteResult] = await Promise.all([
          fetchThesis(ownThesis.id),
          fetchThesisLecturerNotes(ownThesis.id, { page: 1, pageSize: 100 }),
        ]);

        if (active) {
          setThesis(detail);
          setNotes(noteResult.data);
        }
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Gagal memuat catatan dosen.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [user?.id]);

  const revisions = useMemo(
    () => [...(thesis?.revisions ?? [])].sort(
      (a, b) => b.versionNumber - a.versionNumber,
    ),
    [thesis],
  );

  const visibleNotes = useMemo(
    () => versionFilter
      ? notes.filter((note) => note.revision?.id === versionFilter)
      : notes,
    [notes, versionFilter],
  );

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-5xl mx-auto">
      <PageHeader
        eyebrow="Audit & Catatan Append-Only"
        title="Catatan Dosen Pembimbing"
        description={`Baca instruksi dan umpan balik dari ${thesis?.supervisorName ?? 'dosen pembimbing'}. Catatan bersifat permanen; koreksi muncul sebagai entri baru yang merujuk catatan sebelumnya.`}
        actions={
          <select
            aria-label="Saring berdasarkan versi berkas"
            value={versionFilter}
            onChange={(event) => setVersionFilter(event.target.value)}
            className="appearance-none bg-white text-slate-700 text-sm px-4 py-2 pr-10 rounded-full border border-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium max-w-full"
          >
            <option value="">Semua Versi</option>
            {revisions.map((revision) => (
              <option key={revision.id} value={revision.id}>
                Versi {revision.versionNumber} - {revision.originalFileName}
              </option>
            ))}
          </select>
        }
      />

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <MessageSquare size={18} className="text-primary" />
          Riwayat Catatan
        </h2>
        <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
          {visibleNotes.length} Catatan
        </span>
      </div>

      {loading && (
        <p className="text-sm text-slate-500">Memuat catatan...</p>
      )}

      {error && (
        <p role="alert" className="text-sm text-rose-600">{error}</p>
      )}

      {!loading && !error && !thesis && (
        <p className="text-sm text-slate-500">
          Belum ada skripsi yang terdaftar untuk akun ini.
        </p>
      )}

      {!loading && !error && thesis && (
        <CatatanTimeline notes={visibleNotes} />
      )}
    </div>
  );
}
