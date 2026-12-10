import { CalendarClock, CornerDownRight, FileText, PenLine } from 'lucide-react';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { StatusBadge, type StatusTone } from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../lib/format';
import type { LecturerNote } from '../../lib/lecturerNotesApi';
import { cn } from '../../lib/utils';

interface CatatanTimelineProps {
  /** Sudah diurutkan server: terbaru lebih dulu. */
  notes: LecturerNote[];
  /** Tombol "Buat Koreksi" hanya tampil bila diisi (dosen pembimbing, skripsi aktif). */
  onCorrect?: (note: LecturerNote) => void;
  /**
   * Tandai catatan yang sudah dikoreksi oleh catatan lain di daftar ini. Hanya dipakai bila
   * daftar memuat seluruh catatan terkait (mis. dialog Catatan Sesi), bukan satu halaman riwayat.
   */
  markCorrected?: boolean;
}

function noteType(note: LecturerNote): { label: string; tone: StatusTone } {
  if (note.correctsNoteId) return { label: 'Koreksi', tone: 'warning' };
  if (note.scheduleId) return { label: 'Sesi bimbingan', tone: 'info' };
  if (note.revisionId) return { label: 'Umpan balik berkas', tone: 'success' };
  return { label: 'Catatan', tone: 'neutral' };
}

function snippet(content: string, max = 140): string {
  return content.length > max ? `${content.slice(0, max)}…` : content;
}

export function CatatanTimeline({ notes, onCorrect, markCorrected = false }: CatatanTimelineProps) {
  const corrected = markCorrected
    ? new Set(notes.map((note) => note.correctsNoteId).filter((id): id is string => id !== null))
    : new Set<string>();
  return (
    <ol className="relative space-y-3">
      {notes.map((note) => {
        const type = noteType(note);
        const reference = note.correctsNote;
        return (
          <li key={note.id}>
            <article
              className={cn(
                'rounded-2xl border bg-white p-4 sm:p-5',
                note.correctsNoteId ? 'border-amber-200' : 'border-slate-200',
              )}
            >
              <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <Avatar name={note.author.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-semibold text-slate-900">{note.author.name}</h3>
                  <p className="text-xs text-slate-500">
                    <time dateTime={note.createdAt}>{formatDateTime(note.createdAt)} WIB</time>
                  </p>
                </div>
                {corrected.has(note.id) && <StatusBadge tone="neutral" label="Sudah dikoreksi" />}
                <StatusBadge tone={type.tone} label={type.label} />
              </header>

              {(note.revision || note.schedule) && (
                <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600">
                  {note.revision && (
                    <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
                      <FileText size={14} className="shrink-0 text-primary" aria-hidden="true" />
                      <span className="truncate">
                        Versi {note.revision.versionNumber} · {note.revision.originalFileName}
                      </span>
                    </span>
                  )}
                  {note.schedule && (
                    <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
                      <CalendarClock size={14} className="shrink-0 text-primary" aria-hidden="true" />
                      <span className="truncate">
                        {note.schedule.topic} · {formatDateTime(note.schedule.scheduledAt)}
                      </span>
                    </span>
                  )}
                </div>
              )}

              {reference && (
                <blockquote className="mt-3 rounded-xl border-l-4 border-amber-300 bg-amber-50/60 px-3 py-2 text-sm">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                    <CornerDownRight size={14} aria-hidden="true" />
                    Mengoreksi catatan {formatDateTime(reference.createdAt)} WIB
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-slate-600">“{snippet(reference.content)}”</p>
                </blockquote>
              )}

              <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">{note.content}</p>

              {onCorrect && (
                <div className="mt-3 flex justify-end">
                  <Button variant="ghost" size="sm" onClick={() => onCorrect(note)}>
                    <PenLine size={14} aria-hidden="true" /> Buat Koreksi
                  </Button>
                </div>
              )}
            </article>
          </li>
        );
      })}
    </ol>
  );
}
