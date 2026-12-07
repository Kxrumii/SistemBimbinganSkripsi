import { ArrowLeft, Printer } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { buttonClassName } from '../../lib/buttonStyles';
import { ErrorState } from '../../components/ui/ErrorState';
import { LoadingState } from '../../components/ui/LoadingState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useApiData } from '../../hooks/useApiData';
import { formatDate, formatDateTime } from '../../lib/format';
import { PROGRESS_STEPS, THESIS_STATUS_LABEL } from '../../lib/labels';
import { fetchGuidanceCard } from '../../lib/monitoringApi';

function stageLabel(key: string): string {
  return PROGRESS_STEPS.find((step) => step.key === key)?.label ?? key;
}

/**
 * Kartu bimbingan yang dapat dicetak (CLR-010, juknis C.6.a dan D.4).
 * Rekap sesi COMPLETED dari sistem; kolom "Paraf" diisi tangan oleh pembimbing.
 * Bukan dokumen resmi pengganti kartu konsultasi jurusan.
 */
export function GuidanceCardPage() {
  const { thesisId = '' } = useParams();
  const { data: card, error, loading, reload } = useApiData(() => fetchGuidanceCard(thesisId), [thesisId]);

  if (loading) return <LoadingState label="Memuat kartu bimbingan..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!card) return null;

  const { summary } = card;
  const identity: [string, string][] = [
    ['Nama mahasiswa', card.student.name],
    ['NIM', card.student.identityNumber ?? '-'],
    ['Judul skripsi', card.thesis.title],
    [
      card.supervisor && !card.supervisor.isActive ? 'Pembimbing terakhir' : 'Pembimbing',
      card.supervisor
        ? `${card.supervisor.name}${card.supervisor.identityNumber ? ` (${card.supervisor.identityNumber})` : ''}`
        : 'Belum ditetapkan',
    ],
    ['Status / tahap', `${THESIS_STATUS_LABEL[card.thesis.status]} Â· ${stageLabel(card.thesis.currentStage)}`],
  ];

  return (
    <div className="flex flex-col gap-4 sm:gap-6 max-w-5xl mx-auto print:max-w-none">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to="/app/progres" className={buttonClassName('outline', 'sm')}>
          <ArrowLeft size={14} /> Kembali ke Monitoring Progres
        </Link>
        <Button size="sm" onClick={() => window.print()}>
          <Printer size={14} /> Cetak Kartu
        </Button>
      </div>

      <article className="flex flex-col gap-4 sm:gap-6 text-slate-900 print:text-black print:gap-4!">
        <header className="text-center border-b border-slate-300 pb-4">
          <h1 className="text-xl font-bold tracking-wide uppercase">Kartu Bimbingan Skripsi</h1>
          <p className="text-xs text-slate-500 mt-1">
            Rekap dari Sistem Bimbingan Skripsi. Bukan pengganti kartu konsultasi resmi program studi.
          </p>
        </header>

        <dl className="grid grid-cols-[11rem_1fr] gap-x-4 gap-y-1.5 text-sm">
          {identity.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-slate-500">{label}</dt>
              <dd className="font-medium">{value}</dd>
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

        <table className="w-full border-collapse text-sm">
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
                    {session.notes.map((note) => (
                      <p key={note.id} className="text-xs text-slate-600 mt-1 whitespace-pre-line">
                        {note.author.name}: {note.content}
                      </p>
                    ))}
                    {session.completedBy && session.completedAt && (
                      <p className="text-[11px] text-slate-400 mt-1">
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
          </div>
        </footer>
      </article>
    </div>
  );
}

