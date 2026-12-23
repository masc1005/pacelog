import {
  ATHLETIC_DOMAINS,
  MULTIVERSE_UNIVERSES,
  type AthleticDomainId,
} from './domains.catalog.js';
import type {
  ConvergenceBuildMode,
  ConvergenceRouteId,
} from './convergence.catalog.js';
import type {
  ActiveBossGateDTO,
  BossGateKeyStatus,
  BossStatus,
  DefeatedBossSummaryDTO,
} from './boss-gate.types.js';

export const RANK_UNIVERSES = MULTIVERSE_UNIVERSES;
export type RankUniverse = (typeof RANK_UNIVERSES)[number];

export const SPORT_RANK_TRENDS = ['up', 'stable', 'down'] as const;
export type SportRankTrend = (typeof SPORT_RANK_TRENDS)[number];

export const RANKING_PILLAR_KEYS = [
  'sessions',
  'consistency',
  'load',
  'progression',
  'talents',
  'versatility',
] as const;
export type RankingPillarKey = (typeof RANKING_PILLAR_KEYS)[number];

export const RANKING_TIMELINE_EVENT_TYPES = [
  'session',
  'consistency_bonus',
  'progression_bonus',
  'talent_unlocked',
  'domain_level_up',
  'tier_unlocked',
] as const;
export type RankingTimelineEventType = (typeof RANKING_TIMELINE_EVENT_TYPES)[number];

export interface RankingTier {
  level: number;
  era?: 1 | 2 | 3 | 4 | 5;
  isAscension?: boolean;
  ascensionStars?: number;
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
  versatilityPoints?: number;
}

export interface EquippedSynergyTitleBadge {
  id: string;
  title: string;
  accentColor: string;
}

export interface DomainSportBreakdownItem {
  sportKey: string;
  sportName: string;
  xp: number;
  sharePercent: number;
  sessionsCount: number;
}

export interface DomainProgressDTO {
  domain: AthleticDomainId;
  name: string;
  shortName: string;
  accentColor: string;
  isEnabled: boolean;
  isGuiding: boolean;
  xp: number;
  recent60dXp: number;
  recent60dSharePercent: number;
  level: number; // 1..25
  effectiveLevel: number; // 1..25 após trava suave (+3)
  isCappedByBalance: boolean;
  era: 1 | 2 | 3 | 4 | 5;
  tierTitle: string;
  universe: RankUniverse;
  universeLabel: string;
  progressPercent: number; // 0..100
  xpRemainingToNextLevel: number;
  nextTierTitle: string | null;
  sportBreakdown: DomainSportBreakdownItem[];
}

export interface SynergyTitleStatusDTO {
  id: string;
  title: string;
  subtitle: string;
  universe: RankUniverse;
  accentColor: string;
  unlocked: boolean;
  equipped: boolean;
  progressPercent: number;
}

export interface FastestConvergenceStepHint {
  domain: AthleticDomainId;
  domainName: string;
  xpNeeded: number;
  summary: string;
}

export interface ConvergenceStateDTO {
  routeId: ConvergenceRouteId;
  routeName: string;
  routeTagline: string;
  buildMode: ConvergenceBuildMode;
  isManualFocus: boolean;
  manualFocusDomains: AthleticDomainId[];
  level: number; // 1..60
  maxLevel: 50 | 60;
  era: 1 | 2 | 3 | 4 | 5 | 6;
  eraName: string;
  classTitle: string; // ex: 'Mestre do Taijutsu I'
  baseClassTitle: string; // ex: 'Mestre do Taijutsu'
  degreeRoman: string; // 'I'..'V'
  universe: RankUniverse;
  universeLabel: string;
  accentColor: string;
  progressPercent: number; // 0..100 rumo ao próximo nível de convergência
  nextClassTitle: string | null;
  xpToNextConvergenceLevel: number;
  guidingDomains: AthleticDomainId[];
  activeDomainsCount: number;
  versatilityBonusPercent: number; // 0 | 5 | 10
  transcendenceBonusLevels: number; // 0..10
  balanceNotice: string | null;
  fastestNextStepHint: FastestConvergenceStepHint | null;
  domains: DomainProgressDTO[];
  synergyTitles: SynergyTitleStatusDTO[];
  equippedSynergyTitle: EquippedSynergyTitleBadge | null;
}

export interface OverallRankingDTO {
  points: number;
  maxLevel?: 25 | 50 | 60;
  routeName?: string;
  equippedSynergyTitle?: EquippedSynergyTitleBadge | null;
  tier: RankingTier;
  nextTier: RankingTier | null;
  pointsToNextTier: number;
  progressPercent: number;
  breakdown: RankingPointsBreakdown;
  inactivityShieldDaysLeft: number;
  isPromotionLocked?: boolean;
  bankedXp?: number;
  bossStatus?: BossStatus;
  gateStatus?: BossGateKeyStatus;
  activeBoss?: ActiveBossGateDTO | null;
}

export interface SportRankingItemDTO {
  sportSlug: string;
  sportName: string;
  domain?: AthleticDomainId;
  points: number;
  tier: RankingTier;
  progressPercent: number;
  sessionsCount: number;
  trend: SportRankTrend;
}

export interface RankingSummary {
  overall: OverallRankingDTO;
  bySport: SportRankingItemDTO[];
  convergence?: ConvergenceStateDTO;
  bossStatus?: BossStatus;
  gateStatus?: BossGateKeyStatus;
  activeBoss?: ActiveBossGateDTO | null;
  currentLevelDefeatedBoss?: DefeatedBossSummaryDTO | null;
  pendingSpawnReason?: string | null;
  bankedXp?: number;
  recentDefeatedBoss?: DefeatedBossSummaryDTO | null;
  defeatedBosses?: DefeatedBossSummaryDTO[];
}

export interface RankingDetailsSummary {
  level: number;
  maxLevel?: 25 | 50 | 60;
  routeName?: string;
  equippedSynergyTitle?: EquippedSynergyTitleBadge | null;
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
  isPromotionLocked?: boolean;
  bankedXp?: number;
  bossStatus?: BossStatus;
  gateStatus?: BossGateKeyStatus;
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
  domain?: AthleticDomainId;
  domainName?: string;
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
  convergence?: ConvergenceStateDTO;
  bossStatus?: BossStatus;
  gateStatus?: BossGateKeyStatus;
  activeBoss?: ActiveBossGateDTO | null;
  currentLevelDefeatedBoss?: DefeatedBossSummaryDTO | null;
  pendingSpawnReason?: string | null;
  bankedXp?: number;
  defeatedBosses?: DefeatedBossSummaryDTO[];
}

export { ATHLETIC_DOMAINS };
