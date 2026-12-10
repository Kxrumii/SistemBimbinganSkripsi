import { useState, type DragEvent, type FormEvent } from 'react';
import { FileText, UploadCloud, X } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Textarea } from '../../components/ui/FormField';
import { IconButton } from '../../components/ui/IconButton';
import { Sheet } from '../../components/ui/Sheet';
import { ApiClientError } from '../../lib/apiClient';
import { formatFileSize } from '../../lib/format';
import {
  checkRevisionFile,
  REVISION_ACCEPT,
  REVISION_SUMMARY_MAX,
  uploadRevision,
  type RevisionItem,
} from '../../lib/revisionApi';
import { cn } from '../../lib/utils';

function uploadErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) {
    // 413 dari reverse proxy bisa tanpa body JSON, jadi pesannya ditetapkan di sini.
    if (err.status === 413) return 'Ukuran berkas melebihi batas 10 MB.';
    return err.message;
  }
  return err instanceof Error ? err.message : 'Berkas revisi gagal diunggah.';
}

export interface RevisionUploadSheetProps {
  open: boolean;
  thesisId: string;
  nextVersion: number | null;
  onClose: () => void;
  onUploaded: (revision: RevisionItem) => void;
}

export function RevisionUploadSheet({ open, thesisId, nextVersion, onClose, onUploaded }: RevisionUploadSheetProps) {
  const [file, setFile] = useState<File | null>(null);
  const [summary, setSummary] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [inputKey, setInputKey] = useState(0);
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setFile(null);
      setSummary('');
      setFileError(null);
      setError(null);
      setInputKey((key) => key + 1);
    }
  }

  const pick = (next: File | null) => {
    setError(null);
    setFile(next);
    setFileError(next ? checkRevisionFile(next) : null);
  };

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    if (busy) return;
    pick(event.dataTransfer.files?.[0] ?? null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!file) {
      setFileError('Pilih berkas PDF atau DOCX terlebih dahulu.');
      return;
    }
    const problem = checkRevisionFile(file);
    if (problem) {
      setFileError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onUploaded(await uploadRevision(thesisId, file, summary));
    } catch (err) {
      setError(uploadErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={nextVersion ? `Unggah Revisi Versi ${nextVersion}` : 'Unggah Revisi'}
      description="PDF atau DOCX, maksimal 10 MB. Berkas disimpan privat dan hanya dapat diunduh Anda dan pembimbing."
      busy={busy}
      dirty={Boolean(file || summary.trim())}
      onSubmit={submit}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy} className="mr-auto">
            Batal
          </Button>
          <Button type="submit" loading={busy} disabled={!file || Boolean(fileError)}>
            {!busy && <UploadCloud size={16} aria-hidden="true" />} Unggah
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {error && <Alert tone="danger">{error}</Alert>}

        {file ? (
          <div
            className={cn(
              'flex items-center gap-3 rounded-2xl border p-4',
              fileError ? 'border-rose-200 bg-rose-50' : 'border-primary/30 bg-primary/5',
            )}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-primary shadow-sm">
              <FileText size={20} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block break-words text-sm font-semibold text-slate-900">{file.name}</span>
              <span className="block text-xs text-slate-500">{formatFileSize(file.size)}</span>
            </span>
            <IconButton
              aria-label="Ganti berkas"
              icon={<X size={18} />}
              onClick={() => {
                pick(null);
                setInputKey((key) => key + 1);
              }}
              disabled={busy}
            />
          </div>
        ) : (
          <label
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              'flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-5 py-8 text-center transition-colors duration-150',
              'focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15',
              dragging ? 'border-primary bg-primary/5' : 'border-slate-300 hover:border-primary hover:bg-primary/5',
            )}
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <UploadCloud size={22} aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-slate-900">Pilih berkas atau seret ke sini</span>
            <span className="text-xs text-slate-500">PDF atau DOCX, maksimal 10 MB</span>
            <input
              key={inputKey}
              type="file"
              name="file"
              accept={REVISION_ACCEPT}
              className="sr-only"
              data-autofocus
              onChange={(event) => pick(event.target.files?.[0] ?? null)}
            />
          </label>
        )}
        {fileError && (
          <p role="alert" className="-mt-3 text-xs font-medium text-rose-600">
            {fileError}
          </p>
        )}

        <Textarea
          label="Ringkasan perubahan"
          hint="Opsional"
          rows={4}
          maxLength={REVISION_SUMMARY_MAX}
          placeholder="Contoh: Perbaikan rumusan masalah di Bab 1 sesuai catatan pembimbing."
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
          disabled={busy}
        />
      </div>
    </Sheet>
  );
}
