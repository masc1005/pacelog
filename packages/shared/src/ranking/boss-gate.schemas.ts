import { z } from 'zod';
import { RANK_UNIVERSES } from './ranking.types.js';
import {
  BOSS_CONDITION_MODES,
  BOSS_CONDITION_TYPES,
  BOSS_DIFFICULTY_TIERS,
  BOSS_GATE_KEY_STATUSES,
  BOSS_REROLL_REASONS,
  BOSS_STATUSES,
} from './boss-gate.types.js';

export const BossStatusSchema = z.enum(BOSS_STATUSES);
export const BossGateKeyStatusSchema = z.enum(BOSS_GATE_KEY_STATUSES);

export const BossConditionSchema = z.object({
  id: z.string().min(1),
  type: z.enum(BOSS_CONDITION_TYPES),
  sportSlug: z.string().min(1),
  sportName: z.string().min(1),
  label: z.string().min(1),
  targetValue: z.number().positive(),
  currentValue: z.number().nonnegative(),
  progressPercent: z.number().min(0).max(100),
  completed: z.boolean(),
  minRpe: z.number().min(1).max(10).optional(),
  minDistanceKm: z.number().positive().optional(),
  partialHitNote: z.string().nullable().optional(),
  unit: z.string().min(1),
  mode: z.enum(BOSS_CONDITION_MODES),
  minAllowedTarget: z.number().positive(),
  maxAllowedTarget: z.number().positive(),
});

export const ActiveBossGateSchema = z.object({
  id: z.string().min(1),
  status: z.literal('ACTIVE'),
  sourceTierLevel: z.number().int().min(1),
  sourceTierTitle: z.string().min(1),
  sourceUniverse: z.enum(RANK_UNIVERSES),
  lockedLevel: z.number().int().min(1),
  targetLevel: z.number().int().min(2),
  targetTierTitle: z.string().min(1),
  universe: z.enum(RANK_UNIVERSES),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  era: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  difficultyTier: z.enum(BOSS_DIFFICULTY_TIERS),
  difficultyBadge: z.string().min(1),
  isEraMilestone: z.boolean(),
  bossName: z.string().min(1),
  bossTitle: z.string().min(1),
  drawnSports: z.array(z.string().min(1)).min(1),
  drawnSportNames: z.array(z.string().min(1)).min(1),
  lore: z.string().min(1),
  tacticalTip: z.string().min(1),
  hpRemainingPercent: z.number().min(0).max(100),
  bankedXp: z.number().int().nonnegative(),
  gateMinPoints: z.number().int().nonnegative(),
  windowDays: z.number().int().positive().nullable(),
  spawnedAt: z.string().min(1),
  expiresAt: z.string().nullable(),
  canReroll: z.boolean(),
  rerollReason: z.enum(BOSS_REROLL_REASONS),
  nextRerollAvailableAt: z.string().nullable(),
  conditions: z.array(BossConditionSchema).min(1).max(4),
});

export const DefeatedBossConditionSnapshotSchema = z.object({
  label: z.string().min(1),
  sportName: z.string().min(1),
  targetValue: z.number().nonnegative(),
  currentValue: z.number().nonnegative(),
  unit: z.string().min(1),
});

export const DefeatedBossSummarySchema = z.object({
  id: z.string().min(1),
  sourceTierLevel: z.number().int().min(1),
  sourceTierTitle: z.string().min(1),
  sourceUniverse: z.enum(RANK_UNIVERSES),
  lockedLevel: z.number().int().min(1),
  targetLevel: z.number().int().min(2),
  targetTierTitle: z.string().min(1),
  universe: z.enum(RANK_UNIVERSES),
  bossName: z.string().min(1),
  bossTitle: z.string().min(1),
  difficultyTier: z.enum(BOSS_DIFFICULTY_TIERS),
  difficultyBadge: z.string().min(1),
  isEraMilestone: z.boolean(),
  drawnSports: z.array(z.string().min(1)).min(1),
  drawnSportNames: z.array(z.string().min(1)).min(1),
  lore: z.string().optional(),
  defeatNarrative: z.string().nullable().optional(),
  defeatNarrativeModelUsed: z.string().nullable().optional(),
  completedConditions: z.array(DefeatedBossConditionSnapshotSchema).optional(),
  defeatedAt: z.string().min(1),
  decisiveSessionIds: z.array(z.string().min(1)),
  unlockedBankedXp: z.number().int().nonnegative(),
});

export const BossDefeatedEventSchema = z.object({
  bossId: z.string().min(1),
  bossName: z.string().min(1),
  bossTitle: z.string().min(1),
  difficultyBadge: z.string().min(1),
  drawnSportNames: z.array(z.string().min(1)).min(1),
  promoted: z.boolean(),
  previousLevel: z.number().int().min(1),
  previousTitle: z.string().min(1),
  newLevel: z.number().int().min(2),
  newTitle: z.string().min(1),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  universe: z.enum(RANK_UNIVERSES),
  unlockedBankedXp: z.number().int().nonnegative(),
  defeatNarrative: z.string().nullable().optional(),
  defeatedAt: z.string().min(1),
});

export const AIBossDefeatNarrativeResponseSchema = z.object({
  narrative: z.string().trim().min(20).max(520),
});
export type AIBossDefeatNarrativeResponse = z.infer<typeof AIBossDefeatNarrativeResponseSchema>;

/**
 * Schema estrito validado após geração criativa da IA (Guardrail pós-Gemini).
 */
export const AIBossGenerationResponseSchema = z.object({
  sourceTierLevel: z.number().int().min(1),
  sourceUniverse: z.enum(RANK_UNIVERSES),
  bossName: z.string().trim().min(3).max(80),
  bossTitle: z.string().trim().min(3).max(110),
  difficultyBadge: z.string().trim().min(3).max(50).optional(),
  drawnSports: z.array(z.string().min(1)).min(1),
  lore: z.string().trim().min(10).max(260),
  tacticalTip: z.string().trim().min(10).max(260),
  conditions: z
    .array(
      z.object({
        id: z.string().min(1).optional(),
        type: z.enum(BOSS_CONDITION_TYPES),
        sportSlug: z.string().min(1),
        label: z.string().trim().min(5).max(160),
        targetValue: z.number().positive(),
        minRpe: z.number().min(1).max(10).optional(),
        minDistanceKm: z.number().positive().optional(),
        unit: z.string().min(1).max(30),
        mode: z.enum(BOSS_CONDITION_MODES),
      })
    )
    .min(1)
    .max(4),
});

export type AIBossGenerationResponse = z.infer<typeof AIBossGenerationResponseSchema>;

export const RerollBossInputSchema = z.object({
  reason: z.string().trim().max(160).optional(),
});

export type RerollBossInput = z.infer<typeof RerollBossInputSchema>;
