import { useCallback, useEffect, useRef, useState } from 'react';
import type { TalentTreeDTO } from '@pacelog/shared';
import { rankingApi } from '../../../services/ranking.api';
import { useAuth } from '../../../contexts/AuthContext';

const STALE_TIME_MS = 30_000;

let cached: { userId: string; data: TalentTreeDTO; fetchedAt: number } | null = null;

/** Invalida o cache em memória da Árvore de Talentos. */
export function invalidateFrontendTalentTreeCache() {
  cached = null;
}

export function useTalentTree() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [data, setData] = useState<TalentTreeDTO | null>(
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
        const result = await rankingApi.getTalentTree(force);
        cached = { userId, data: result, fetchedAt: Date.now() };
        if (mountedRef.current) {
          setData(result);
        }
        return result;
      } catch (err: any) {
        if (mountedRef.current) {
          setError(err?.message || 'Não foi possível carregar sua Árvore de Talentos.');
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
    const fresh =
      cached && cached.userId === userId && Date.now() - cached.fetchedAt < STALE_TIME_MS;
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

  return { talentTree: data, isLoading, error, refresh };
}
