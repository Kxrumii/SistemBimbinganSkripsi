import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MessageSquarePlus, Users } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { ListSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../hooks/useToast';
import type { NoteCorrectionTarget } from '../../lib/lecturerNotesApi';
import { ThesisPicker } from '../bimbingan/ThesisPicker';
import { useSupervisedThesis } from '../bimbingan/useSupervisedThesis';
import { NoteFormSheet } from './NoteFormSheet';
import { NotesHistory } from './NotesHistory';

export function DosenCatatanView() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const { list, theses, thesis, select, missingRequested } = useSupervisedThesis();
  const [formOpen, setFormOpen] = useState(false);
  const [correcting, setCorrecting] = useState<NoteCorrectionTarget | null>(null);
  const [scheduleId, setScheduleId] = useState<string | undefined>();
  const [reloadKey, setReloadKey] = useState(0);

  const writable = thesis?.status === 'ACTIVE';

  // Deep link `?open=new[&schedule=]` dari tombol "Tulis catatan sesi" di halaman jadwal.
  useEffect(() => {
    if (searchParams.get('open') !== 'new' || !thesis) return;
    // Jangan buka form untuk mahasiswa lain bila skripsi pada tautan tidak ditemukan.
    if (writable && !missingRequested) {
      setCorrecting(null);
      setScheduleId(searchParams.get('schedule') ?? undefined);
      setFormOpen(true);
    }
    setSearchParams(
      (params) => {
        params.delete('open');
        params.delete('schedule');
        return params;
      },
      { replace: true },
    );
  }, [searchParams, setSearchParams, thesis, writable, missingRequested]);

  const openNew = () => {
    setCorrecting(null);
    setScheduleId(undefined);
    setFormOpen(true);
  };

  const newButton = writable && (
    <Button onClick={openNew}>
      <MessageSquarePlus size={16} aria-hidden="true" /> Tulis Catatan
    </Button>
  );

  const header = (
    <PageHeader
      eyebrow="Bimbingan"
      title="Catatan Dosen"
      description="Tulis instruksi dan umpan balik untuk mahasiswa bimbingan. Untuk meralat, buat koreksi pada catatan lama."
      actions={newButton}
    />
  );

  if (list.error) {
    return (
      <PageContainer>
        {header}
        <ErrorState message={list.error} onRetry={list.reload} />
      </PageContainer>
    );
  }
  if (list.loading) {
    return (
      <PageContainer>
        {header}
        <ListSkeleton rows={3} label="Memuat mahasiswa bimbingan..." />
      </PageContainer>
    );
  }
  if (!thesis) {
    return (
      <PageContainer>
        {header}
        <EmptyState
          icon={Users}
          title="Belum ada mahasiswa bimbingan"
          description="Catatan dapat ditulis setelah admin prodi menetapkan Anda sebagai pembimbing."
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      {header}
      <ThesisPicker theses={theses} value={thesis} onChange={select} missingRequested={missingRequested} />
      {!writable && (
        <Alert tone="info">
          Skripsi sudah {thesis.status === 'COMPLETED' ? 'selesai' : 'dihentikan'}, jadi catatan baru tidak dapat ditulis.
          Catatan lama tetap dapat dibaca.
        </Alert>
      )}
      <NotesHistory
        key={thesis.id}
        thesisId={thesis.id}
        reloadKey={reloadKey}
        emptyDescription="Belum ada catatan untuk mahasiswa ini."
        emptyAction={newButton}
        onCorrect={
          writable
            ? (note) => {
                setCorrecting(note);
                setScheduleId(undefined);
                setFormOpen(true);
              }
            : undefined
        }
      />
      {writable && (
        <NoteFormSheet
          open={formOpen}
          thesis={thesis}
          correcting={correcting}
          initialScheduleId={scheduleId}
          onClose={() => setFormOpen(false)}
          onStale={() => setReloadKey((key) => key + 1)}
          onSaved={(note) => {
            setFormOpen(false);
            setReloadKey((key) => key + 1);
            toast.show({
              title: note.correctsNoteId ? 'Koreksi tersimpan' : 'Catatan tersimpan',
              description: `${thesis.studentName} dapat membacanya di halaman Catatan Dosen.`,
            });
          }}
        />
      )}
    </PageContainer>
  );
}
