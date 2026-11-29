import { Calendar, Search, Plus, CheckCircle2, XCircle, ShieldCheck, Send, FileText, User } from 'lucide-react';

export function PengajuanJudulPage() {
  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto">
      {/* ================= HEADER ================= */}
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
          <button className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-primary hover:bg-primary-hover text-white text-sm font-semibold shadow-sm transition-all whitespace-nowrap">
            <Plus size={16} /> Ajukan Baru
          </button>
        </div>
      </header>

      {/* ================= MAIN GRID ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* ================= LEFT COLUMN (8/12) ================= */}
        <div className="lg:col-span-8 flex flex-col gap-8">
          
          {/* Card: Judul Aktif */}
          <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm relative overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                  <CheckCircle2 size={14} /> Disetujui
                </span>
                <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">RPL</span>
              </div>
            </div>
            
            <div className="mt-6">
              <h2 className="text-2xl font-bold text-slate-900 leading-snug">
                Rancang Bangun Sistem Informasi Bimbingan Skripsi Berbasis Web dengan Arsitektur Append-Only Audit Trail
              </h2>
              <p className="text-sm text-slate-600 mt-4 leading-relaxed">
                Penelitian ini mengembangkan platform sistem bimbingan skripsi real-time dengan rekam jejak digital append-only guna menjamin integritas revisi berkas, ketertelusuran saran dosen, dan validasi kepatuhan jadwal akademik program studi teknik informatika.
              </p>
            </div>
            
            <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <Calendar size={16} className="text-primary" />
                <span>Disahkan pada <strong className="text-slate-800">12 Okt 2026</strong></span>
              </div>
              <div className="flex items-center gap-1.5 text-primary font-semibold">
                <ShieldCheck size={16} /> Terverifikasi Prodi
              </div>
            </div>
          </section>

          {/* Card: Riwayat Versi (Tabel) */}
          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-6 sm:p-8 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900">Riwayat Versi (Audit Trail)</h3>
              <p className="text-sm text-slate-500 mt-1">Semua usulan tersimpan permanen dalam rantai versi transparan.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                    <th className="py-4 px-6 font-semibold">Versi & Tanggal</th>
                    <th className="py-4 px-6 font-semibold w-1/2">Judul</th>
                    <th className="py-4 px-6 font-semibold">Keputusan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                  {/* Baris 1: Disetujui */}
                  <tr className="hover:bg-slate-50 transition-colors">
                    <td className="py-5 px-6 align-top whitespace-nowrap">
                      <span className="inline-block px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 font-bold text-xs mb-1">v2 (Aktif)</span>
                      <div className="text-slate-800 font-medium">12 Okt 2026</div>
                    </td>
                    <td className="py-5 px-6 align-top">
                      <div className="font-semibold text-slate-800 leading-relaxed">
                        Rancang Bangun Sistem Informasi Bimbingan Skripsi Berbasis Web...
                      </div>
                    </td>
                    <td className="py-5 px-6 align-top whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-emerald-600 font-semibold">
                        <CheckCircle2 size={16} /> Disetujui
                      </span>
                    </td>
                  </tr>
                  {/* Baris 2: Ditolak */}
                  <tr className="hover:bg-slate-50 transition-colors opacity-75">
                    <td className="py-5 px-6 align-top whitespace-nowrap">
                      <span className="inline-block px-2.5 py-1 rounded-md bg-slate-100 text-slate-600 font-bold text-xs mb-1">v1</span>
                      <div className="text-slate-500">02 Okt 2026</div>
                    </td>
                    <td className="py-5 px-6 align-top">
                      <div className="text-slate-500 line-through">
                        Aplikasi Monitoring Tugas Akhir Mahasiswa Berbasis Mobile...
                      </div>
                    </td>
                    <td className="py-5 px-6 align-top whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-slate-500 font-semibold">
                        <XCircle size={16} /> Ditolak
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* ================= RIGHT COLUMN (4/12) ================= */}
        <div className="lg:col-span-4 flex flex-col gap-8">
          
          {/* Card: Dosen Pembimbing */}
          <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider">Dosen Pembimbing</h3>
              
            </div>
            <div className="mt-5 flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-primary text-white text-lg flex items-center justify-center font-bold shadow-sm">
                HW
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900">Dr. Hendra Wijaya, M.Kom.</h4>
                <p className="text-xs text-slate-500 mt-0.5">NIP. 198204152010011012</p>
              </div>
            </div>
            <div className="mt-5 p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <div className="flex justify-between text-sm mb-2">
                <span className="text-slate-500">Kapasitas Bimbingan</span>
                <span className="font-bold text-primary">6 / 8 Mahasiswa</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full bg-primary rounded-full" style={{ width: '75%' }}></div>
              </div>
            </div>
          </section>

          {/* Card: Form Pengajuan Ulang */}
          <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center gap-2 pb-4 border-b border-slate-100">
              <FileText className="text-primary" size={20} />
              <h3 className="text-base font-bold text-slate-900">Ajukan Judul Baru</h3>
            </div>
            <p className="text-xs text-slate-500 mt-3 mb-5 leading-relaxed">
              Ajukan revisi judul. Judul v2 tetap berlaku sebelum persetujuan resmi.
            </p>
            
            <form className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700">Judul Usulan <span className="text-red-500">*</span></label>
                <input type="text" placeholder="Masukkan judul baru..." className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all" required />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700">Bidang Minat <span className="text-red-500">*</span></label>
                <select className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all bg-white">
                  <option value="">Pilih Bidang...</option>
                  <option value="rpl">Rekayasa Perangkat Lunak</option>
                  <option value="sc">Sistem Cerdas</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700">Latar Belakang <span className="text-red-500">*</span></label>
                <textarea placeholder="Uraikan gap penelitian..." rows={3} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all resize-none" required></textarea>
              </div>

              <div className="p-3 bg-blue-50 text-blue-800 rounded-xl text-xs flex items-start gap-2">
                <ShieldCheck size={16} className="shrink-0 mt-0.5" />
                <p><strong>Audit Immutable:</strong> Usulan tercatat sebagai draft tanpa menghapus versi sebelumnya.</p>
              </div>

              <button type="submit" className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-primary hover:bg-primary-hover text-white text-sm font-bold shadow-sm transition-all">
                <Send size={16} /> Kirim Usulan
              </button>
            </form>
          </section>
        </div>

      </div>
    </div>
  );
}