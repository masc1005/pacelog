import { useCallback, useEffect, useRef, useState } from 'react';
import type { RankingDetails } from '@pacelog/shared';
import { rankingApi } from '../../../services/ranking.api';
import { useAuth } from '../../../contexts/AuthContext';

const STALE_TIME_MS = 30_000;

let cached: { userId: string; data: RankingDetails; fetchedAt: number } | null = null;

/** Invalida o cache em memória da auditoria (chamado junto com o resumo do ranking). */
export function invalidateFrontendRankingDetailsCache() {
  cached = null;
}

export function useRankingDetails() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [data, setData] = useState<RankingDetails | null>(
    cached && cached.userId === userId ? cached.data : null
  );
  const [isLoading, setIsLoading] = useState<boolean>(!data);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  const load = useCallback(
    async (force = false) => {
      if (!userId) return null;
      setIsLoading((prev) => prev || !cached);
      setError(null);
      try {
        const details = await rankingApi.getDetails(force);
        cached = { userId, data: details, fetchedAt: Date.now() };
        if (mountedRef.current) setData(details);
        return details;
      } catch (err: any) {
        if (mountedRef.current) {
          setError(err?.message || 'Não foi possível carregar a auditoria do patamar.');
        }
        return null;
      } finally {
        if (mountedRef.current) setIsLoading(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    mountedRef.current = true;
    if (!userId) {
      setIsLoading(false);
      return () => {
        mountedRef.current = false;
      };
    }
    const fresh = cached && cached.userId === userId && Date.now() - cached.fetchedAt < STALE_TIME_MS;
    if (fresh && cached) {
      setData(cached.data);
      setIsLoading(false);
    } else {
      void load(false);
    }
    return () => {
      mountedRef.current = false;
    };
  }, [userId, load]);

  const refresh = useCallback(() => load(true), [load]);

  return { details: data, isLoading, error, refresh };
}
