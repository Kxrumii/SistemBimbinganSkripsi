import { PageHeader } from '../../components/ui/PageHeader';
import { RolePlaceholder } from '../../components/ui/RolePlaceholder';

export function DosenJadwalView() {
  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Penjadwalan & Anti-Bentrok"
        title="Jadwal Bimbingan"
        description="Tinjau permintaan jadwal dari mahasiswa bimbingan, konfirmasi, tolak, atau usulkan waktu baru."
      />

      <RolePlaceholder
        issue="SBS-08 (Package 4)"
        items={[
          'Daftar permintaan jadwal dari mahasiswa bimbingan aktif',
          'Aksi konfirmasi, tolak, dan usul waktu baru',
          'Pembatalan jadwal dengan alasan wajib',
          'Penandaan jadwal selesai setelah sesi berlangsung',
        ]}
      />
    </div>
  );
}
