import { 
  Calendar, Search, Bell, Plus, CheckCircle2, AlertCircle, 
  MapPin, User, Video, Send, Filter 
} from 'lucide-react';
import { cn } from '../lib/utils';

export function JadwalBimbinganPage() {
  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto">
      {/* ================= HEADER ================= */}
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            <span className="text-xs font-bold tracking-wider uppercase text-primary">Penjadwalan & Anti-Bentrok</span>
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Jadwal Bimbingan</h1>
          <p className="text-sm text-slate-500 mt-1">
            Kelola sesi konsultasi Anda, konfirmasi usulan dosen, atau ajukan waktu baru.
          </p>
        </div>
        
        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="relative w-full md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input 
              type="text" 
              placeholder="Cari agenda atau dosen..." 
              className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
         
          <button className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-primary hover:bg-primary-hover text-white text-sm font-semibold shadow-sm transition-all whitespace-nowrap">
            <Plus size={16} /> Ajukan Jadwal
          </button>
        </div>
      </header>

      {/* ================= FILTER BAR ================= */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        <button className="px-4 py-2 rounded-full bg-primary text-white text-sm font-medium shadow-sm whitespace-nowrap">
          Semua Jadwal (8)
        </button>
        <button className="px-4 py-2 rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-medium transition whitespace-nowrap">
          Menunggu Konfirmasi (1)
        </button>
        <button className="px-4 py-2 rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-medium transition whitespace-nowrap">
          Terkonfirmasi (2)
        </button>
        <button className="px-4 py-2 rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-medium transition whitespace-nowrap">
          Selesai (4)
        </button>
      </div>

      {/* ================= MAIN GRID ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* ================= LEFT COLUMN (Daftar Jadwal) ================= */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          
          {/* Card 1: Terkonfirmasi */}
          <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold">
                <Calendar size={14} className="text-primary" />
                27 NOV 2026 • 10:00 - 10:45 WIB
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-200">
                <CheckCircle2 size={14} /> Terkonfirmasi
              </span>
            </div>
            
            <div className="mt-5">
              <h3 className="text-lg font-bold text-slate-900 leading-snug">
                Review Bab III — Perancangan Skema Database & ERD
              </h3>
              <div className="flex flex-wrap items-center gap-4 mt-3 text-sm text-slate-500">
                <span className="flex items-center gap-1.5">
                  <MapPin size={16} className="text-slate-400" /> Ruang Dosen TI Lt. 3
                </span>
                <span className="flex items-center gap-1.5 font-medium text-slate-700">
                  <User size={16} className="text-slate-400" /> Dr. Hendra Wijaya, M.Kom.
                </span>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
              <button className="px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900 rounded-xl transition-colors">
                Batalkan
              </button>
              <button className="px-5 py-2 text-sm font-semibold text-white bg-primary hover:bg-primary-hover rounded-xl shadow-sm transition-all">
                Tandai Selesai
              </button>
            </div>
          </section>

          {/* Card 2: Usulan Waktu Baru (Reschedule) */}
          <section className="bg-white rounded-3xl border border-amber-200 p-6 sm:p-8 shadow-sm relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-amber-400"></div>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold">
                <Calendar size={14} className="text-amber-500" />
                30 NOV 2026 • 13:30 WIB
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-full border border-amber-200">
                <AlertCircle size={14} /> Usulan Waktu Baru
              </span>
            </div>
            
            <div className="mt-5">
              <h3 className="text-lg font-bold text-slate-900 leading-snug">
                Validasi API Endpoint & RBAC
              </h3>
              
              <div className="mt-3 p-4 bg-amber-50 rounded-2xl border border-amber-100 flex items-start gap-3">
                <AlertCircle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                <div className="text-sm text-amber-800 leading-relaxed">
                  <strong className="font-semibold block mb-1">Catatan Dosen:</strong>
                  "Dosen mengusulkan pergeseran dari 09:00 ke 13:30 WIB karena rapat jurusan."
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 mt-4 text-sm text-slate-500">
                <span className="flex items-center gap-1.5">
                  <MapPin size={16} className="text-slate-400" /> Lab Rekayasa Perangkat Lunak
                </span>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
              <button className="px-4 py-2 text-sm font-semibold text-slate-600 border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors">
                Ajukan Waktu Lain
              </button>
              <button className="px-5 py-2 text-sm font-semibold text-white bg-primary hover:bg-primary-hover rounded-xl shadow-sm transition-all">
                Terima Usulan Waktu
              </button>
            </div>
          </section>

          {/* Card 3: Selesai */}
          <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm opacity-80">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-xs font-bold">
                <Calendar size={14} className="text-slate-400" />
                18 NOV 2026 • 14:00 WIB
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-full">
                Selesai
              </span>
            </div>
            
            <div className="mt-5">
              <h3 className="text-lg font-bold text-slate-700 leading-snug">
                Revisi Bab II & Tinjauan Pustaka
              </h3>
              <p className="text-sm text-slate-500 mt-2">
                Sesi bimbingan 45 menit terlaksana. Catatan revisi telah diarsipkan pada log audit.
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Ruang TI 302</span>
              <button className="text-sm font-semibold text-primary hover:text-primary-hover transition-colors">
                Lihat Catatan Sesi →
              </button>
            </div>
          </section>
        </div>

        {/* ================= RIGHT COLUMN (Form Pengajuan) ================= */}
        <div className="lg:col-span-4 sticky top-8">
          <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
            <div className="pb-4 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900">Ajukan Sesi Baru</h3>
              <p className="text-xs text-slate-500 mt-1">Sistem akan memvalidasi bentrok dengan jadwal dosen.</p>
            </div>

            <form className="mt-5 space-y-5" onSubmit={(e) => e.preventDefault()}>
              
              {/* Tanggal */}
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700">Tanggal Bimbingan</label>
                <input 
                  type="date" 
                  defaultValue="2026-11-27"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 focus:ring-2 focus:ring-primary/20 outline-none transition-all bg-slate-50 focus:bg-white" 
                />
              </div>

              {/* Slot Waktu */}
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 flex justify-between">
                  Slot Waktu Tersedia
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button className="py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-medium transition-colors">09:00 WIB</button>
                  
                  {/* Slot Aktif */}
                  <button className="py-2.5 rounded-xl bg-primary text-white text-sm font-bold shadow-sm flex items-center justify-center gap-1.5">
                    10:00 WIB <CheckCircle2 size={16} className="text-emerald-300" />
                  </button>
                  
                  {/* Slot Bentrok */}
                  <button disabled className="col-span-2 py-2.5 rounded-xl border border-slate-100 bg-slate-50 text-slate-400 text-sm font-normal flex items-center justify-center gap-1.5 cursor-not-allowed">
                    11:00 WIB — Bentrok Agenda Dosen
                  </button>

                  <button className="py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-medium transition-colors">13:30 WIB</button>
                  <button className="py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-medium transition-colors">15:00 WIB</button>
                </div>
              </div>

              {/* Metode */}
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700">Metode Konsultasi</label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                  <button className="py-2 rounded-lg bg-white text-primary text-sm font-bold shadow-sm transition-all flex items-center justify-center gap-2">
                    <MapPin size={16} /> Tatap Muka
                  </button>
                  <button className="py-2 rounded-lg text-slate-500 hover:text-slate-800 text-sm font-medium transition-all flex items-center justify-center gap-2">
                    <Video size={16} /> Online
                  </button>
                </div>
              </div>

              {/* Topik */}
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700">Topik / Agenda</label>
                <textarea 
                  rows={3} 
                  placeholder="Pembahasan revisi ERD dan use case..."
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 focus:ring-2 focus:ring-primary/20 outline-none transition-all bg-slate-50 focus:bg-white resize-none"
                ></textarea>
              </div>

              {/* Info Banner */}
              <div className="p-3 bg-emerald-50 text-emerald-800 rounded-xl text-xs flex items-start gap-2 border border-emerald-100">
                <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                <p><strong>Slot 10:00 WIB</strong> tersedia dan bebas bentrok pada kalender Dr. Hendra Wijaya.</p>
              </div>

              {/* Submit */}
              <button type="submit" className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-primary hover:bg-primary-hover text-white text-sm font-bold shadow-sm transition-all">
                <Send size={16} /> Kirim Pengajuan
              </button>
            </form>
          </section>
        </div>

      </div>
    </div>
  );
}