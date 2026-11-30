export const RANK_UNIVERSES = [
  'base',
  'aot',
  'naruto',
  'saint_seiya',
  'dragon_ball',
] as const;
export type RankUniverse = (typeof RANK_UNIVERSES)[number];

export const SPORT_RANK_TRENDS = ['up', 'stable', 'down'] as const;
export type SportRankTrend = (typeof SPORT_RANK_TRENDS)[number];

export interface RankingTier {
  level: number;
  universe: RankUniverse;
  title: string;
  shortLabel: string;
  tagline: string;
  minPoints: number;
  maxPoints: number | null;
  accentColor: string;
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
