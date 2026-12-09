import { Clock, FileText, Link2, MessageSquare } from 'lucide-react';
import { formatDateTime } from '../../lib/format';
import type { LecturerNote } from '../../lib/lecturerNotesApi';
import { cn } from '../../lib/utils';

interface CatatanTimelineProps {
  notes: LecturerNote[];
  canWrite?: boolean;
  onCorrect?: (note: LecturerNote) => void;
}

function noteType(note: LecturerNote): string {
  if (note.correctsNoteId) return 'Koreksi';
  if (note.scheduleId) return 'Sesi Bimbingan';
  if (note.revisionId) return 'Umpan Balik Berkas';
  return 'Catatan';
}

function shortId(id: string): string {
  return id.slice(-4).toUpperCase();
}

export function CatatanTimeline({
  notes,
  canWrite = false,
  onCorrect,
}: CatatanTimelineProps) {
  const sortedNotes = [...notes].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  const notesById = new Map(sortedNotes.map((note) => [note.id, note]));

  if (sortedNotes.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <MessageSquare className="mx-auto mb-3 text-slate-400" size={28} />
        <p className="text-sm font-semibold text-slate-700">Belum ada catatan</p>
        <p className="text-xs text-slate-500 mt-1">
          Catatan dosen akan muncul di sini setelah disimpan.
        </p>
      </div>
    );
  }

  return (
    <div className="relative pl-8 space-y-6">
      <div
        className="absolute left-[11px] top-4 bottom-6 w-0.5 bg-slate-200"
        aria-hidden="true"
      />

      {sortedNotes.map((note, index) => {
        const type = noteType(note);
        const reference = note.correctsNoteId
          ? note.correctsNote ?? notesById.get(note.correctsNoteId)
          : undefined;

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
                    #{shortId(note.id)}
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
                <div className="my-4 p-3 rounded-xl bg-slate-50 border border-slate-100 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2 text-slate-600">
                    <Link2 size={16} className="text-primary" />
                    <span>
                      Merujuk Catatan <strong>#{shortId(reference.id)}</strong> (
                      {formatDateTime(reference.createdAt)})
                    </span>
                  </div>
                  <span className="text-primary font-semibold text-xs flex items-center gap-1">
                    Koreksi <FileText size={12} />
                  </span>
                </div>
              )}

              <p className="text-sm text-slate-700 leading-relaxed mt-4 whitespace-pre-wrap">
                {note.content}
              </p>

              {canWrite && onCorrect && (
                <div className="pt-4 mt-4 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    onClick={() => onCorrect(note)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"
                  >
                    <MessageSquare size={14} /> Buat Koreksi
                  </button>
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
