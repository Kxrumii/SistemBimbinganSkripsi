import { Search } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { RolePlaceholder } from '../../components/ui/RolePlaceholder';

export function SkripsiPembimbingPage() {
  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Penetapan Pembimbing"
        title="Skripsi & Pembimbing"
        description="Tetapkan dosen pembimbing utama untuk mahasiswa yang judulnya telah disetujui."
        actions={
          <div className="relative w-full md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Cari nama mahasiswa atau judul..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
        }
      />

      <RolePlaceholder
        issue="SBS-06 (Package 3)"
        items={[
          'Tabel daftar skripsi yang membutuhkan pembimbing',
          'Aksi tetapkan pembimbing utama baru',
          'Aksi ganti pembimbing (dengan alasan wajib)',
          'Riwayat pergantian pembimbing (Append-Only)',
        ]}
      />
    </div>
  );
}
