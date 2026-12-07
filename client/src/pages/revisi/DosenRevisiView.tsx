import { PageHeader } from '../../components/ui/PageHeader';
import { RolePlaceholder } from '../../components/ui/RolePlaceholder';

export function DosenRevisiView() {
  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Berkas Revisi Mahasiswa"
        title="Berkas Revisi"
        description="Pilih mahasiswa bimbingan untuk melihat riwayat versi berkas dan mengunduh dokumen."
      />

      <RolePlaceholder
        issue="SBS-09 (Package 5)"
        items={[
          'Pemilih mahasiswa bimbingan aktif',
          'Daftar versi berkas beserta ringkasan perubahan',
          'Unduh berkas melalui endpoint terotorisasi',
          'Tidak ada aksi unggah untuk dosen',
        ]}
      />
    </div>
  );
}
