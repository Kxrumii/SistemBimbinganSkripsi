import { Calendar, Search, Bell, Plus, Filter, Zap, ArrowRight, MessageSquare, CheckCircle2 } from 'lucide-react';

export function DashboardPage() {
  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto">
      {/* ================= HEADER ================= */}
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            <span className="text-xs font-bold tracking-wider uppercase text-primary">Ringkasan Akademik</span>
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Selamat siang, Users</h1>
         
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
          <button className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-primary hover:bg-primary-hover text-white text-sm font-semibold shadow-sm transition-all whitespace-nowrap">
            <Plus size={16} /> Bimbingan
          </button>
        </div>
      </header>

      {/* ================= KPI CARDS ================= */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Card 1 */}
        <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-4">
            <span className="text-sm font-semibold text-slate-500">Status Skripsi</span>
            <CheckCircle2 size={20} className="text-emerald-500" />
          </div>
          <div>
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight">Bab III Disetujui</h3>
            <p className="text-sm text-slate-400 mt-1">Skripsi Aktif</p>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100 flex justify-between text-xs">
            <span className="text-slate-500">Kelayakan Ujian</span>
            <span className="font-semibold text-primary">Tahap Pengerjaan</span>
          </div>
        </div>

        {/* Card 2 */}
        <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-4">
            <span className="text-sm font-semibold text-slate-500">Total Bimbingan</span>
            <Calendar size={20} className="text-primary" />
          </div>
          <div>
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight">8 Sesi</h3>
            <p className="text-sm text-slate-400 mt-1">6 Selesai • 2 Terjadwal</p>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100 flex justify-between text-xs">
            <span className="text-slate-500">Syarat Min. Sidang</span>
            <span className="font-semibold text-slate-700">8 / 10 Sesi</span>
          </div>
        </div>

        {/* Card 3 */}
        <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-4">
            <span className="text-sm font-semibold text-slate-500">Versi Berkas</span>
            <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
          </div>
          <div>
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight">v1.4 (PDF)</h3>
            <p className="text-sm text-slate-400 mt-1 truncate">Bab III - Metodologi.pdf</p>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100 flex justify-between text-xs">
            <span className="text-slate-500">Ukuran</span>
            <span className="font-semibold text-slate-700">4.2 MB</span>
          </div>
        </div>

        {/* Card 4 */}
        <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-4">
            <span className="text-sm font-semibold text-slate-500">Catatan Dosen</span>
            <MessageSquare size={20} className="text-amber-500" />
          </div>
          <div>
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight">2 Catatan</h3>
            <p className="text-sm text-slate-400 mt-1">Perlu revisi diagram</p>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100 flex justify-between text-xs">
            <span className="text-slate-500">Status</span>
            <span className="font-semibold text-amber-600">Menunggu Revisi</span>
          </div>
        </div>
      </section>

      {/* ================= INSIGHTS BANNER ================= */}
      <section className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-5 rounded-2xl bg-primary/5 border border-primary/10">
        
        <p className="text-sm text-slate-700 flex-1">
          Sesi bimbingan tatap muka berikutnya dijadwalkan pada <strong className="font-semibold text-slate-900">Kamis, 28 Nov 2026 pukul 09:30 WIB</strong> di Ruang Dosen 204.
        </p>
        <button className="font-semibold text-primary hover:text-primary-hover flex items-center gap-1 text-sm whitespace-nowrap transition-colors">
          Lihat Detail <ArrowRight size={14} />
        </button>
      </section>

      {/* ================= BOTTOM SPLIT SECTION ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column (7/12) */}
        <div className="lg:col-span-7 flex flex-col gap-8">
          <div className="p-6 sm:p-8 rounded-3xl bg-white border border-slate-200 shadow-sm">
            <div className="flex justify-between items-center pb-5 border-b border-slate-100 mb-5">
              <h3 className="font-bold text-slate-900 text-lg">Jadwal Bimbingan Terdekat</h3>
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">Terkonfirmasi</span>
            </div>
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <p className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Calendar size={18} className="text-primary" /> Kamis, 28 Nov 2026 • 09:30 - 10:30 WIB
                </p>
                <p className="text-sm text-slate-600 mt-2 font-medium">Ruang Dosen 204, Gedung A (Hybrid)</p>
                <p className="text-sm text-slate-500 mt-1">Agenda: Evaluasi Diagram ERD & Alur Algoritma Bab III</p>
              </div>
              <button className="px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary-hover transition-colors whitespace-nowrap shadow-sm">
                Masuk Ruang
              </button>
            </div>
          </div>
        </div>

        {/* Right Column (5/12) */}
        <div className="lg:col-span-5 flex flex-col gap-8">
          <div className="p-6 sm:p-8 rounded-3xl bg-white border border-slate-200 shadow-sm">
            <div className="flex justify-between items-center pb-5 border-b border-slate-100 mb-5">
              <h3 className="font-bold text-slate-900 text-lg">Dosen Pembimbing</h3>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
            </div>
            <div className="flex items-center gap-4 mb-6">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-primary to-[#237a5e] text-white flex items-center justify-center font-bold text-lg shadow-sm">
                HW
              </div>
              <div>
                <h4 className="font-bold text-slate-900 text-base">Dr. Hendra Wijaya, M.Kom.</h4>
                <p className="text-sm text-slate-500 mt-0.5">NIP. 197804122003121002</p>
              </div>
            </div>
            <button className="w-full py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold transition-colors flex items-center justify-center gap-2">
              <MessageSquare size={16} /> Kirim Pesan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}