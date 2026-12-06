import { Search } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { RolePlaceholder } from '../../components/ui/RolePlaceholder';

export function MahasiswaBimbinganPage() {
  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Daftar Bimbingan"
        title="Mahasiswa Bimbingan"
        description="Daftar mahasiswa yang sedang berada di bawah bimbingan aktif Anda."
        actions={
          <div className="relative w-full md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Cari nama mahasiswa..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
        }
      />

      <RolePlaceholder
        issue="SBS-06 & SBS-11 (Package 3 & 6)"
        items={[
          'Grid/Tabel daftar mahasiswa bimbingan aktif',
          'Ringkasan progres tahapan tiap mahasiswa',
          'Tombol pintas untuk melihat detail skripsi',
          'Filter berdasarkan tahapan skripsi',
        ]}
      />
    </div>
  );
}
