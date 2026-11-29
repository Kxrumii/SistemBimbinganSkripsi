import { 
  MessageSquare, Clock, CheckCircle2, AlertCircle, 
  Link2, Send, ShieldAlert, FileText 
} from 'lucide-react';
import { cn } from '../lib/utils';

// Mock Data untuk Catatan
const NOTES = [
  {
    id: '10',
    author: 'Dr. Hendra Wijaya, M.Kom.',
    role: 'Pembimbing Utama',
    date: '25 Nov 2026, 19:15 WIB',
    type: 'Koreksi Lanjutan',
    reference: { id: '08', date: '19 Nov 2026', version: 'v1.4' },
    content: 'Relasi pada entitas catatan_dosen sudah tepat menggunakan self-referencing foreign key. Tambahkan indeks komposit pada skripsi_id dan created_at untuk mempercepat query timeline.',
    status: 'Perlu Tindak Lanjut',
  },
  {
    id: '09',
    author: 'Dr. Hendra Wijaya, M.Kom.',
    role: 'Pembimbing Utama',
    date: '22 Nov 2026, 10:30 WIB',
    type: 'Sesi Bimbingan #08',
    reference: null,
    content: 'Pastikan batas ukuran upload file divalidasi baik di konfigurasi reverse-proxy Nginx (client_max_body_size) maupun pada middleware Express untuk menangani payload lampiran revisi dokumen mahasiswa secara tangguh.',
    status: 'Selesai',
  },
  {
    id: '08',
    author: 'Dr. Hendra Wijaya, M.Kom.',
    role: 'Pembimbing Utama',
    date: '19 Nov 2026, 15:00 WIB',
    type: 'Umpan Balik Berkas v1.3',
    reference: null,
    content: 'Perbaiki skema tabel revisi agar tidak menggunakan operasi UPDATE/DELETE pada histori catatan. Seluruh pergantian status atau ralat harus direkam sebagai entri audit baru yang mengarah pada foreign key catatan induk.',
    status: 'Selesai',
  }
];

export function CatatanDosenPage() {
  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto">
      
      {/* ================= HEADER ================= */}
      <header className="flex flex-col md:flex-row items-start md:items-end justify-between gap-6 pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            <span className="text-xs font-bold tracking-wider uppercase text-primary">Audit & Catatan Append-Only</span>
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Catatan Dosen Pembimbing</h1>
          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            Log instruksi dan umpan balik tersimpan permanen. Koreksi lanjutan tercatat sebagai entri baru yang menautkan referensi catatan sebelumnya.
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          <select className="appearance-none bg-white text-slate-700 text-sm px-4 py-2 pr-10 rounded-full border border-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium">
            <option>Versi v1.4</option>
            <option>Versi v1.3</option>
          </select>
          <select className="appearance-none bg-white text-slate-700 text-sm px-4 py-2 pr-10 rounded-full border border-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium">
            <option>Semua Status</option>
            <option>Perlu Tindak Lanjut</option>
            <option>Selesai</option>
          </select>
        </div>
      </header>

      {/* ================= MAIN GRID ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* ================= LEFT COLUMN (Timeline) ================= */}
        <div className="lg:col-span-7">
          <div className="flex items-center justify-between pb-6">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <MessageSquare size={18} className="text-primary" />
              Riwayat Kronologis
            </h2>
            <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
              3 Catatan Ditampilkan
            </span>
          </div>

          {/* Timeline Container */}
          <div className="relative pl-8 space-y-6">
            {/* Garis Vertikal Timeline */}
            <div className="absolute left-[11px] top-4 bottom-6 w-0.5 bg-slate-200"></div>

            {NOTES.map((note, index) => (
              <div key={note.id} className="relative">
                {/* Titik Timeline */}
                <div className={cn(
                  "absolute -left-[30px] top-6 w-6 h-6 rounded-full border-4 border-white flex items-center justify-center shadow-sm",
                  index === 0 ? "bg-primary" : "bg-slate-300"
                )}>
                  {index === 0 && <div className="w-1.5 h-1.5 bg-white rounded-full"></div>}
                </div>

                {/* Kartu Catatan */}
                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition-shadow">
                  {/* Header Catatan */}
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm">
                        HW
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{note.author}</h3>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wider">
                            {note.role}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                          <Clock size={12} /> {note.date}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={cn(
                        "px-3 py-1 rounded-full text-xs font-semibold border",
                        note.type === 'Koreksi Lanjutan' 
                          ? "bg-amber-50 text-amber-700 border-amber-200" 
                          : "bg-slate-50 text-slate-600 border-slate-200"
                      )}>
                        {note.type}
                      </span>
                      <span className="text-xs font-mono text-slate-400 font-semibold px-2 py-1 rounded bg-slate-100">
                        #{note.id}
                      </span>
                    </div>
                  </div>

                  {/* Banner Referensi (Jika Ada) */}
                  {note.reference && (
                    <div className="my-4 p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2 text-slate-600">
                        <Link2 size={16} className="text-primary" />
                        <span>Merujuk Catatan <strong>#{note.reference.id}</strong> ({note.reference.date})</span>
                      </div>
                      <button className="text-primary hover:text-primary-hover font-semibold text-xs flex items-center gap-1">
                        Lihat <FileText size={12} />
                      </button>
                    </div>
                  )}

                  {/* Isi Catatan */}
                  <p className="text-sm text-slate-700 leading-relaxed mt-4 mb-5">
                    {note.content}
                  </p>

                  {/* Footer Catatan */}
                  <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    {note.status === 'Perlu Tindak Lanjut' ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                        <AlertCircle size={14} /> Perlu Tindak Lanjut
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 size={14} /> Sudah Ditindaklanjuti
                      </span>
                    )}

                    {note.status === 'Perlu Tindak Lanjut' && (
                      <button className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors">
                        Tandai Selesai
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ================= RIGHT COLUMN (Form & Summary) ================= */}
        <div className="lg:col-span-5 flex flex-col gap-8 sticky top-8">
          
          {/* Form Tulis Catatan */}
          <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <MessageSquare size={18} className="text-primary" />
                <h3 className="text-lg font-bold text-slate-900">Tulis Catatan Baru</h3>
              </div>
              <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">#11</span>
            </div>

            <form className="mt-5 space-y-4" onSubmit={(e) => e.preventDefault()}>
              
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700 flex justify-between">
                  <span>Tautkan ke Berkas</span>
                  <span className="text-xs text-slate-400 font-normal">Wajib</span>
                </label>
                <select className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 focus:ring-2 focus:ring-primary/20 outline-none transition-all bg-slate-50 focus:bg-white cursor-pointer">
                  <option>v1.4 - Skripsi_Budi_Bab3_Rev4.pdf</option>
                  <option>v1.3 - Skripsi_Budi_Bab3_Rev3.docx</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700 flex justify-between">
                  <span>Rujuk Catatan Sebelumnya</span>
                  <span className="text-xs text-slate-400 font-normal">Opsional</span>
                </label>
                <select className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 focus:ring-2 focus:ring-primary/20 outline-none transition-all bg-slate-50 focus:bg-white cursor-pointer">
                  <option>-- Tidak merujuk catatan lain --</option>
                  <option>#10 - Relasi pada entitas...</option>
                  <option>#09 - Pastikan batas ukuran...</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700 flex justify-between">
                  <span>Isi Catatan / Umpan Balik</span>
                  <span className="text-xs text-slate-400 font-normal">Markdown didukung</span>
                </label>
                <textarea 
                  rows={4} 
                  placeholder="Tulis instruksi perbaikan..."
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 focus:ring-2 focus:ring-primary/20 outline-none transition-all bg-slate-50 focus:bg-white resize-none leading-relaxed"
                ></textarea>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl flex items-start gap-2 text-slate-500">
                <ShieldAlert size={16} className="shrink-0 mt-0.5 text-slate-400" />
                <p className="text-xs leading-relaxed">
                  <strong className="text-slate-700">Prinsip Immutability:</strong> Catatan tidak dapat diubah atau dihapus guna menjaga integritas rekam jejak.
                </p>
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button type="button" className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-semibold transition-colors">
                  Batal
                </button>
                <button type="submit" className="flex items-center gap-2 px-5 py-2 rounded-xl bg-primary hover:bg-primary-hover text-white text-sm font-bold shadow-sm transition-all">
                  <Send size={16} /> Simpan
                </button>
              </div>
            </form>
          </section>

          {/* Ringkasan Sesi */}
          <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider">Ringkasan Sesi</h3>
              <span className="text-xs font-semibold text-primary">v1.4 Aktif</span>
            </div>
            
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <p className="text-xs text-slate-500 font-medium mb-1">Total Catatan</p>
                <p className="text-2xl font-bold text-slate-900">10</p>
              </div>
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <p className="text-xs text-slate-500 font-medium mb-1">Belum Selesai</p>
                <p className="text-2xl font-bold text-amber-600">1</p>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
              <span>Mahasiswa: <strong className="text-slate-800 font-semibold">Budiono Siregar</strong></span>
              <span>NIM: <span className="font-mono">1910511042</span></span>
            </div>
          </section>

        </div>
      </div>
    </div>
  );
}