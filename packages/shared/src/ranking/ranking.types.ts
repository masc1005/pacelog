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

export const RANKING_PILLAR_KEYS = [
  'sessions',
  'consistency',
  'load',
  'progression',
  'talents',
] as const;
export type RankingPillarKey = (typeof RANKING_PILLAR_KEYS)[number];

export const RANKING_TIMELINE_EVENT_TYPES = [
  'session',
  'consistency_bonus',
  'progression_bonus',
  'talent_unlocked',
  'tier_unlocked',
] as const;
export type RankingTimelineEventType = (typeof RANKING_TIMELINE_EVENT_TYPES)[number];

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
  talentPoints?: number;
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

export interface RankingDetailsSummary {
  level: number;
  title: string;
  universe: RankUniverse;
  tagline: string;
  accentColor: string;
  tier: RankingTier;
  points: number;
  nextTier: RankingTier | null;
  pointsToNextTier: number;
  progressPercent: number;
  inactivityShieldDaysLeft: number;
}

export interface RankingPillarBreakdownItem {
  key: RankingPillarKey;
  label: string;
  points: number;
  sharePercent: number;
  metricSummary: string;
  explanation: string;
}

export interface RankingTopContributingSport {
  sportSlug: string;
  sportName: string;
  points: number;
}

export interface RankingHighlights {
  totalValidSessions: number;
  activeWeeksCount: number;
  longestStreakWeeks: number;
  totalLoadAu: number;
  baselineBreakthroughsCount: number;
  topContributingSport: RankingTopContributingSport | null;
}

export interface RankingSportContribution {
  sportSlug: string;
  sportName: string;
  level: number;
  title: string;
  accentColor: string;
  universe: RankUniverse;
  points: number;
  shareOfOverallPercent: number;
  sessionsCount: number;
  baselineImprovementsCount: number;
  lastSessionDate: string | null;
}

export interface RankingTimelineEvent {
  id: string;
  date: string;
  type: RankingTimelineEventType;
  title: string;
  subtitle: string;
  sportSlug?: string;
  pointsAwarded: number;
}

export interface RankingUnlockedMilestone {
  level: number;
  title: string;
  universe: RankUniverse;
  minPoints: number;
  accentColor: string;
  reachedAt: string;
}

export interface RankingNextTierPlan {
  nextLevel: number | null;
  nextTitle: string | null;
  pointsRemaining: number;
  estimatedWeeksAtCurrentPace: number | null;
  actionableSteps: string[];
}

export interface RankingDetails {
  summary: RankingDetailsSummary;
  pillarsBreakdown: RankingPillarBreakdownItem[];
  highlights: RankingHighlights;
  sportContributions: RankingSportContribution[];
  recentPointsTimeline: RankingTimelineEvent[];
  unlockedMilestones: RankingUnlockedMilestone[];
  nextTierPlan: RankingNextTierPlan;
}
