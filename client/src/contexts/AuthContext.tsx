import { useEffect, useRef, useState, type ReactNode } from 'react';
import { apiFetch, SESSION_EXPIRED_EVENT, setCsrfToken } from '../lib/apiClient';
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
  const [sessionExpired, setSessionExpired] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const userRef = useRef<User | null>(null);
  userRef.current = user;

  // Sesi habis di tengah pemakaian: kembali ke login dengan pesan yang jelas.
  useEffect(() => {
    const onExpired = () => {
      if (userRef.current) setSessionExpired(true);
      setUser(null);
      setCsrfToken(null);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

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
    setSessionExpired(false);
    setSignedOut(false);
  };

  const logout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } finally {
      setSignedOut(true);
      setUser(null);
      setCsrfToken(null);
    }
  };

  return <AuthContext.Provider value={{ user, initialized, login, logout, sessionExpired, signedOut }}>{children}</AuthContext.Provider>;
}
