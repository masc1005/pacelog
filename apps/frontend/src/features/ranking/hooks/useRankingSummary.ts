import { useCallback, useEffect, useRef, useState } from 'react';
import type { RankingSummary, UpdateConvergencePreferencesInput } from '@pacelog/shared';
import { rankingApi } from '../../../services/ranking.api';
import { useAuth } from '../../../contexts/AuthContext';
import { invalidateFrontendRankingDetailsCache } from './useRankingDetails';
import { invalidateFrontendTalentTreeCache } from './useTalentTree';

interface SharedRankingState {
  data: RankingSummary | null;
  isLoading: boolean;
  error: string | null;
  fetchedAt: number;
}

const STALE_TIME_MS = 30_000;

let sharedState: SharedRankingState = {
  data: null,
  isLoading: false,
  error: null,
  fetchedAt: 0,
};
let activeUserId: string | null = null;
let inflightPromise: Promise<RankingSummary | null> | null = null;
const listeners = new Set<(state: SharedRankingState) => void>();

function notify() {
  for (const listener of listeners) {
    listener(sharedState);
  }
}

function setShared(next: SharedRankingState) {
  sharedState = next;
  notify();
}

async function fetchRanking(forceRefresh = false): Promise<RankingSummary | null> {
  if (!forceRefresh && inflightPromise) {
    return inflightPromise;
  }

  setShared({
    ...sharedState,
    isLoading: sharedState.data === null,
    error: null,
  });

  inflightPromise = (async () => {
    try {
      const summary = await rankingApi.getSummary(forceRefresh);
      setShared({
        data: summary,
        isLoading: false,
        error: null,
        fetchedAt: Date.now(),
      });
      return summary;
    } catch (err: any) {
      setShared({
        ...sharedState,
        isLoading: false,
        error: err?.message || 'Não foi possível carregar o ranking.',
      });
      return null;
    } finally {
      inflightPromise = null;
    }
  })();

  return inflightPromise;
}

export function invalidateFrontendRankingCache() {
  invalidateFrontendRankingDetailsCache();
  invalidateFrontendTalentTreeCache();
  sharedState = {
    ...sharedState,
    fetchedAt: 0,
  };
}

export function useRankingSummary(options?: { revalidateOnMount?: boolean }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const revalidateOnMount = options?.revalidateOnMount ?? false;
  const [state, setState] = useState<SharedRankingState>(sharedState);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const listener = (next: SharedRankingState) => {
      if (mountedRef.current) setState(next);
    };
    listeners.add(listener);
    setState(sharedState);

    return () => {
      mountedRef.current = false;
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (activeUserId !== userId) {
      activeUserId = userId;
      inflightPromise = null;
      if (!userId) {
        setShared({ data: null, isLoading: false, error: null, fetchedAt: 0 });
        return;
      }
      setShared({ data: null, isLoading: true, error: null, fetchedAt: 0 });
    }

    if (!userId) return;

    const ageMs = Date.now() - sharedState.fetchedAt;
    const isStale = ageMs > STALE_TIME_MS || (revalidateOnMount && ageMs > 2_000);
    if (!sharedState.data || isStale) {
      fetchRanking(false);
    }
  }, [userId, revalidateOnMount]);

  const refresh = useCallback(async () => {
    if (!userId) return null;
    return fetchRanking(true);
  }, [userId]);

  const updatePreferences = useCallback(
    async (input: UpdateConvergencePreferencesInput) => {
      const summary = await rankingApi.updatePreferences(input);
      invalidateFrontendRankingDetailsCache();
      invalidateFrontendTalentTreeCache();
      setShared({
        data: summary,
        isLoading: false,
        error: null,
        fetchedAt: Date.now(),
      });
      return summary;
    },
    []
  );

  return {
    ranking: state.data,
    isLoading: state.isLoading,
    error: state.error,
    refresh,
    updatePreferences,
  };
}
