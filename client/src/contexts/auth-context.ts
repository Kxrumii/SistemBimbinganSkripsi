import { createContext } from 'react';
import type { User } from '../types';

export interface AuthContextType {
  user: User | null;
  /** false selama sesi dipulihkan dari GET /auth/me. */
  initialized: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** true bila sesi berakhir di tengah pemakaian (API membalas 401). */
  sessionExpired: boolean;
  /**
   * true setelah pengguna menekan Keluar. Halaman terakhir tidak diingat, supaya akun
   * berikutnya yang login di perangkat yang sama mulai dari dashboard-nya sendiri.
   */
  signedOut: boolean;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
