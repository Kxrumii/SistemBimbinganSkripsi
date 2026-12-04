import { Calendar, Plus, Search, Send, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, Textarea } from '../../components/ui/FormField';
import { StatusBadge, type StatusTone } from '../../components/ui/StatusBadge';
import { formatDate } from '../../lib/format';
import { SUBMISSION_STATUS_LABEL } from '../../lib/labels';
import {
  DEMO_THESIS,
  DEMO_TITLE_SUBMISSIONS,
  DEMO_USERS,
  DEMO_IDS,
} from '../../mocks/demoData';
import type { TitleSubmissionStatus } from '../../types';

const MY_SUBMISSIONS = DEMO_TITLE_SUBMISSIONS.filter(
  (submission) => submission.studentId === DEMO_IDS.users.mhs1,
).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

const ACTIVE_SUBMISSION = MY_SUBMISSIONS.find((submission) => submission.status === 'APPROVED');
const SUPERVISOR = DEMO_THESIS.supervisorId
  ? DEMO_USERS.find((item) => item.id === DEMO_THESIS.supervisorId)
  : undefined;

const STATUS_TONE: Record<TitleSubmissionStatus, StatusTone> = {
  DRAFT: 'neutral',
  SUBMITTED: 'info',
  UNDER_REVIEW: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  WITHDRAWN: 'neutral',
};

export function MahasiswaJudulView() {
  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            <span className="text-xs font-bold tracking-wider uppercase text-primary">Manajemen Judul</span>
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Pengajuan Judul Skripsi</h1>
          <p className="text-sm text-slate-500 mt-1">
            Kelola usulan judul Anda. Seluruh riwayat tersimpan permanen (Append-Only).
          </p>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="relative w-full md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Cari riwayat..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
          <Button className="rounded-full whitespace-nowrap">
            <Plus size={16} /> Ajukan Baru
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 flex flex-col gap-8">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <StatusBadge
                  label={ACTIVE_SUBMISSION ? SUBMISSION_STATUS_LABEL[ACTIVE_SUBMISSION.status] : 'Belum ada'}
                  tone={ACTIVE_SUBMISSION ? STATUS_TONE[ACTIVE_SUBMISSION.status] : 'neutral'}
                />
                <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
                  {DEMO_THESIS.id.slice(-4)}
                </span>
              </div>
              {ACTIVE_SUBMISSION?.updatedAt && (
                <span className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Calendar size={14} className="text-primary" />
                  Diputuskan {formatDate(ACTIVE_SUBMISSION.updatedAt)}
                </span>
              )}
            </div>

            <div className="mt-6">
              <h2 className="text-2xl font-bold text-slate-900 leading-snug">{DEMO_THESIS.title}</h2>
              <p className="text-sm text-slate-600 mt-4 leading-relaxed">
                {ACTIVE_SUBMISSION?.abstract ?? 'Abstrak belum diisi.'}
              </p>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <Calendar size={16} className="text-primary" />
                <span>
                  Diajukan{' '}
                  <strong className="text-slate-800">
                    {ACTIVE_SUBMISSION?.submittedAt ? formatDate(ACTIVE_SUBMISSION.submittedAt) : '—'}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-primary font-semibold">
                <ShieldCheck size={16} /> Terverifikasi Prodi
              </div>
            </div>
          </Card>

          <Card title="Riwayat Pengajuan" description="Semua usulan tersimpan permanen dalam rantai riwayat.">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                    <th className="py-4 px-6 font-semibold">Tanggal</th>
                    <th className="py-4 px-6 font-semibold w-1/2">Judul</th>
                    <th className="py-4 px-6 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                  {MY_SUBMISSIONS.map((submission) => (
                    <tr key={submission.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-5 px-6 align-top whitespace-nowrap text-slate-600">
                        {formatDate(submission.submittedAt ?? submission.createdAt)}
                      </td>
                      <td className="py-5 px-6 align-top">
                        <div className="font-semibold text-slate-800 leading-relaxed">{submission.title}</div>
                      </td>
                      <td className="py-5 px-6 align-top whitespace-nowrap">
                        <StatusBadge
                          label={SUBMISSION_STATUS_LABEL[submission.status]}
                          tone={STATUS_TONE[submission.status]}
                        />
                      </td>
                    </tr>
                  ))}
                  {MY_SUBMISSIONS.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-8 px-6 text-center text-sm text-slate-500">
                        Belum ada pengajuan judul.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-4 flex flex-col gap-8">
          <Card title="Dosen Pembimbing">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-primary text-white text-lg flex items-center justify-center font-bold shadow-sm">
                {SUPERVISOR?.name
                  .split(' ')
                  .filter((part) => /^[A-Z]/.test(part))
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join('') ?? '—'}
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900">
                  {DEMO_THESIS.supervisorName ?? 'Belum ditetapkan'}
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {SUPERVISOR?.identityNumber ?? 'Pembimbing belum tersedia'}
                </p>
              </div>
            </div>

            <div className="mt-5 p-4 rounded-2xl bg-slate-50 border border-slate-100 text-sm text-slate-600">
              Pembimbing aktif ditetapkan oleh admin program studi berdasarkan pengajuan yang disetujui.
            </div>
          </Card>

          <Card title="Ajukan Judul Baru">
            <p className="text-xs text-slate-500 mb-5 leading-relaxed">
              Ajukan usulan baru setelah judul sebelumnya ditolak atau ditarik. Pengajuan yang sedang aktif tidak
              dapat digandakan.
            </p>

            <form className="space-y-4" onSubmit={(event) => event.preventDefault()}>
              <Input label="Judul Usulan" required placeholder="Masukkan judul baru..." />
              <Textarea
                label="Abstrak"
                hint="Opsional"
                rows={4}
                placeholder="Tuliskan ringkasan atau abstrak singkat..."
              />

              <div className="p-3 bg-blue-50 text-blue-800 rounded-xl text-xs flex items-start gap-2">
                <ShieldCheck size={16} className="shrink-0 mt-0.5" />
                <p>
                  <strong>Audit Immutable:</strong> Usulan tercatat sebagai draft tanpa menghapus versi sebelumnya.
                </p>
              </div>

              <Button type="submit" className="w-full">
                <Send size={16} /> Kirim Usulan
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
