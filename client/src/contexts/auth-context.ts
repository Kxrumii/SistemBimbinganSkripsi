import { createContext } from 'react';
import type { User } from '../types';

export interface AuthContextType {
  user: User | null;
  /** false selama sesi dipulihkan dari GET /auth/me. */
  initialized: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
