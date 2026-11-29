import { useState } from 'react';
import { 
  UploadCloud, FileText, Search, Filter, Download, 
  Lock, CheckCircle2, Clock, AlertCircle, FileArchive
} from 'lucide-react';
import { cn } from '../lib/utils';

// Mock Data untuk Tabel
const INITIAL_FILES = [
  {
    id: '1',
    version: 'v1.4',
    isLatest: true,
    filename: 'Skripsi_Budi_Bab3_Rev4.pdf',
    size: '4.2 MiB',
    hash: 'SHA-256 verified',
    tahapan: 'Bab III',
    changelog: 'Menambahkan relasi tabel append-only pada ERD',
    date: '25 Nov 2026, 16:40',
    status: 'Menunggu Review',
  },
  {
    id: '2',
    version: 'v1.3',
    isLatest: false,
    filename: 'Skripsi_Budi_Bab3_Rev3.docx',
    size: '3.8 MiB',
    hash: '',
    tahapan: 'Bab III',
    changelog: 'Perbaikan narasi metodologi pengembangan',
    date: '19 Nov 2026, 11:15',
    status: 'Sudah Dikomentari',
  },
  {
    id: '3',
    version: 'v1.2',
    isLatest: false,
    filename: 'Skripsi_Budi_Bab2_Final.pdf',
    size: '2.9 MiB',
    hash: '',
    tahapan: 'Bab II',
    changelog: 'Finalisasi tinjauan pustaka',
    date: '10 Nov 2026, 09:20',
    status: 'Disetujui',
  }
];

export function BerkasRevisiPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterTahapan, setFilterTahapan] = useState('Semua');

  // Filter Logic
  const filteredFiles = INITIAL_FILES.filter(file => {
    const matchesSearch = file.filename.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          file.changelog.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesTahapan = filterTahapan === 'Semua' || file.tahapan === filterTahapan;
    return matchesSearch && matchesTahapan;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Menunggu Review':
        return <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-xs font-semibold"><Clock size={14} /> {status}</span>;
      case 'Disetujui':
        return <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold"><CheckCircle2 size={14} /> {status}</span>;
      case 'Sudah Dikomentari':
        return <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-semibold"><AlertCircle size={14} /> {status}</span>;
      default:
        return null;
    }
  };

  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto">
      
      {/* ================= HEADER ================= */}
      <header className="flex flex-col md:flex-row items-start md:items-end justify-between gap-6 pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            <span className="text-xs font-bold tracking-wider uppercase text-primary">Penyimpanan Privat Berversi</span>
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Berkas Revisi Skripsi</h1>
          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            Setiap unggahan menciptakan versi baru secara permanen. Berkas lama tetap tersimpan aman untuk jejak audit bimbingan.
          </p>
        </div>
        
        <div className="inline-flex items-center gap-2 bg-slate-50 border border-slate-200 text-slate-700 px-4 py-2.5 rounded-full shadow-sm shrink-0">
          <Lock size={16} className="text-primary" />
          <span className="text-xs font-semibold">PDF / DOCX • Maks. 10 MiB</span>
        </div>
      </header>

      {/* ================= UPLOAD SECTION ================= */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          
          {/* Dropzone Area */}
          <div className="lg:col-span-7">
            <div className="group relative border-2 border-dashed border-slate-300 hover:border-primary hover:bg-primary/5 transition-all duration-300 rounded-2xl p-8 flex flex-col sm:flex-row items-center sm:items-start gap-5 cursor-pointer">
              <div className="w-14 h-14 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                <UploadCloud size={24} />
              </div>
              <div className="text-center sm:text-left">
                <h3 className="text-base font-bold text-slate-900">
                  Unggah Versi Revisi Terbaru <span className="text-primary ml-1">(v1.5)</span>
                </h3>
                <p className="text-sm text-slate-500 mt-1">
                  Seret berkas PDF atau DOCX ke sini, atau klik untuk memilih file dari perangkat.
                </p>
              </div>
              {/* Input file disembunyikan, akan dipicu oleh klik div di atas */}
              <input type="file" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" accept=".pdf,.docx" />
            </div>
          </div>

          {/* Form Inputs */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700">Target Tahapan</label>
                <select className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-primary/20 outline-none bg-white transition-all">
                  <option>Bab I</option>
                  <option>Bab II</option>
                  <option selected>Bab III</option>
                  <option>Bab IV</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700">Ringkasan (Changelog)</label>
                <input 
                  type="text" 
                  placeholder="Contoh: Perbaikan ERD..." 
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                />
              </div>
            </div>
            <button className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-primary hover:bg-primary-hover text-white text-sm font-bold shadow-sm transition-all">
              <UploadCloud size={18} /> Unggah Berkas
            </button>
          </div>
        </div>
      </section>

      {/* ================= RIWAYAT TABLE SECTION ================= */}
      <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        
        {/* Table Header & Filters */}
        <div className="p-6 sm:p-8 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Riwayat Versi Berkas</h2>
            <p className="text-sm text-slate-500 mt-1">Daftar file yang tersimpan secara append-only.</p>
          </div>
          
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input 
                type="text" 
                placeholder="Cari nama berkas..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
              />
            </div>
            <div className="relative w-full sm:w-auto">
              <select 
                value={filterTahapan}
                onChange={(e) => setFilterTahapan(e.target.value)}
                className="w-full appearance-none pl-9 pr-8 py-2 text-sm bg-slate-50 border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all cursor-pointer font-medium text-slate-700"
              >
                <option value="Semua">Semua Tahapan</option>
                <option value="Bab I">Bab I</option>
                <option value="Bab II">Bab II</option>
                <option value="Bab III">Bab III</option>
                <option value="Bab IV">Bab IV</option>
              </select>
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
            </div>
          </div>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                <th className="py-4 px-6 font-semibold whitespace-nowrap">Versi</th>
                <th className="py-4 px-6 font-semibold min-w-[250px]">Nama Berkas & Ukuran</th>
                <th className="py-4 px-6 font-semibold">Tahapan</th>
                <th className="py-4 px-6 font-semibold min-w-[200px]">Ringkasan</th>
                <th className="py-4 px-6 font-semibold">Waktu</th>
                <th className="py-4 px-6 font-semibold">Status</th>
                <th className="py-4 px-6 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredFiles.map((file) => (
                <tr key={file.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-4 px-6 align-top whitespace-nowrap">
                    <span className={cn(
                      "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold",
                      file.isLatest ? "bg-primary text-white shadow-sm" : "bg-slate-100 text-slate-600"
                    )}>
                      {file.version} {file.isLatest && "(Terbaru)"}
                    </span>
                  </td>
                  <td className="py-4 px-6 align-top">
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
                        file.filename.endsWith('.pdf') ? "bg-red-50 text-red-600" : "bg-blue-50 text-blue-600"
                      )}>
                        {file.filename.endsWith('.pdf') ? <FileText size={16} /> : <FileArchive size={16} />}
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800">{file.filename}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {file.size} {file.hash && `• ${file.hash}`}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-4 px-6 align-top whitespace-nowrap text-slate-600 font-medium">
                    {file.tahapan}
                  </td>
                  <td className="py-4 px-6 align-top text-slate-600">
                    {file.changelog}
                  </td>
                  <td className="py-4 px-6 align-top whitespace-nowrap text-slate-500">
                    {file.date}
                  </td>
                  <td className="py-4 px-6 align-top whitespace-nowrap">
                    {getStatusBadge(file.status)}
                  </td>
                  <td className="py-4 px-6 align-top text-right">
                    <button className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition-colors shadow-sm">
                      <Download size={14} /> Unduh
                    </button>
                  </td>
                </tr>
              ))}
              {filteredFiles.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 text-sm">
                    Tidak ada berkas yang cocok dengan pencarian Anda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Info */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-center sm:justify-start gap-2 text-slate-500">
          <Lock size={14} className="shrink-0" />
          <p className="text-xs">Semua file disimpan di volume privat terisolasi dan hanya dapat diunduh melalui endpoint terotorisasi.</p>
        </div>
      </section>

    </div>
  );
}