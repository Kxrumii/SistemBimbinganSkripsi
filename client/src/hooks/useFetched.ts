import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../lib/userManagementApi';

interface FetchState<T> {
  key: string;
  data: T | null;
  error: string;
}

/**
 * Memuat data lewat `load`. `key` harus memuat semua nilai yang dipakai `load`:
 * berubah key = muat ulang. `reload()` memaksa muat ulang dengan key yang sama.
 */
export function useFetched<T>(load: (signal: AbortSignal) => Promise<T>, key: string) {
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<FetchState<T> | null>(null);
  const loadRef = useRef(load);
  const fullKey = `${key}#${nonce}`;

  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    const controller = new AbortController();
    loadRef.current(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ key: fullKey, data, error: '' });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ key: fullKey, data: null, error: errorMessage(error) });
      });
    return () => controller.abort();
  }, [fullKey]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const settled = state !== null && state.key === fullKey;

  return {
    data: state?.data ?? null,
    error: settled ? state.error : '',
    loading: !settled,
    reload,
  };
}