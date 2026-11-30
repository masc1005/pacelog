import { apiClient } from '../lib/api';
import type { RankingSummary } from '@pacelog/shared';

export const rankingApi = {
  getSummary: (refresh = false) =>
    apiClient<RankingSummary>(refresh ? '/api/ranking?refresh=1' : '/api/ranking'),
};
