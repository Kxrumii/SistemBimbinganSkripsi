import { useState, type ReactNode } from 'react';
import { AuthContext } from './auth-context';
import { DEMO_ACCOUNTS } from '../mocks/demoData';
import type { User } from '../types';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);

  const login = async (email: string, password: string) => {
    // Simulasi delay jaringan
    await new Promise((resolve) => setTimeout(resolve, 500));

    const account = DEMO_ACCOUNTS.find((item) => item.email === email.trim().toLowerCase());
    if (!account || password.length === 0) {
      throw new Error('Email atau password salah');
    }
    setUser(account);
  };

  const logout = () => setUser(null);

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>;
}
