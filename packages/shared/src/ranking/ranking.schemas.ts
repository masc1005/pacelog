import { z } from 'zod';
import {
  RANK_EMBLEM_KEYS,
  RANK_TIER_CODES,
  SPORT_RANK_TRENDS,
} from './ranking.types.js';

export const RankingTierSchema = z.object({
  code: z.enum(RANK_TIER_CODES),
  title: z.string().min(1),
  shortLabel: z.string().min(1),
  archetypeName: z.string().min(1),
  tagline: z.string().min(1),
  minPoints: z.number().int().nonnegative(),
  maxPoints: z.number().int().nonnegative().nullable(),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  emblemKey: z.enum(RANK_EMBLEM_KEYS),
});

export const RankingPointsBreakdownSchema = z.object({
  consistencyPoints: z.number().nonnegative(),
  volumePoints: z.number().nonnegative(),
  progressionPoints: z.number().nonnegative(),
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
