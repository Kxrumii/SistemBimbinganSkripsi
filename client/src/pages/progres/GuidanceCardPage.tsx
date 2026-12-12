import { ArrowLeft, Printer } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { buttonClassName } from '../../lib/buttonStyles';
import { ErrorState } from '../../components/ui/ErrorState';
import { PageContainer } from '../../components/ui/PageContainer';
import { ListSkeleton } from '../../components/ui/Skeleton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useApiData } from '../../hooks/useApiData';
import { formatDate, formatDateTime } from '../../lib/format';
import { stageLabel, THESIS_STATUS_LABEL } from '../../lib/labels';
import { fetchGuidanceCard, type GuidanceCardNote } from '../../lib/monitoringApi';
import { cn } from '../../lib/utils';

/** Kembali ke halaman asal bila dibuka dari dalam aplikasi; selain itu ke Progres. */
function BackButton() {
  const location = useLocation();
  const navigate = useNavigate();
  if (location.key !== 'default') {
    return (
      <Button variant="outline" size="sm" onClick={() => navigate(-1)}>
        <ArrowLeft size={14} aria-hidden="true" /> Kembali
      </Button>
    );
  }
  return (
    <Link to="/app/progres" className={buttonClassName('outline', 'sm')}>
      <ArrowLeft size={14} aria-hidden="true" /> Ke Progres
    </Link>
  );
}

/**
 * Kartu bimbingan yang dapat dicetak (CLR-010, juknis C.6.a dan D.4).
 * Rekap sesi COMPLETED dari sistem; kolom "Paraf" diisi tangan oleh pembimbing.
 * Bukan dokumen resmi pengganti kartu konsultasi jurusan.
 */
export function GuidanceCardPage() {
  const { thesisId = '' } = useParams();
  const { data: card, error, loading, reload } = useApiData(() => fetchGuidanceCard(thesisId), [thesisId]);

  if (error) {
    return (
      <PageContainer>
        <div className="print:hidden">
          <BackButton />
        </div>
        <ErrorState message={error} onRetry={reload} />
      </PageContainer>
    );
  }
  if (loading || !card) {
    return (
      <PageContainer>
        <ListSkeleton rows={5} label="Memuat kartu bimbingan..." />
      </PageContainer>
    );
  }

  const { summary } = card;
  const correctedIds = new Set(
    card.sessions.flatMap((session) => session.notes.map((note) => note.correctsNoteId)).filter((id): id is string => id !== null),
  );
  const identity: [string, string][] = [
    ['Nama mahasiswa', card.student.name],
    ['NIM', card.student.identityNumber ?? '-'],
    ['Judul skripsi', card.thesis.title],
    [
      card.supervisor && !card.supervisor.isActive ? 'Pembimbing terakhir' : 'Pembimbing',
      card.supervisor
        ? `${card.supervisor.name}${card.supervisor.identityNumber ? ` (NIP ${card.supervisor.identityNumber})` : ''}`
        : 'Belum ditetapkan',
    ],
    [
      'Status / tahap',
      card.thesis.status === 'COMPLETED' && card.thesis.currentStage === 'COMPLETED'
        ? 'Selesai'
        : `${THESIS_STATUS_LABEL[card.thesis.status]} · ${stageLabel(card.thesis.currentStage)}`,
    ],
  ];

  return (
    <PageContainer className="max-w-5xl print:max-w-none">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <BackButton />
        <Button size="sm" onClick={() => window.print()}>
          <Printer size={14} aria-hidden="true" /> Cetak Kartu
        </Button>
      </div>

      <article className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-card sm:gap-6 sm:p-8 print:gap-4! print:border-0 print:p-0 print:text-black print:shadow-none">
        <header className="text-center border-b border-slate-300 pb-4">
          <h1 className="text-xl font-bold tracking-wide uppercase">Kartu Bimbingan Skripsi</h1>
          <p className="text-xs text-slate-500 mt-1">
            Rekap dari Sistem Bimbingan Skripsi. Bukan pengganti kartu konsultasi resmi program studi.
          </p>
        </header>

        <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-[11rem_1fr] sm:gap-y-1.5 print:grid-cols-[11rem_1fr]">
          {identity.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="mt-2 text-xs text-slate-500 first:mt-0 sm:mt-0 sm:text-sm print:mt-0 print:text-sm">{label}</dt>
              <dd className="break-words font-medium">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span>
            Sesi bimbingan selesai: <strong>{summary.completed}</strong> dari minimal {summary.minimum} sesi
          </span>
          <StatusBadge
            label={summary.fulfilled ? 'Minimal sesi terpenuhi' : 'Minimal sesi belum terpenuhi'}
            tone={summary.fulfilled ? 'success' : 'warning'}
          />
        </div>

        {card.truncated && (
          <p className="text-xs text-amber-700">
            Kartu hanya memuat {card.sessions.length} sesi pertama dari {summary.completed} sesi selesai.
          </p>
        )}

        {/* Mobile: kartu sesi. Cetak dan desktop: tabel dengan kolom paraf. */}
        <ol className="flex flex-col gap-3 md:hidden print:hidden">
          {card.sessions.length === 0 ? (
            <li className="rounded-xl border border-slate-200 p-4 text-center text-sm text-slate-500">
              Belum ada sesi bimbingan yang selesai.
            </li>
          ) : (
            card.sessions.map((session) => (
              <li key={session.id} className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs font-semibold text-slate-500">
                  Sesi {session.number} · {formatDate(session.scheduledAt)}
                </p>
                <p className="mt-1 font-semibold text-slate-900">{session.topic}</p>
                {session.locationOrLink && (
                  <p className="mt-1 break-words text-sm text-slate-600">{session.locationOrLink}</p>
                )}
                <SessionNotes notes={session.notes} corrected={correctedIds} className="mt-2 text-sm" />
                {session.completedBy && session.completedAt && (
                  <p className="mt-2 text-xs text-slate-500">
                    Ditandai selesai oleh {session.completedBy.name}, {formatDateTime(session.completedAt)} WIB
                  </p>
                )}
              </li>
            ))
          )}
        </ol>

        <table className="hidden w-full border-collapse text-sm md:table print:table">
          <thead>
            <tr className="bg-slate-50 print:bg-transparent">
              <th className="border border-slate-300 px-2 py-2 w-10">No</th>
              <th className="border border-slate-300 px-2 py-2 w-32 text-left">Tanggal</th>
              <th className="border border-slate-300 px-2 py-2 text-left">Topik dan catatan pembimbing</th>
              <th className="border border-slate-300 px-2 py-2 w-36 text-left">Lokasi</th>
              <th className="border border-slate-300 px-2 py-2 w-28">Paraf</th>
            </tr>
          </thead>
          <tbody>
            {card.sessions.length === 0 ? (
              <tr>
                <td colSpan={5} className="border border-slate-300 px-2 py-6 text-center text-slate-500">
                  Belum ada sesi bimbingan yang selesai.
                </td>
              </tr>
            ) : (
              card.sessions.map((session) => (
                <tr key={session.id} className="align-top break-inside-avoid">
                  <td className="border border-slate-300 px-2 py-2 text-center">{session.number}</td>
                  <td className="border border-slate-300 px-2 py-2">{formatDate(session.scheduledAt)}</td>
                  <td className="border border-slate-300 px-2 py-2">
                    <p className="font-medium">{session.topic}</p>
                    <SessionNotes notes={session.notes} corrected={correctedIds} className="mt-1 text-xs" />
                    {session.completedBy && session.completedAt && (
                      <p className="text-xs text-slate-500 mt-1">
                        Ditandai selesai oleh {session.completedBy.name}, {formatDateTime(session.completedAt)} WIB
                      </p>
                    )}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 break-words">{session.locationOrLink ?? '-'}</td>
                  <td className="border border-slate-300 px-2 py-2" aria-label="Paraf pembimbing" />
                </tr>
              ))
            )}
          </tbody>
        </table>

        <footer className="flex flex-wrap justify-between gap-4 sm:gap-6 text-sm pt-4">
          <p className="text-xs text-slate-500 self-end">
            Dicetak dari Sistem Bimbingan Skripsi, {formatDateTime(card.generatedAt)} WIB
          </p>
          <div className="text-center min-w-56">
            <p>Pembimbing,</p>
            <div className="h-16" />
            <p className="font-medium border-t border-slate-400 pt-1">{card.supervisor?.name ?? '................................'}</p>
            {/* Seperti formulir jurusan: NIP di bawah nama penanda tangan. */}
            <p className="text-xs">NIP. {card.supervisor?.identityNumber ?? '................................'}</p>
          </div>
        </footer>
      </article>
    </PageContainer>
  );
}

/**
 * Catatan pembimbing pada satu sesi. Koreksi diberi label "Koreksi", dan catatan yang
 * sudah diralat (oleh koreksi di sesi mana pun pada kartu) dicoret agar kartu cetak tidak memuat instruksi yang tidak berlaku lagi.
 */
function SessionNotes({ notes, corrected, className }: { notes: GuidanceCardNote[]; corrected: Set<string>; className: string }) {
  return notes.map((note) => {
    const isCorrected = corrected.has(note.id);
    return (
      <p key={note.id} className={cn('whitespace-pre-line text-slate-600', className)}>
        {note.correctsNoteId && <span className="font-semibold text-amber-800 print:text-black">Koreksi · </span>}
        {note.author.name}:{' '}
        <span className={cn(isCorrected && 'text-slate-500 line-through decoration-slate-400')}>{note.content}</span>
        {isCorrected && <span className="text-slate-500"> (diralat)</span>}
      </p>
    );
  });
}
