import { z } from 'zod';
import { ATHLETIC_DOMAINS } from './domains.catalog.js';
import {
  CONVERGENCE_BUILD_MODES,
  CONVERGENCE_ROUTE_IDS,
} from './convergence.catalog.js';
import {
  RANK_UNIVERSES,
  RANKING_PILLAR_KEYS,
  RANKING_TIMELINE_EVENT_TYPES,
  SPORT_RANK_TRENDS,
} from './ranking.types.js';
import {
  ActiveBossGateSchema,
  BossGateKeyStatusSchema,
  BossStatusSchema,
  DefeatedBossSummarySchema,
} from './boss-gate.schemas.js';

export const RankingTierSchema = z.object({
  level: z.number().int().min(1),
  era: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional(),
  isAscension: z.boolean().optional(),
  ascensionStars: z.number().int().nonnegative().optional(),
  universe: z.enum(RANK_UNIVERSES),
  title: z.string().min(1),
  shortLabel: z.string().min(1),
  tagline: z.string().min(1),
  minPoints: z.number().int().nonnegative(),
  maxPoints: z.number().int().nonnegative().nullable(),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
});

export const RankingPointsBreakdownSchema = z.object({
  consistencyPoints: z.number().nonnegative(),
  volumePoints: z.number().nonnegative(),
  progressionPoints: z.number().nonnegative(),
  talentPoints: z.number().nonnegative().optional(),
  versatilityPoints: z.number().nonnegative().optional(),
});

export const EquippedSynergyTitleBadgeSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
});

export const DomainSportBreakdownItemSchema = z.object({
  sportKey: z.string().min(1),
  sportName: z.string().min(1),
  xp: z.number().int().nonnegative(),
  sharePercent: z.number().min(0).max(100),
  sessionsCount: z.number().int().nonnegative(),
});

export const DomainProgressSchema = z.object({
  domain: z.enum(ATHLETIC_DOMAINS),
  name: z.string().min(1),
  shortName: z.string().min(1),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  isEnabled: z.boolean(),
  isGuiding: z.boolean(),
  xp: z.number().int().nonnegative(),
  recent60dXp: z.number().int().nonnegative(),
  recent60dSharePercent: z.number().min(0).max(100),
  level: z.number().int().min(1).max(25),
  effectiveLevel: z.number().int().min(1).max(25),
  isCappedByBalance: z.boolean(),
  era: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  tierTitle: z.string().min(1),
  universe: z.enum(RANK_UNIVERSES),
  universeLabel: z.string().min(1),
  progressPercent: z.number().min(0).max(100),
  xpRemainingToNextLevel: z.number().int().nonnegative(),
  nextTierTitle: z.string().nullable(),
  sportBreakdown: z.array(DomainSportBreakdownItemSchema),
});

export const SynergyTitleStatusSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  universe: z.enum(RANK_UNIVERSES),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  unlocked: z.boolean(),
  equipped: z.boolean(),
  progressPercent: z.number().min(0).max(100),
});

export const FastestConvergenceStepHintSchema = z.object({
  domain: z.enum(ATHLETIC_DOMAINS),
  domainName: z.string().min(1),
  xpNeeded: z.number().int().nonnegative(),
  summary: z.string().min(1),
});

export const ConvergenceStateSchema = z.object({
  routeId: z.enum(CONVERGENCE_ROUTE_IDS),
  routeName: z.string().min(1),
  routeTagline: z.string().min(1),
  buildMode: z.enum(CONVERGENCE_BUILD_MODES),
  isManualFocus: z.boolean(),
  manualFocusDomains: z.array(z.enum(ATHLETIC_DOMAINS)).max(2),
  level: z.number().int().min(1).max(60),
  maxLevel: z.union([z.literal(50), z.literal(60)]),
  era: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
    z.literal(6),
  ]),
  eraName: z.string().min(1),
  classTitle: z.string().min(1),
  baseClassTitle: z.string().min(1),
  degreeRoman: z.string().min(1),
  universe: z.enum(RANK_UNIVERSES),
  universeLabel: z.string().min(1),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  progressPercent: z.number().min(0).max(100),
  nextClassTitle: z.string().nullable(),
  xpToNextConvergenceLevel: z.number().int().nonnegative(),
  guidingDomains: z.array(z.enum(ATHLETIC_DOMAINS)),
  activeDomainsCount: z.number().int().min(0).max(4),
  versatilityBonusPercent: z.number().int().min(0).max(15),
  transcendenceBonusLevels: z.number().int().min(0).max(10),
  balanceNotice: z.string().nullable(),
  fastestNextStepHint: FastestConvergenceStepHintSchema.nullable(),
  domains: z.array(DomainProgressSchema).length(4),
  synergyTitles: z.array(SynergyTitleStatusSchema),
  equippedSynergyTitle: EquippedSynergyTitleBadgeSchema.nullable(),
});

export const OverallRankingSchema = z.object({
  points: z.number().nonnegative(),
  maxLevel: z.union([z.literal(25), z.literal(50), z.literal(60)]).optional(),
  routeName: z.string().optional(),
  equippedSynergyTitle: EquippedSynergyTitleBadgeSchema.nullable().optional(),
  tier: RankingTierSchema,
  nextTier: RankingTierSchema.nullable(),
  pointsToNextTier: z.number().nonnegative(),
  progressPercent: z.number().min(0).max(100),
  breakdown: RankingPointsBreakdownSchema,
  inactivityShieldDaysLeft: z.number().int().min(0).max(14),
  isPromotionLocked: z.boolean().optional(),
  bankedXp: z.number().int().nonnegative().optional(),
  bossStatus: BossStatusSchema.optional(),
  gateStatus: BossGateKeyStatusSchema.optional(),
  activeBoss: ActiveBossGateSchema.nullable().optional(),
});

export const SportRankingItemSchema = z.object({
  sportSlug: z.string().min(1),
  sportName: z.string().min(1),
  domain: z.enum(ATHLETIC_DOMAINS).optional(),
  points: z.number().nonnegative(),
  tier: RankingTierSchema,
  progressPercent: z.number().min(0).max(100),
  sessionsCount: z.number().int().nonnegative(),
  trend: z.enum(SPORT_RANK_TRENDS),
});

export const RankingSummarySchema = z.object({
  overall: OverallRankingSchema,
  bySport: z.array(SportRankingItemSchema),
  convergence: ConvergenceStateSchema.optional(),
  bossStatus: BossStatusSchema.optional(),
  gateStatus: BossGateKeyStatusSchema.optional(),
  activeBoss: ActiveBossGateSchema.nullable().optional(),
  currentLevelDefeatedBoss: DefeatedBossSummarySchema.nullable().optional(),
  pendingSpawnReason: z.string().nullable().optional(),
  bankedXp: z.number().int().nonnegative().optional(),
  recentDefeatedBoss: DefeatedBossSummarySchema.nullable().optional(),
  defeatedBosses: z.array(DefeatedBossSummarySchema).optional(),
});

export type RankingSummaryInput = z.infer<typeof RankingSummarySchema>;

export const RankingDetailsSummarySchema = z.object({
  level: z.number().int().min(1),
  maxLevel: z.union([z.literal(25), z.literal(50), z.literal(60)]).optional(),
  routeName: z.string().optional(),
  equippedSynergyTitle: EquippedSynergyTitleBadgeSchema.nullable().optional(),
  title: z.string().min(1),
  universe: z.enum(RANK_UNIVERSES),
  tagline: z.string().min(1),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  tier: RankingTierSchema,
  points: z.number().int().nonnegative(),
  nextTier: RankingTierSchema.nullable(),
  pointsToNextTier: z.number().int().nonnegative(),
  progressPercent: z.number().min(0).max(100),
  inactivityShieldDaysLeft: z.number().int().min(0).max(14),
  isPromotionLocked: z.boolean().optional(),
  bankedXp: z.number().int().nonnegative().optional(),
  bossStatus: BossStatusSchema.optional(),
  gateStatus: BossGateKeyStatusSchema.optional(),
});

export const RankingPillarBreakdownItemSchema = z.object({
  key: z.enum(RANKING_PILLAR_KEYS),
  label: z.string().min(1),
  points: z.number().int().nonnegative(),
  sharePercent: z.number().min(0).max(100),
  metricSummary: z.string().min(1),
  explanation: z.string().min(1),
});

export const RankingTopContributingSportSchema = z.object({
  sportSlug: z.string().min(1),
  sportName: z.string().min(1),
  points: z.number().int().nonnegative(),
});

export const RankingHighlightsSchema = z.object({
  totalValidSessions: z.number().int().nonnegative(),
  activeWeeksCount: z.number().int().nonnegative(),
  longestStreakWeeks: z.number().int().nonnegative(),
  totalLoadAu: z.number().int().nonnegative(),
  baselineBreakthroughsCount: z.number().int().nonnegative(),
  topContributingSport: RankingTopContributingSportSchema.nullable(),
});

export const RankingSportContributionSchema = z.object({
  sportSlug: z.string().min(1),
  sportName: z.string().min(1),
  domain: z.enum(ATHLETIC_DOMAINS).optional(),
  domainName: z.string().optional(),
  level: z.number().int().min(1),
  title: z.string().min(1),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  universe: z.enum(RANK_UNIVERSES),
  points: z.number().int().nonnegative(),
  shareOfOverallPercent: z.number().min(0).max(100),
  sessionsCount: z.number().int().nonnegative(),
  baselineImprovementsCount: z.number().int().nonnegative(),
  lastSessionDate: z.string().nullable(),
});

export const RankingTimelineEventSchema = z.object({
  id: z.string().min(1),
  date: z.string().min(1),
  type: z.enum(RANKING_TIMELINE_EVENT_TYPES),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  sportSlug: z.string().optional(),
  pointsAwarded: z.number().int().nonnegative(),
});

export const RankingUnlockedMilestoneSchema = z.object({
  level: z.number().int().min(1),
  title: z.string().min(1),
  universe: z.enum(RANK_UNIVERSES),
  minPoints: z.number().int().nonnegative(),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  reachedAt: z.string().min(1),
});

export const RankingNextTierPlanSchema = z.object({
  nextLevel: z.number().int().min(2).nullable(),
  nextTitle: z.string().min(1).nullable(),
  pointsRemaining: z.number().int().nonnegative(),
  estimatedWeeksAtCurrentPace: z.number().positive().nullable(),
  actionableSteps: z.array(z.string().min(1)).min(1),
});

export const RankingDetailsSchema = z.object({
  summary: RankingDetailsSummarySchema,
  pillarsBreakdown: z.array(RankingPillarBreakdownItemSchema).min(4).max(6),
  highlights: RankingHighlightsSchema,
  sportContributions: z.array(RankingSportContributionSchema),
  recentPointsTimeline: z.array(RankingTimelineEventSchema).max(20),
  unlockedMilestones: z.array(RankingUnlockedMilestoneSchema).min(1),
  nextTierPlan: RankingNextTierPlanSchema,
  convergence: ConvergenceStateSchema.optional(),
  bossStatus: BossStatusSchema.optional(),
  gateStatus: BossGateKeyStatusSchema.optional(),
  activeBoss: ActiveBossGateSchema.nullable().optional(),
  currentLevelDefeatedBoss: DefeatedBossSummarySchema.nullable().optional(),
  pendingSpawnReason: z.string().nullable().optional(),
  bankedXp: z.number().int().nonnegative().optional(),
  defeatedBosses: z.array(DefeatedBossSummarySchema).optional(),
});

export type RankingDetailsInput = z.infer<typeof RankingDetailsSchema>;

export const updateConvergencePreferencesSchema = z.object({
  convergenceFocusDomains: z.array(z.enum(ATHLETIC_DOMAINS)).max(2).optional(),
  equippedSynergyTitleId: z.string().max(80).nullable().optional(),
});

export type UpdateConvergencePreferencesInput = z.infer<typeof updateConvergencePreferencesSchema>;
