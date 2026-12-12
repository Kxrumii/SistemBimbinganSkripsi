import { useCallback, useEffect, useRef, useState } from 'react';

export interface ApiDataState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  /** Memuat ulang data (mis. setelah aksi tulis). */
  reload: () => void;
}

/**
 * Menjalankan loader async dan menyimpan hasilnya. `deps` mengikuti aturan
 * useEffect; fungsi loader selalu diambil dari ref terbaru agar referensi
 * stabil tidak memicu siklus render.
 */
export function useApiData<T>(loader: () => Promise<T>, deps: ReadonlyArray<unknown>): ApiDataState<T> & {
  setData: (data: T) => void;
} {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [nonce, setNonce] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    let active = true;
    setLoading(true);
    loaderRef
      .current()
      .then((result) => {
        if (active) {
          setData(result);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Gagal memuat data');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  const reload = useCallback(() => setNonce((value) => value + 1), []);

  return { data, error, loading, reload, setData };
}
