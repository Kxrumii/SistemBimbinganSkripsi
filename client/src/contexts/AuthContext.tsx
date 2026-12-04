import { useEffect, useState, type ReactNode } from 'react';
import { apiFetch, setCsrfToken } from '../lib/apiClient';
import type { User } from '../types';
import { AuthContext } from './auth-context';

interface AuthPayload {
  user: User;
  csrfToken: string;
}

/**
 * Autentikasi sungguhan ke API: cookie HttpOnly dipulihkan lewat GET /auth/me,
 * login via POST /auth/login, dan logout via POST /auth/logout. Token CSRF hanya
 * disimpan di memori (tanpa localStorage/sessionStorage).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch<AuthPayload>('/auth/me')
      .then((res) => {
        if (!active) return;
        setUser(res.data.user);
        setCsrfToken(res.data.csrfToken);
      })
      .catch(() => {
        // Tanpa sesi aktif: biarkan user null sehingga diarahkan ke login
      })
      .finally(() => {
        if (active) setInitialized(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = async (email: string, password: string) => {
    const res = await apiFetch<AuthPayload>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setUser(res.data.user);
    setCsrfToken(res.data.csrfToken);
  };

  const logout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
      setCsrfToken(null);
    }
  };

  return <AuthContext.Provider value={{ user, initialized, login, logout }}>{children}</AuthContext.Provider>;
}
