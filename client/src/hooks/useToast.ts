import { useContext } from 'react';
import { ToastContext, type ToastContextValue } from '../components/ui/toast-context';

/** Menampilkan toast. Di luar `ToastProvider` (mis. halaman login) panggilan diabaikan. */
export function useToast(): ToastContextValue {
  return useContext(ToastContext) ?? { show: () => undefined };
}
