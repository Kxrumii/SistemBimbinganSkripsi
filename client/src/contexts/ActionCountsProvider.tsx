import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { fetchDashboardSummary, fetchTheses } from '../lib/monitoringApi';
import { fetchActionableSchedules } from '../pages/jadwal/scheduleShared';
import type { User } from '../types';
import { ActionCountsContext, type ActionCounts } from './action-counts-context';
import { useAuth } from './useAuth';

async function loadCounts(user: User): Promise<ActionCounts> {
  if (user.role === 'ADMIN') {
    const [summary, unassigned] = await Promise.all([
      fetchDashboardSummary(),
      fetchTheses({ stage: 'TITLE_APPROVED', status: 'ACTIVE', pageSize: 1 }),
    ]);
    const waiting =
      summary.role === 'ADMIN' ? summary.titleSubmissions.SUBMITTED + summary.titleSubmissions.UNDER_REVIEW : 0;
    return { judul: waiting, skripsi: unassigned.meta.totalItems };
  }
  return { jadwal: (await fetchActionableSchedules(user)).items.length };
}

/**
 * Menyediakan badge menu "perlu tindakan". Dimuat saat masuk dan setiap
 * pindah halaman; kegagalan diabaikan (badge hanya penunjuk, bukan data utama).
 */
export function ActionCountsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [counts, setCounts] = useState<ActionCounts>({});
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!user) return;
    let active = true;
    loadCounts(user)
      .then((result) => {
        if (active) setCounts(result);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user, pathname, nonce]);

  const refresh = useCallback(() => setNonce((value) => value + 1), []);
  const value = useMemo(() => ({ counts, refresh }), [counts, refresh]);

  return <ActionCountsContext.Provider value={value}>{children}</ActionCountsContext.Provider>;
}
