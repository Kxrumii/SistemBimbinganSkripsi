import { FlaskConical } from 'lucide-react';

export interface DemoDataNoticeProps {
  /** Issue yang akan menyambungkan halaman ini ke API, mis. `SBS-08`. */
  issue: string;
}

/**
 * Penanda halaman yang masih memakai data contoh (`mocks/demoData`).
 * Hapus pemakaiannya saat halaman sudah terhubung ke endpoint server.
 */
export function DemoDataNotice({ issue }: DemoDataNoticeProps) {
  return (
    <section
      role="note"
      className="flex items-start gap-3 p-4 rounded-2xl bg-sky-50 border border-sky-100 text-sm text-sky-800"
    >
      <FlaskConical size={18} className="shrink-0 mt-0.5" />
      <div>
        <p className="font-semibold">Data contoh</p>
        <p className="mt-1">
          Fitur ini belum terhubung ke server ({issue}). Data di halaman ini hanya ilustrasi dan tombol aksinya belum
          menyimpan apa pun.
        </p>
      </div>
    </section>
  );
}
