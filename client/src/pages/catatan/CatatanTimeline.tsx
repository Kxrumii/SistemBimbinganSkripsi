import { Clock, FileText, Link2, MessageSquare } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { formatDateTime } from '../../lib/format';
import { shortNoteId, type LecturerNote } from '../../lib/lecturerNotesApi';
import { cn } from '../../lib/utils';

interface CatatanTimelineProps {
  /** Sudah diurutkan server: terbaru lebih dulu. */
  notes: LecturerNote[];
  /** Tombol "Buat Koreksi" hanya tampil bila diisi (dosen pembimbing, skripsi aktif). */
  onCorrect?: (note: LecturerNote) => void;
}

function noteType(note: LecturerNote): string {
  if (note.correctsNoteId) return 'Koreksi';
  if (note.scheduleId) return 'Sesi Bimbingan';
  if (note.revisionId) return 'Umpan Balik Berkas';
  return 'Catatan';
}

function snippet(content: string, max = 120): string {
  return content.length > max ? `${content.slice(0, max)}…` : content;
}

export function CatatanTimeline({ notes, onCorrect }: CatatanTimelineProps) {
  return (
    <div className="relative pl-8 space-y-6">
      <div
        className="absolute left-[11px] top-4 bottom-6 w-0.5 bg-slate-200"
        aria-hidden="true"
      />

      {notes.map((note, index) => {
        const type = noteType(note);
        const reference = note.correctsNote;

        const initials = note.author.name
          .split(' ')
          .filter((part) => /^[A-Z]/.test(part))
          .slice(0, 2)
          .map((part) => part[0])
          .join('');

        return (
          <article key={note.id} className="relative">
            <div
              className={cn(
                'absolute -left-[30px] top-6 w-6 h-6 rounded-full border-4 border-white flex items-center justify-center shadow-sm',
                index === 0 ? 'bg-primary' : 'bg-slate-300',
              )}
            >
              {index === 0 && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
            </div>

            <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm">
                    {initials || '?'}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">
                        {note.author.name}
                      </h3>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wider">
                        Pembimbing
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                      <Clock size={12} /> {formatDateTime(note.createdAt)} WIB
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'px-3 py-1 rounded-full text-xs font-semibold border',
                      type === 'Koreksi'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-slate-50 text-slate-600 border-slate-200',
                    )}
                  >
                    {type}
                  </span>
                  <span className="text-xs font-mono text-slate-400 font-semibold px-2 py-1 rounded bg-slate-100">
                    {shortNoteId(note.id)}
                  </span>
                </div>
              </div>

              {note.revision && (
                <div className="mt-4 flex items-center gap-2 text-xs text-slate-600">
                  <FileText size={14} className="text-primary" />
                  Versi {note.revision.versionNumber} - {note.revision.originalFileName}
                </div>
              )}

              {note.schedule && (
                <div className="mt-3 flex items-center gap-2 text-xs text-slate-600">
                  <Clock size={14} className="text-primary" />
                  {note.schedule.topic} - {formatDateTime(note.schedule.scheduledAt)}
                </div>
              )}

              {reference && (
                <div className="my-4 p-3 rounded-xl bg-amber-50/60 border border-amber-100 text-sm">
                  <p className="flex flex-wrap items-center gap-2 text-slate-600">
                    <Link2 size={16} className="text-amber-600 shrink-0" aria-hidden="true" />
                    <span>
                      Mengoreksi catatan <strong>{shortNoteId(reference.id)}</strong> (
                      {formatDateTime(reference.createdAt)} WIB)
                    </span>
                  </p>
                  <p className="mt-2 text-xs text-slate-500 italic whitespace-pre-wrap wrap-anywhere">
                    “{snippet(reference.content)}”
                  </p>
                </div>
              )}

              <p className="text-sm text-slate-700 leading-relaxed mt-4 whitespace-pre-wrap wrap-anywhere">
                {note.content}
              </p>

              {onCorrect && (
                <div className="pt-4 mt-4 border-t border-slate-100 flex justify-end">
                  <Button variant="outline" size="sm" onClick={() => onCorrect(note)}>
                    <MessageSquare size={14} /> Buat Koreksi
                  </Button>
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
