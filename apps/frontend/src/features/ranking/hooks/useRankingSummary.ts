import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  RankingSummary,
  RerollBossInput,
  UpdateConvergencePreferencesInput,
} from '@pacelog/shared';
import { rankingApi } from '../../../services/ranking.api';
import { useAuth } from '../../../contexts/AuthContext';
import { invalidateFrontendRankingDetailsCache } from './useRankingDetails';
import { invalidateFrontendTalentTreeCache } from './useTalentTree';
import { getRankingTierByLevel } from '@pacelog/shared';
import { emitBossDefeatedEvent, hasSeenBossVictory } from '../components/BossDefeatedModal';
import {
  evaluateRankingSummaryLevelUp,
  setStoredRankLevel,
} from '../components/LevelUpModal';
import { invalidateSwrByPrefix } from '../../../lib/swrCache';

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
let backgroundRevalidateTimer: ReturnType<typeof setTimeout> | null = null;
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
      const requestUserId = activeUserId;
      const summary = await rankingApi.getSummary(forceRefresh);
      let suppressedPromotionLevel: number | null = null;

      if (summary.recentDefeatedBoss && !hasSeenBossVictory(summary.recentDefeatedBoss.id)) {
        const defeatedAgeMs = Date.now() - new Date(summary.recentDefeatedBoss.defeatedAt).getTime();
        // Se foi derrotado nos últimos 15 minutos (ex: pós-treino ou sync offline), dispara celebração
        if (Number.isFinite(defeatedAgeMs) && defeatedAgeMs >= 0 && defeatedAgeMs <= 15 * 60_000) {
          const prevTier = getRankingTierByLevel(
            Math.max(1, summary.recentDefeatedBoss.lockedLevel)
          );
          const newTier = getRankingTierByLevel(
            Math.max(2, summary.recentDefeatedBoss.targetLevel)
          );
          const promoted = summary.overall.tier.level >= summary.recentDefeatedBoss.targetLevel;
          if (promoted) {
            suppressedPromotionLevel = newTier.level;
          }
          emitBossDefeatedEvent({
            bossId: summary.recentDefeatedBoss.id,
            bossName: summary.recentDefeatedBoss.bossName,
            bossTitle: summary.recentDefeatedBoss.bossTitle,
            difficultyBadge: summary.recentDefeatedBoss.difficultyBadge,
            drawnSportNames: summary.recentDefeatedBoss.drawnSportNames,
            promoted,
            previousLevel: prevTier.level,
            previousTitle: prevTier.title,
            newLevel: newTier.level,
            newTitle: newTier.title,
            accentColor: newTier.accentColor,
            universe: newTier.universe,
            unlockedBankedXp: summary.recentDefeatedBoss.unlockedBankedXp,
            defeatedAt: summary.recentDefeatedBoss.defeatedAt,
            defeatNarrative: summary.recentDefeatedBoss.defeatNarrative ?? null,
          });
        }
      }

      if (requestUserId && requestUserId === activeUserId) {
        evaluateRankingSummaryLevelUp(requestUserId, summary, {
          suppressLevel: suppressedPromotionLevel,
        });
      }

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
  invalidateSwrByPrefix('home:');
  invalidateSwrByPrefix('progress:');
  invalidateSwrByPrefix('schedule:');
  invalidateSwrByPrefix('goals:');
  invalidateSwrByPrefix('readiness:');
  sharedState = {
    ...sharedState,
    fetchedAt: 0,
  };

  // Revalida em segundo plano para detectar e celebrar Level Up imediatamente após salvar/concluir treino
  if (activeUserId && typeof window !== 'undefined') {
    if (backgroundRevalidateTimer) {
      clearTimeout(backgroundRevalidateTimer);
    }
    backgroundRevalidateTimer = setTimeout(() => {
      backgroundRevalidateTimer = null;
      if (activeUserId) {
        void fetchRanking(true);
      }
    }, 80);
  }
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
      if (backgroundRevalidateTimer) {
        clearTimeout(backgroundRevalidateTimer);
        backgroundRevalidateTimer = null;
      }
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
      if (activeUserId) {
        setStoredRankLevel(activeUserId, summary.overall.tier.level);
      }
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

  const spawnBoss = useCallback(async () => {
    const summary = await rankingApi.spawnBoss();
    invalidateFrontendRankingDetailsCache();
    setShared({
      data: summary,
      isLoading: false,
      error: null,
      fetchedAt: Date.now(),
    });
    return summary;
  }, []);

  const rerollBoss = useCallback(async (input: RerollBossInput = {}) => {
    const summary = await rankingApi.rerollBoss(input);
    invalidateFrontendRankingDetailsCache();
    setShared({
      data: summary,
      isLoading: false,
      error: null,
      fetchedAt: Date.now(),
    });
    return summary;
  }, []);

  return {
    ranking: state.data,
    isLoading: state.isLoading,
    error: state.error,
    refresh,
    updatePreferences,
    spawnBoss,
    rerollBoss,
  };
}
