import { useState } from 'react';

/**
 * Nilai terakhir yang bukan `null`. Dipakai panel/dialog agar isinya tetap
 * tampil selama animasi tutup setelah pemanggil mengosongkan pilihan.
 */
export function useRetained<T>(value: T | null): T | null {
  const [retained, setRetained] = useState(value);
  if (value !== null && value !== retained) setRetained(value);
  return value ?? retained;
}
