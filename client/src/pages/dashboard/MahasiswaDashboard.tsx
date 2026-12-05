import { Calendar, CheckCircle2, FileText, MessageSquare, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/useAuth';
import { formatDate, formatDateTime, formatFileSize } from '../../lib/format';
import { PROGRESS_STEPS } from '../../lib/labels';
import {
  DEMO_NOTES,
  DEMO_REVISIONS,
  DEMO_SCHEDULES,
  DEMO_THESIS,
  DEMO_USERS,
} from '../../mocks/demoData';

const COMPLETED_SESSIONS = DEMO_SCHEDULES.filter((schedule) => schedule.status === 'COMPLETED');
const UPCOMING_SCHEDULES = DEMO_SCHEDULES.filter(
  (schedule) => schedule.status === 'CONFIRMED' || schedule.status === 'PENDING',
).sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
const NEXT_SCHEDULE = UPCOMING_SCHEDULES[0] ?? null;
const LATEST_REVISION = [...DEMO_REVISIONS].sort(
  (a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime(),
)[0];
const LATEST_NOTE = [...DEMO_NOTES].sort(
  (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
)[0];
const SUPERVISOR = DEMO_THESIS.supervisorId
  ? DEMO_USERS.find((item) => item.id === DEMO_THESIS.supervisorId)
  : undefined;
const CURRENT_STAGE_LABEL =
  PROGRESS_STEPS.find((step) => step.key === DEMO_THESIS.currentStage)?.label ??
  DEMO_THESIS.currentStage;

export function MahasiswaDashboard() {
  const { user } = useAuth();

  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            <span className="text-xs font-bold tracking-wider uppercase text-primary">Ringkasan Akademik</span>
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
            Selamat datang, {user?.name ?? 'Mahasiswa'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">{DEMO_THESIS.title}</p>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="relative w-full md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Cari berkas revisi..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
          <Link to="/app/jadwal">
            <Button className="rounded-full whitespace-nowrap">
              <Calendar size={16} /> Ajukan Jadwal
            </Button>
          </Link>
        </div>
      </header>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-4">
            <span className="text-sm font-semibold text-slate-500">Status Skripsi</span>
            <CheckCircle2 size={20} className="text-emerald-500" />
          </div>
          <div>
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight">{CURRENT_STAGE_LABEL}</h3>
            <p className="text-sm text-slate-400 mt-1">Skripsi Aktif</p>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100 flex justify-between text-xs">
            <span className="text-slate-500">Tahap Saat Ini</span>
            <span className="font-semibold text-primary">{CURRENT_STAGE_LABEL}</span>
          </div>
        </div>

        <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-4">
            <span className="text-sm font-semibold text-slate-500">Total Bimbingan</span>
            <Calendar size={20} className="text-primary" />
          </div>
          <div>
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight">
              {DEMO_SCHEDULES.length} Sesi
            </h3>
            <p className="text-sm text-slate-400 mt-1">
              {COMPLETED_SESSIONS.length} Selesai • {UPCOMING_SCHEDULES.length} Terjadwal
            </p>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100 flex justify-between text-xs">
            <span className="text-slate-500">Sesi Terakhir</span>
            <span className="font-semibold text-slate-700">
              {COMPLETED_SESSIONS.length > 0
                ? formatDate(COMPLETED_SESSIONS[COMPLETED_SESSIONS.length - 1].scheduledAt)
                : 'Belum ada'}
            </span>
          </div>
        </div>

        <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-4">
            <span className="text-sm font-semibold text-slate-500">Versi Berkas</span>
            <FileText size={20} className="text-primary" />
          </div>
          <div>
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight">
              {LATEST_REVISION ? `Versi ${LATEST_REVISION.versionNumber}` : 'Belum ada'}
            </h3>
            <p className="text-sm text-slate-400 mt-1 truncate">
              {LATEST_REVISION?.originalFileName ?? 'Belum ada berkas'}
            </p>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100 flex justify-between text-xs">
            <span className="text-slate-500">Ukuran</span>
            <span className="font-semibold text-slate-700">
              {LATEST_REVISION ? formatFileSize(LATEST_REVISION.fileSizeBytes) : '—'}
            </span>
          </div>
        </div>

        <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-4">
            <span className="text-sm font-semibold text-slate-500">Catatan Dosen</span>
            <MessageSquare size={20} className="text-amber-500" />
          </div>
          <div>
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight">
              {DEMO_NOTES.length} Catatan
            </h3>
            <p className="text-sm text-slate-400 mt-1 truncate">
              {LATEST_NOTE?.content ?? 'Belum ada catatan'}
            </p>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100 flex justify-between text-xs">
            <span className="text-slate-500">Terakhir</span>
            <span className="font-semibold text-slate-700">
              {LATEST_NOTE ? formatDate(LATEST_NOTE.createdAt) : '—'}
            </span>
          </div>
        </div>
      </section>

      {NEXT_SCHEDULE && (
        <section className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-5 rounded-2xl bg-primary/5 border border-primary/10">
          <p className="text-sm text-slate-700 flex-1">
            Sesi bimbingan berikutnya dijadwalkan pada{' '}
            <strong className="font-semibold text-slate-900">
              {formatDateTime(NEXT_SCHEDULE.scheduledAt)} WIB
            </strong>{' '}
            di {NEXT_SCHEDULE.locationOrLink ?? 'lokasi menyusul'}.
          </p>
          <Link
            to="/app/jadwal"
            className="font-semibold text-primary hover:text-primary-hover flex items-center gap-1 text-sm whitespace-nowrap transition-colors"
          >
            Lihat Detail
          </Link>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 flex flex-col gap-8">
          <div className="p-6 sm:p-8 rounded-3xl bg-white border border-slate-200 shadow-sm">
            <div className="flex justify-between items-center pb-5 border-b border-slate-100 mb-5">
              <h3 className="font-bold text-slate-900 text-lg">Jadwal Bimbingan Terdekat</h3>
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                {NEXT_SCHEDULE ? 'Terkonfirmasi' : 'Belum ada'}
              </span>
            </div>

            {NEXT_SCHEDULE ? (
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <p className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Calendar size={18} className="text-primary" />
                    {formatDateTime(NEXT_SCHEDULE.scheduledAt)} WIB
                  </p>
                  <p className="text-sm text-slate-600 mt-2 font-medium">
                    {NEXT_SCHEDULE.locationOrLink ?? 'Lokasi menyusul'}
                  </p>
                  <p className="text-sm text-slate-500 mt-1">Agenda: {NEXT_SCHEDULE.topic}</p>
                </div>
                <Link to="/app/jadwal">
                  <Button className="whitespace-nowrap">Lihat Jadwal</Button>
                </Link>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Belum ada jadwal bimbingan berikutnya.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col gap-8">
          <div className="p-6 sm:p-8 rounded-3xl bg-white border border-slate-200 shadow-sm">
            <div className="flex justify-between items-center pb-5 border-b border-slate-100 mb-5">
              <h3 className="font-bold text-slate-900 text-lg">Dosen Pembimbing</h3>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
            </div>
            <div className="flex items-center gap-4 mb-6">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-primary to-[#237a5e] text-white flex items-center justify-center font-bold text-lg shadow-sm">
                {SUPERVISOR?.name
                  .split(' ')
                  .filter((part) => /^[A-Z]/.test(part))
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join('') ?? '—'}
              </div>
              <div>
                <h4 className="font-bold text-slate-900 text-base">
                  {DEMO_THESIS.supervisorName ?? 'Belum ditetapkan'}
                </h4>
                <p className="text-sm text-slate-500 mt-0.5">
                  {SUPERVISOR?.identityNumber ?? 'Pembimbing belum tersedia'}
                </p>
              </div>
            </div>
            <Link to="/app/catatan">
              <Button variant="secondary" className="w-full">
                <MessageSquare size={16} /> Lihat Catatan Dosen
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
