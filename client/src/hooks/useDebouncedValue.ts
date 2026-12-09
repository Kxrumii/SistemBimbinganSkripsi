import { useEffect, useState } from 'react';

/** Nilai yang baru diperbarui setelah `delay` ms tanpa perubahan (mis. kotak pencarian). */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
