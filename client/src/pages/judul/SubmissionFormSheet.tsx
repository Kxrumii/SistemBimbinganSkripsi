import { useEffect, useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/FormField';
import { Sheet } from '../../components/ui/Sheet';
import { errorMessage, fieldErrors } from '../../lib/errors';
import {
  createSubmission,
  submitSubmission,
  updateSubmission,
  type Submission,
} from '../../lib/submissionApi';
import { ABSTRACT_MAX, TITLE_MAX, TITLE_MIN } from './submissionShared';

export interface SubmissionFormSheetProps {
  open: boolean;
  /** Draf yang dilanjutkan; `null` berarti pengajuan baru. */
  draft: Submission | null;
  onClose: () => void;
  /** `submitted` true bila pengajuan dikirim untuk ditinjau, false bila hanya disimpan sebagai draf. */
  onSaved: (submission: Submission, submitted: boolean) => void;
  /**
   * Dipanggil saat panel ditutup bila draf sudah dibuat atau diubah di server tetapi `onSaved`
   * tidak terpanggil (draf tersimpan lalu pengiriman gagal), agar halaman memuat ulang pengajuan aktif.
   */
  onPersisted?: () => void;
}

/** Form ajukan judul (judul + abstrak), dibuka dari tombol "Ajukan Judul". */
export function SubmissionFormSheet({ open, draft, onClose, onSaved, onPersisted }: SubmissionFormSheetProps) {
  const [title, setTitle] = useState('');
  const [abstractText, setAbstractText] = useState('');
  const [busy, setBusy] = useState<'draft' | 'submit' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Draf yang sudah tersimpan di server (juga setelah "Simpan Draf" di sesi ini),
  // agar kirim ulang setelah gagal tidak membuat pengajuan ganda.
  const [draftId, setDraftId] = useState<string | null>(null);
  // Ada perubahan tersimpan di server yang belum dilaporkan lewat `onSaved`.
  const [persisted, setPersisted] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(draft?.title ?? '');
    setAbstractText(draft?.abstract ?? '');
    setError(null);
    setErrors({});
    setDraftId(draft?.id ?? null);
    setPersisted(false);
  }, [open, draft]);

  const close = () => {
    if (persisted) onPersisted?.();
    onClose();
  };

  const trimmedTitle = title.trim();
  const dirty = trimmedTitle !== (draft?.title ?? '') || abstractText.trim() !== (draft?.abstract ?? '');
  const titleTooShort = trimmedTitle.length < TITLE_MIN;

  const save = async (submit: boolean) => {
    if (titleTooShort) {
      setErrors({ title: `Judul minimal ${TITLE_MIN} karakter.` });
      return;
    }
    setBusy(submit ? 'submit' : 'draft');
    setError(null);
    setErrors({});
    try {
      const input = { title: trimmedTitle, abstract: abstractText.trim() };
      let saved = draftId ? await updateSubmission(draftId, input) : await createSubmission(input);
      setDraftId(saved.id);
      setPersisted(true);
      if (submit) saved = await submitSubmission(saved.id);
      setPersisted(false);
      onSaved(saved, submit);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void save(true);
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      title={draft ? 'Lanjutkan Draf Judul' : 'Ajukan Judul Baru'}
      description="Simpan sebagai draf bila belum siap. Setelah dikirim, judul tidak dapat diubah sampai admin prodi memberi keputusan."
      busy={busy !== null}
      dirty={dirty}
      onSubmit={onSubmit}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy !== null} className="mr-auto">
            Batal
          </Button>
          <Button variant="outline" onClick={() => void save(false)} loading={busy === 'draft'} disabled={busy === 'submit'}>
            Simpan Draf
          </Button>
          <Button type="submit" loading={busy === 'submit'} disabled={busy === 'draft'}>
            {busy !== 'submit' && <Send size={16} aria-hidden="true" />} Kirim untuk Ditinjau
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {error && <Alert tone="danger">{error}</Alert>}
        <Input
          label="Judul skripsi"
          required
          maxLength={TITLE_MAX}
          placeholder="Contoh: Sistem Rekomendasi Topik Skripsi Berbasis Content-Based Filtering"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          error={errors.title}
          hint={`${trimmedTitle.length}/${TITLE_MAX}`}
          data-autofocus
        />
        <Textarea
          label="Abstrak"
          hint={`Opsional · ${abstractText.trim().length}/${ABSTRACT_MAX}`}
          rows={8}
          maxLength={ABSTRACT_MAX}
          placeholder="Ringkas latar belakang, tujuan, dan metode penelitian."
          value={abstractText}
          onChange={(event) => setAbstractText(event.target.value)}
          error={errors.abstract}
        />
        <Alert tone="info">
          Riwayat pengajuan tidak pernah dihapus. Setiap pengajuan baru tercatat bersama keputusan admin prodi.
        </Alert>
      </div>
    </Sheet>
  );
}
