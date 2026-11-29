import { 
  CheckCircle2, PlayCircle, Lock, FileText, Calendar, 
  MessageSquare, UploadCloud, Search, Filter, Download, 
  Activity, Clock, User
} from 'lucide-react';
import { cn } from '../lib/utils';

// Mock Data untuk Milestone
const MILESTONES = [
  { id: 1, title: 'Pengajuan Judul', date: '12 Okt 2026', status: 'done' },
  { id: 2, title: 'Penetapan Dosen', date: '13 Okt 2026', status: 'done' },
  { id: 3, title: 'Bab I & II', date: '10 Nov 2026', status: 'done' },
  { id: 4, title: 'Bab III', date: 'Sedang Berjalan', status: 'active', desc: 'Revisi v1.4' },
  { id: 5, title: 'Bab IV & V', date: 'Tahap Berikutnya', status: 'upcoming' },
  { id: 6, title: 'Sidang Akhir', date: 'Target Des 2026', status: 'upcoming' },
];

// Mock Data untuk Event Log
const EVENTS = [
  {
    id: 'EVT-08492',
    type: 'catatan',
    title: 'Catatan Koreksi #10 ditambahkan',
    author: 'Dr. Hendra Wijaya',
    date: '25 Nov 2026, 19:15 WIB',
    desc: 'Relasi pada entitas catatan_dosen sudah tepat menggunakan self-referencing foreign key. Tambahkan indeks komposit pada skripsi_id dan created_at untuk akselerasi query.',
    icon: MessageSquare,
    color: 'emerald'
  },
  {
    id: 'EVT-08488',
    type: 'revisi',
    title: 'Berkas Revisi v1.4 diunggah',
    author: 'Mahasiswa',
    date: '25 Nov 2026, 16:40 WIB',
    desc: 'Skripsi_Aldi_Bab3_Rev4.pdf (4.2 MiB). Menambahkan relasi tabel append-only pada ERD Bab III Metodologi serta melengkapi skema indexing audit trail.',
    icon: UploadCloud,
    color: 'blue'
  },
  {
    id: 'EVT-08471',
    type: 'jadwal',
    title: 'Jadwal Bimbingan Sesi #09 dikonfirmasi',
    author: 'Dr. Hendra Wijaya',
    date: '24 Nov 2026, 09:05 WIB',
    desc: 'Tatap Muka • Ruang Dosen TI Lt. 3. Agenda konsultasi: Pembahasan validasi Bab III (Perancangan Skema Database & ERD).',
    icon: Calendar,
    color: 'amber'
  },
  {
    id: 'EVT-08102',
    type: 'judul',
    title: 'Judul Skripsi v2 disetujui',
    author: 'Admin Prodi',
    date: '12 Okt 2026, 14:20 WIB',
    desc: 'Usulan judul skripsi v2 dinyatakan lolos verifikasi komite akademik. Pembimbing Utama resmi ditetapkan kepada Dr. Hendra Wijaya.',
    icon: CheckCircle2,
    color: 'primary'
  }
];

export function MonitoringProgresPage() {
  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto">
      
      {/* ================= HEADER ================= */}
      <header className="flex flex-col md:flex-row items-start md:items-end justify-between gap-6 pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            <span className="text-xs font-bold tracking-wider uppercase text-primary">Pelacakan Tahapan & Audit</span>
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Monitoring Progres</h1>
          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            Visualisasi milestone akademik dan log peristiwa otomatis yang tercatat secara atomik dari aktivitas pengajuan, jadwal, revisi, dan anotasi dosen.
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          {/* Role Switcher */}
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
            <button className="px-4 py-2 rounded-lg text-xs font-bold bg-white text-primary shadow-sm transition-all">
              Mahasiswa
            </button>
            <button className="px-4 py-2 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-800 transition-all">
              Dosen
            </button>
          </div>
          <button className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold shadow-sm hover:bg-slate-50 transition-colors">
            <Download size={16} /> Ekspor Laporan
          </button>
        </div>
      </header>

      {/* ================= MILESTONE STEPPER ================= */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-8">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Lini Masa Milestone Akademik</h2>
            <p className="text-sm text-slate-500 mt-1">Rencana studi komprehensif Ganjil 2026/2027</p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 text-primary border border-primary/20">
            <Activity size={14} className="animate-pulse" />
            <span className="text-xs font-bold">75% Berjalan</span>
          </div>
        </div>

        {/* Stepper Track */}
        <div className="relative pt-4 pb-2 overflow-x-auto">
          <div className="min-w-[700px] flex justify-between relative">
            {/* Garis Penghubung */}
            <div className="absolute top-6 left-8 right-8 h-1 bg-slate-100 -z-0 rounded-full">
              <div className="h-full bg-primary w-[60%] rounded-full"></div>
            </div>

            {/* Step Nodes */}
            {MILESTONES.map((step) => (
              <div key={step.id} className="flex flex-col items-center relative z-10 w-32 text-center">
                <div className={cn(
                  "w-12 h-12 rounded-full flex items-center justify-center border-4 border-white shadow-sm mb-4 transition-transform",
                  step.status === 'done' ? "bg-primary text-white" :
                  step.status === 'active' ? "bg-white text-primary border-primary ring-4 ring-primary/20" :
                  "bg-slate-50 text-slate-400 border-slate-200"
                )}>
                  {step.status === 'done' ? <CheckCircle2 size={20} /> :
                   step.status === 'active' ? <PlayCircle size={20} /> :
                   <Lock size={16} />}
                </div>
                <h3 className={cn(
                  "text-sm font-bold mb-1",
                  step.status === 'active' ? "text-primary" : "text-slate-800"
                )}>{step.title}</h3>
                <p className="text-xs text-slate-500">{step.date}</p>
                {step.desc && (
                  <span className="mt-2 text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                    {step.desc}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================= METRICS GRID ================= */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-4">
            <span className="text-sm font-semibold text-slate-500">Total Aktivitas</span>
            <FileText size={20} className="text-primary" />
          </div>
          <div>
            <h3 className="text-3xl font-bold text-slate-900">48 <span className="text-sm font-medium text-slate-400">Peristiwa</span></h3>
            <p className="text-xs text-primary font-semibold mt-1">100% Immutable Append-Only</p>
          </div>
        </div>
        
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-4">
            <span className="text-sm font-semibold text-slate-500">Sesi Bimbingan</span>
            <Calendar size={20} className="text-primary" />
          </div>
          <div>
            <h3 className="text-3xl font-bold text-slate-900">4 <span className="text-sm font-medium text-slate-400">Pertemuan</span></h3>
            <p className="text-xs text-slate-500 mt-1">1 Terkonfirmasi Berikutnya</p>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-4">
            <span className="text-sm font-semibold text-slate-500">Terakhir Diperbarui</span>
            <Clock size={20} className="text-amber-500" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-slate-900">25 Nov 2026</h3>
            <p className="text-xs text-slate-500 mt-1">Oleh: Dr. Hendra W. (Catatan #10)</p>
          </div>
        </div>
      </section>

      {/* ================= EVENT TIMELINE ================= */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm">
        
        {/* Filter Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-100 mb-8">
          <div className="flex flex-wrap items-center gap-2">
            <button className="px-4 py-2 rounded-full bg-primary text-white text-sm font-semibold shadow-sm">Semua</button>
            <button className="px-4 py-2 rounded-full bg-slate-50 text-slate-600 hover:bg-slate-100 text-sm font-medium transition">Judul</button>
            <button className="px-4 py-2 rounded-full bg-slate-50 text-slate-600 hover:bg-slate-100 text-sm font-medium transition">Jadwal</button>
            <button className="px-4 py-2 rounded-full bg-slate-50 text-slate-600 hover:bg-slate-100 text-sm font-medium transition">Revisi</button>
            <button className="px-4 py-2 rounded-full bg-slate-50 text-slate-600 hover:bg-slate-100 text-sm font-medium transition">Catatan</button>
          </div>
          
          <div className="flex items-center gap-3 w-full lg:w-auto">
            <div className="relative w-full lg:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input type="text" placeholder="Cari log peristiwa..." className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <select className="bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-full px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer">
              <option>30 Hari Terakhir</option>
              <option>Bulan Ini</option>
            </select>
          </div>
        </div>

        {/* Timeline List */}
        <div className="relative border-l-2 border-slate-100 ml-4 pl-8 space-y-8">
          {EVENTS.map((event, index) => {
            const Icon = event.icon;
            return (
              <div key={event.id} className="relative group">
                {/* Timeline Node Icon */}
                <div className={cn(
                  "absolute -left-[45px] top-0 w-8 h-8 rounded-full flex items-center justify-center border-4 border-white shadow-sm",
                  event.color === 'emerald' ? "bg-emerald-100 text-emerald-600" :
                  event.color === 'blue' ? "bg-blue-100 text-blue-600" :
                  event.color === 'amber' ? "bg-amber-100 text-amber-600" :
                  "bg-primary text-white"
                )}>
                  <Icon size={14} />
                </div>

                {/* Event Card */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 hover:shadow-md transition-shadow">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-3">
                    <div>
                      <h4 className="text-base font-bold text-slate-900 leading-tight">{event.title}</h4>
                      <p className="text-xs text-slate-500 mt-1 flex items-center gap-2">
                        <User size={12} /> {event.author}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-xs font-semibold text-slate-400 whitespace-nowrap">{event.date}</span>
                      <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md">ID: {event.id}</span>
                    </div>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
                    {event.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Integritas */}
        <div className="mt-8 pt-6 border-t border-slate-100 flex items-center justify-center sm:justify-start gap-2 text-slate-500">
          <CheckCircle2 size={16} className="text-primary shrink-0" />
          <p className="text-xs">
            <strong className="text-slate-700">Integritas Log:</strong> Semua peristiwa dicatat secara atomik dan tidak dapat diubah (Append-Only).
          </p>
        </div>

      </section>

    </div>
  );
}