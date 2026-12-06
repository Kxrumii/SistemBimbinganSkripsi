import { useState } from 'react';
import {
  Download,
  FileArchive,
  FileText,
  Lock,
  Search,
  UploadCloud,
} from 'lucide-react';
import { DemoDataNotice } from '../../components/ui/DemoDataNotice';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/FormField';
import { formatDate, formatFileSize } from '../../lib/format';
import { cn } from '../../lib/utils';
import { DEMO_REVISIONS } from '../../mocks/demoData';

const SORTED_REVISIONS = [...DEMO_REVISIONS].sort(
  (a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime(),
);
const LATEST_VERSION = SORTED_REVISIONS[0]?.versionNumber ?? 0;

export function MahasiswaRevisiView() {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredFiles = SORTED_REVISIONS.filter((file) => {
    const keyword = searchTerm.toLowerCase();
    return (
      file.originalFileName.toLowerCase().includes(keyword) ||
      (file.summaryOfChanges ?? '').toLowerCase().includes(keyword)
    );
  });

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row items-start md:items-end justify-between gap-4 sm:gap-6 pb-5 sm:pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            <span className="text-xs font-bold tracking-wider uppercase text-primary">Penyimpanan Privat Berversi</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">Berkas Revisi Skripsi</h1>
          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            Setiap unggahan menciptakan versi baru secara permanen. Berkas lama tetap tersimpan aman untuk jejak audit
            bimbingan.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 bg-slate-50 border border-slate-200 text-slate-700 px-4 py-2.5 rounded-full shadow-sm shrink-0">
          <Lock size={16} className="text-primary" />
          <span className="text-xs font-semibold">PDF / DOCX • Maks. 10 MB</span>
        </div>
      </header>

      <DemoDataNotice issue="SBS-09" />

      <Card>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-center">
          <div className="lg:col-span-7">
            <div className="group relative border-2 border-dashed border-slate-300 hover:border-primary hover:bg-primary/5 transition-all duration-300 rounded-2xl p-5 sm:p-8 flex flex-col sm:flex-row items-center sm:items-start gap-5 cursor-pointer">
              <div className="w-14 h-14 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                <UploadCloud size={24} />
              </div>
              <div className="text-center sm:text-left">
                <h3 className="text-base font-bold text-slate-900">
                  Unggah Versi Revisi Terbaru
                  <span className="text-primary ml-1">(Versi {LATEST_VERSION + 1})</span>
                </h3>
                <p className="text-sm text-slate-500 mt-1">
                  Seret berkas PDF atau DOCX ke sini, atau klik untuk memilih file dari perangkat.
                </p>
              </div>
              <input
                type="file"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                accept=".pdf,.docx"
                aria-label="Pilih berkas revisi"
              />
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-4">
            <Input
              label="Ringkasan Perubahan"
              hint="Opsional"
              placeholder="Contoh: Perbaikan rumusan masalah..."
            />
            <Button className="w-full" disabled>
              <UploadCloud size={18} /> Unggah Berkas
            </Button>
          </div>
        </div>
      </Card>

      <Card
        title="Riwayat Versi Berkas"
        description="Daftar file yang tersimpan secara append-only."
        actions={
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Cari nama berkas..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
        }
        className="overflow-hidden"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                <th className="py-4 px-4 sm:px-6 font-semibold whitespace-nowrap">Versi</th>
                <th className="py-4 px-4 sm:px-6 font-semibold min-w-[250px]">Nama Berkas & Ukuran</th>
                <th className="py-4 px-4 sm:px-6 font-semibold min-w-[200px]">Ringkasan</th>
                <th className="py-4 px-4 sm:px-6 font-semibold">Waktu</th>
                <th className="py-4 px-4 sm:px-6 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredFiles.map((file) => {
                const isLatest = file.versionNumber === LATEST_VERSION;
                const isPdf = file.mimeType === 'application/pdf';
                return (
                  <tr key={file.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-4 px-4 sm:px-6 align-top whitespace-nowrap">
                      <span
                        className={cn(
                          'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold',
                          isLatest ? 'bg-primary text-white shadow-sm' : 'bg-slate-100 text-slate-600',
                        )}
                      >
                        Versi {file.versionNumber} {isLatest && '(Terbaru)'}
                      </span>
                    </td>
                    <td className="py-4 px-4 sm:px-6 align-top">
                      <div className="flex items-center gap-3">
                        <div
                          className={cn(
                            'w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
                            isPdf ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600',
                          )}
                        >
                          {isPdf ? <FileText size={16} /> : <FileArchive size={16} />}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-800">{file.originalFileName}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{formatFileSize(file.fileSizeBytes)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-4 sm:px-6 align-top text-slate-600">
                      {file.summaryOfChanges ?? 'Tidak ada ringkasan.'}
                    </td>
                    <td className="py-4 px-4 sm:px-6 align-top whitespace-nowrap text-slate-500">
                      {formatDate(file.uploadedAt)}
                    </td>
                    <td className="py-4 px-4 sm:px-6 align-top text-right">
                      <Button variant="outline" size="sm">
                        <Download size={14} /> Unduh
                      </Button>
                    </td>
                  </tr>
                );
              })}
              {filteredFiles.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500 text-sm">
                    Tidak ada berkas yang cocok dengan pencarian Anda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-center sm:justify-start gap-2 text-slate-500">
          <Lock size={14} className="shrink-0" />
          <p className="text-xs">
            Semua file disimpan di volume privat terisolasi dan hanya dapat diunduh melalui endpoint terotorisasi.
          </p>
        </div>
      </Card>
    </div>
  );
}
