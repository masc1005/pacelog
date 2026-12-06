import { z } from 'zod';
import {
  RANK_UNIVERSES,
  RANKING_PILLAR_KEYS,
  RANKING_TIMELINE_EVENT_TYPES,
  SPORT_RANK_TRENDS,
} from './ranking.types.js';

export const RankingTierSchema = z.object({
  level: z.number().int().min(1).max(25),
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
});

export const OverallRankingSchema = z.object({
  points: z.number().nonnegative(),
  tier: RankingTierSchema,
  nextTier: RankingTierSchema.nullable(),
  pointsToNextTier: z.number().nonnegative(),
  progressPercent: z.number().min(0).max(100),
  breakdown: RankingPointsBreakdownSchema,
  inactivityShieldDaysLeft: z.number().int().min(0).max(14),
});

export const SportRankingItemSchema = z.object({
  sportSlug: z.string().min(1),
  sportName: z.string().min(1),
  points: z.number().nonnegative(),
  tier: RankingTierSchema,
  progressPercent: z.number().min(0).max(100),
  sessionsCount: z.number().int().nonnegative(),
  trend: z.enum(SPORT_RANK_TRENDS),
});

export const RankingSummarySchema = z.object({
  overall: OverallRankingSchema,
  bySport: z.array(SportRankingItemSchema),
});

export type RankingSummaryInput = z.infer<typeof RankingSummarySchema>;

export const RankingDetailsSummarySchema = z.object({
  level: z.number().int().min(1).max(25),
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
  level: z.number().int().min(1).max(25),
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
  level: z.number().int().min(1).max(25),
  title: z.string().min(1),
  universe: z.enum(RANK_UNIVERSES),
  minPoints: z.number().int().nonnegative(),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  reachedAt: z.string().min(1),
});

export const RankingNextTierPlanSchema = z.object({
  nextLevel: z.number().int().min(2).max(25).nullable(),
  nextTitle: z.string().min(1).nullable(),
  pointsRemaining: z.number().int().nonnegative(),
  estimatedWeeksAtCurrentPace: z.number().positive().nullable(),
  actionableSteps: z.array(z.string().min(1)).min(1),
});

export const RankingDetailsSchema = z.object({
  summary: RankingDetailsSummarySchema,
  pillarsBreakdown: z.array(RankingPillarBreakdownItemSchema).min(4).max(5),
  highlights: RankingHighlightsSchema,
  sportContributions: z.array(RankingSportContributionSchema),
  recentPointsTimeline: z.array(RankingTimelineEventSchema).max(20),
  unlockedMilestones: z.array(RankingUnlockedMilestoneSchema).min(1),
  nextTierPlan: RankingNextTierPlanSchema,
});

export type RankingDetailsInput = z.infer<typeof RankingDetailsSchema>;
