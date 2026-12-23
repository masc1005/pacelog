import { apiClient } from '../lib/api';
import type {
  DefeatedBossSummaryDTO,
  RankingSummary,
  RankingDetails,
  TalentTreeDTO,
  UpdateConvergencePreferencesInput,
  RerollBossInput,
} from '@pacelog/shared';

export const rankingApi = {
  getSummary: (refresh = false) =>
    apiClient<RankingSummary>(refresh ? '/api/ranking?refresh=1' : '/api/ranking'),
  getDetails: (refresh = false) =>
    apiClient<RankingDetails>(
      refresh ? '/api/ranking/details?refresh=1' : '/api/ranking/details'
    ),
  getTalentTree: (refresh = false) =>
    apiClient<TalentTreeDTO>(
      refresh ? '/api/ranking/talent-tree?refresh=1' : '/api/ranking/talent-tree'
    ),
  updatePreferences: (input: UpdateConvergencePreferencesInput) =>
    apiClient<RankingSummary>('/api/ranking/preferences', {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  spawnBoss: () =>
    apiClient<RankingSummary>('/api/ranking/boss/spawn', {
      method: 'POST',
    }),
  rerollBoss: (input: RerollBossInput = {}) =>
    apiClient<RankingSummary>('/api/ranking/boss/reroll', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  generateBossDefeatNarrative: (bossId: string) =>
    apiClient<DefeatedBossSummaryDTO>(
      `/api/ranking/boss/${encodeURIComponent(bossId)}/narrative`,
      { method: 'POST' }
    ),
};

/** Alias semântico usado pela tela de auditoria do patamar. */
export const getRankingDetails = (refresh = false) => rankingApi.getDetails(refresh);

/** Alias semântico usado pela Árvore de Talentos. */
export const getTalentTree = (refresh = false) => rankingApi.getTalentTree(refresh);
