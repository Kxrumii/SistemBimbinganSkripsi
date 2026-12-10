import { createContext } from 'react';

/** Jumlah hal yang menunggu tindakan pengguna, per id menu (`config/navigation.ts`). */
export type ActionCounts = Partial<Record<'judul' | 'jadwal' | 'skripsi', number>>;

export interface ActionCountsValue {
  counts: ActionCounts;
  /** Muat ulang setelah aksi yang mengubah jumlah (mis. menyetujui judul). */
  refresh: () => void;
}

export const ActionCountsContext = createContext<ActionCountsValue>({ counts: {}, refresh: () => undefined });
