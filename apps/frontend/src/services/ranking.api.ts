import { apiClient } from '../lib/api';
import type { RankingSummary, RankingDetails } from '@pacelog/shared';

export const rankingApi = {
  getSummary: (refresh = false) =>
    apiClient<RankingSummary>(refresh ? '/api/ranking?refresh=1' : '/api/ranking'),
  getDetails: (refresh = false) =>
    apiClient<RankingDetails>(
      refresh ? '/api/ranking/details?refresh=1' : '/api/ranking/details'
    ),
};

/** Alias semântico usado pela tela de auditoria do patamar. */
export const getRankingDetails = (refresh = false) => rankingApi.getDetails(refresh);
