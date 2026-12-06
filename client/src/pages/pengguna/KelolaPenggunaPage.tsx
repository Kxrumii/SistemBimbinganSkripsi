import { Plus, Search } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { PageHeader } from '../../components/ui/PageHeader';
import { RolePlaceholder } from '../../components/ui/RolePlaceholder';

export function KelolaPenggunaPage() {
  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Manajemen Pengguna"
        title="Kelola Pengguna"
        description="Tambah, ubah, dan nonaktifkan akun civitas akademika."
        actions={
          <>
            <div className="relative w-full md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input
                type="text"
                placeholder="Cari nama atau email..."
                className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
              />
            </div>
            <Button size="md" className="whitespace-nowrap">
              <Plus size={16} /> Tambah Akun
            </Button>
          </>
        }
      />

      <RolePlaceholder
        issue="SBS-06 (Package 3)"
        items={[
          'Tabel daftar pengguna (Nama, Email, Role, Status)',
          'Filter berdasarkan Role (Admin/Dosen/Mahasiswa)',
          'Form tambah dan edit akun pengguna',
          'Fitur nonaktifkan akun (tanpa menghapus riwayat)',
        ]}
      />
    </div>
  );
}
