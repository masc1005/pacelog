import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { DailyReadinessOverviewDTO } from '@pacelog/shared';
import { useAuth } from '../../contexts/AuthContext';
import { readinessApi } from '../../services/readiness.api';
import { dedupeSwrFetch, getSwrEntry, syncSwrCacheUser } from '../../lib/swrCache';
import { DailyReadinessModal } from './DailyReadinessCard';
import {
  getLocalDateKey,
  markDailyReadinessAutoOpened,
  shouldAutoOpenDailyReadiness,
} from './readinessAutoPrompt';

const READINESS_CACHE_KEY = 'readiness:overview';
const READINESS_STALE_MS = 30_000;
const READINESS_UPDATED_EVENT = 'pacelog:readiness-updated';

/**
 * Host global montado no MainLayout que abre automaticamente o Check-in de Prontidão
 * na primeira vez que o usuário abre o app no dia após as 06:00 (caso ainda não tenha registrado).
 */
export const ReadinessAutoPromptHost: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const userId = user?.id ?? null;

  const [isOpen, setIsOpen] = useState(false);
  const checkingRef = useRef(false);

  const checkAndMaybeOpen = useCallback(async () => {
    if (!userId || checkingRef.current) return;

    const now = new Date();
    const canProceedLocally = shouldAutoOpenDailyReadiness({
      userId,
      hasTodayReadiness: false,
      pathname: location.pathname,
      now,
    });
    if (!canProceedLocally) return;

    checkingRef.current = true;
    try {
      syncSwrCacheUser(userId);
      const todayDateKey = getLocalDateKey(now);
      const cached = getSwrEntry<DailyReadinessOverviewDTO>(
        READINESS_CACHE_KEY,
        READINESS_STALE_MS
      );
      const isCachedForToday =
        Boolean(cached?.isFresh) &&
        (!cached?.data.today || cached.data.today.dateKey === todayDateKey);

      const overview = isCachedForToday
        ? cached!.data
        : await dedupeSwrFetch<DailyReadinessOverviewDTO>(READINESS_CACHE_KEY, () =>
            readinessApi.getOverview(todayDateKey)
          );

      const afterNow = new Date();
      const afterDateKey = getLocalDateKey(afterNow);
      const hasTodayReadiness = Boolean(
        overview?.today && overview.today.dateKey === afterDateKey
      );

      if (
        shouldAutoOpenDailyReadiness({
          userId,
          hasTodayReadiness,
          pathname: location.pathname,
          now: afterNow,
        })
      ) {
        markDailyReadinessAutoOpened(userId, afterNow);
        setIsOpen(true);
      } else if (hasTodayReadiness) {
        markDailyReadinessAutoOpened(userId, afterNow);
      }
    } catch {
      // Silencioso em caso de erro de rede/offline
    } finally {
      checkingRef.current = false;
    }
  }, [userId, location.pathname]);

  useEffect(() => {
    void checkAndMaybeOpen();
  }, [checkAndMaybeOpen]);

  // Também reavalia quando o PWA volta para o primeiro plano em um novo dia após 06:00
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkAndMaybeOpen();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [checkAndMaybeOpen]);

  // Se o usuário já salvou por outro ponto da UI, garante marcação do dia
  useEffect(() => {
    if (!userId || typeof window === 'undefined') return;
    const onSavedElsewhere = () => {
      markDailyReadinessAutoOpened(userId, new Date());
      setIsOpen(false);
    };
    window.addEventListener(READINESS_UPDATED_EVENT, onSavedElsewhere);
    return () => window.removeEventListener(READINESS_UPDATED_EVENT, onSavedElsewhere);
  }, [userId]);

  return (
    <DailyReadinessModal
      isOpen={isOpen}
      onClose={() => setIsOpen(false)}
      initialEntry={null}
    />
  );
};
