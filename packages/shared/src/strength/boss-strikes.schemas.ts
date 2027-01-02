import { z } from 'zod';
import {
  PROGRESSION_ACTIONS,
  BOSS_STRIKE_MODES,
  BOSS_STRIKE_CONDITION_TYPES,
  BOSS_STRIKES_STATUSES,
} from './boss-strikes.types.js';

export const ProgressionActionSchema = z.enum(PROGRESSION_ACTIONS);

export const ExerciseProgressionGuideSchema = z.object({
  exerciseId: z.string().min(1),
  referenceSessionDate: z.string().nullable().optional(),
  lastPerformanceSummary: z.string().max(180).optional(),
  targetLoadKg: z.number().min(0).nullable().optional(),
  targetReps: z.number().int().min(1).max(100).nullable().optional(),
  progressionAction: z.enum(['increase_load', 'increase_reps', 'consolidate', 'first_time']).optional(),
  rationaleTag: z.string().max(60).optional(),
  exerciseKey: z.string().min(1).optional(),
  action: ProgressionActionSchema,
  lastSummary: z.string().max(180),
  targetSummary: z.string().max(220),
  lastBestWeightKg: z.number().min(0).nullable(),
  lastAvgReps: z.number().min(0).nullable(),
  lastAvgRpe: z.number().min(1).max(10).nullable(),
  lastValidVolumeKg: z.number().min(0),
  suggestedWeightKg: z.number().min(0).nullable(),
  suggestedRepsMin: z.number().int().min(1).max(100).nullable(),
  suggestedRepsMax: z.number().int().min(1).max(100).nullable(),
  blockedByInjury: z.boolean(),
  injuryReason: z.string().max(160).nullable().optional(),
  safeMaxWeightKg: z.number().min(0).nullable().optional(),
  safeMaxReps: z.number().int().min(1).max(100).nullable().optional(),
  safeTargetVolumeKg: z.number().min(0).nullable().optional(),
});

export const BossStrikeModeSchema = z.enum(BOSS_STRIKE_MODES);

export const BossStrikeConditionTypeSchema = z.enum(BOSS_STRIKE_CONDITION_TYPES);

export const BossStrikesStatusSchema = z.enum(BOSS_STRIKES_STATUSES);

export const BossStrikeSchema = z.object({
  id: z.string().min(1).max(80),
  exerciseEntryId: z.string().min(1),
  exerciseId: z.string().min(1).optional(),
  exerciseKey: z.string().min(1).optional(),
  exerciseName: z.string().min(1).max(200),
  conditionType: BossStrikeConditionTypeSchema,
  title: z.string().min(1).max(90),
  taunt: z.string().min(1).max(140),
  targetWeightKg: z.number().min(0).nullable().optional(),
  targetReps: z.number().int().min(1).max(100).nullable().optional(),
  maxRpe: z.number().min(1).max(10).nullable().optional(),
  targetVolumeKg: z.number().min(0).nullable().optional(),
  damagePct: z.number().min(0).max(25),
  bonusXp: z.number().int().min(0).max(40),
});

export const SessionBattleResultSummarySchema = z.object({
  mode: BossStrikeModeSchema,
  bossName: z.string().max(120),
  shadowReferenceVolumeKg: z.number().min(0),
  currentValidVolumeKg: z.number().min(0),
  shadowDeltaKg: z.number(),
  surpassedShadow: z.boolean(),
  hitsLanded: z.number().int().min(0),
  missedStrikesCount: z.number().int().min(0),
  totalStrikes: z.number().int().min(0),
  appliedDamagePct: z.number().min(0).max(100),
  appliedHealPct: z.number().min(0).max(100),
  appliedNetHpDeltaPct: z.number().min(-100).max(100),
  healBlockedByReadinessShield: z.boolean(),
  healBlockedByFullHp: z.boolean(),
  flankFloorClamped: z.boolean(),
  appliedBonusXp: z.number().int().min(0).max(40),
  bossHpBefore: z.number().min(0).max(100),
  bossHpAfter: z.number().min(0).max(100),
  bossDefeated: z.boolean(),
  leveledUp: z.boolean(),
});

export const SessionBattleSnapshotSchema = z.object({
  mode: BossStrikeModeSchema,
  bossGateId: z.string().nullable(),
  bossName: z.string().min(1).max(120),
  bossSubtitle: z.string().max(160),
  bossSportSlug: z.string().nullable(),
  bossUniverse: z.string().nullable().optional(),
  bossEra: z.number().int().min(1).max(5).nullable().optional(),
  initialHpPct: z.number().min(0).max(100),
  maxSessionDamageCapPct: z.number().min(0).max(25),
  minFloorHpPct: z.number().min(0).max(100),
  healPerMissedStrikePct: z.number().min(0).max(10),
  maxSessionHealCapPct: z.number().min(0).max(25),
  readinessShieldActive: z.boolean(),
  readinessAtStart: z.number().min(0).max(100).nullable().optional(),
  maxSessionBonusXp: z.number().int().min(0).max(40),
  shadowReferenceVolumeKg: z.number().min(0),
  shadowSourceLabel: z.string().max(80).nullable(),
  strikesStatus: BossStrikesStatusSchema,
  generatedAt: z.string().nullable(),
  strikes: z.array(BossStrikeSchema),
  appliedAt: z.string().nullable().optional(),
  appliedDamagePct: z.number().min(0).max(100).optional(),
  appliedHealPct: z.number().min(0).max(100).optional(),
  appliedNetHpDeltaPct: z.number().min(-100).max(100).optional(),
  appliedBonusXp: z.number().int().min(0).max(40).optional(),
  shadowDeltaKg: z.number().optional(),
  battleResult: SessionBattleResultSummarySchema.nullable().optional(),
});

/** Schema estrito da resposta JSON esperada do Gemini ao gerar Boss Strikes */
export const GeneratedBossStrikesAIResponseSchema = z.object({
  strikes: z
    .array(
      z.object({
        exerciseEntryId: z.string().min(1),
        conditionType: BossStrikeConditionTypeSchema,
        title: z.string().min(3).max(90),
        taunt: z.string().min(3).max(140),
        targetWeightKg: z.number().min(0).nullable().optional(),
        targetReps: z.number().int().min(1).max(100).nullable().optional(),
        maxRpe: z.number().min(5).max(10).nullable().optional(),
        targetVolumeKg: z.number().min(0).nullable().optional(),
        damagePct: z.number().min(0).max(15).optional(),
        bonusXp: z.number().int().min(0).max(20).optional(),
      })
    )
    .min(1)
    .max(4),
});

export type GeneratedBossStrikesAIResponse = z.infer<typeof GeneratedBossStrikesAIResponseSchema>;
