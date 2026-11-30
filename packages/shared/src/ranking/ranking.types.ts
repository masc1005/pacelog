export const RANK_TIER_CODES = ['F', 'E', 'D', 'C', 'B', 'A', 'S'] as const;
export type RankTierCode = (typeof RANK_TIER_CODES)[number];

export const RANK_EMBLEM_KEYS = [
  'figurante_f',
  'recruta_e',
  'aprendiz_d',
  'torneio_c',
  'capitao_b',
  'comandante_a',
  'lenda_s',
] as const;
export type RankEmblemKey = (typeof RANK_EMBLEM_KEYS)[number];

export const SPORT_RANK_TRENDS = ['up', 'stable', 'down'] as const;
export type SportRankTrend = (typeof SPORT_RANK_TRENDS)[number];

export interface RankingTier {
  code: RankTierCode;
  title: string;
  shortLabel: string;
  archetypeName: string;
  tagline: string;
  minPoints: number;
  maxPoints: number | null;
  accentColor: string;
  emblemKey: RankEmblemKey;
}

export interface RankingPointsBreakdown {
  consistencyPoints: number;
  volumePoints: number;
  progressionPoints: number;
}

export interface OverallRankingDTO {
  points: number;
  tier: RankingTier;
  nextTier: RankingTier | null;
  pointsToNextTier: number;
  progressPercent: number;
  breakdown: RankingPointsBreakdown;
  inactivityShieldDaysLeft: number;
}

export interface SportRankingItemDTO {
  sportSlug: string;
  sportName: string;
  points: number;
  tier: RankingTier;
  progressPercent: number;
  sessionsCount: number;
  trend: SportRankTrend;
}

export interface RankingSummary {
  overall: OverallRankingDTO;
  bySport: SportRankingItemDTO[];
}
