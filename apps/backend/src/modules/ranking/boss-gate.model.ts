import mongoose, { Document, Schema } from 'mongoose';
import {
  BOSS_CONDITION_MODES,
  BOSS_CONDITION_TYPES,
  BOSS_DIFFICULTY_TIERS,
  RANK_UNIVERSES,
  type BossConditionDTO,
  type BossDifficultyTier,
  type DefeatedBossSummaryDTO,
  type RankUniverse,
} from '@pacelog/shared';

export interface IStoredActiveBoss {
  id: string;
  sourceTierLevel: number;
  sourceTierTitle: string;
  sourceUniverse: RankUniverse;
  lockedLevel: number;
  targetLevel: number;
  targetTierTitle: string;
  universe: RankUniverse;
  accentColor: string;
  era: 1 | 2 | 3 | 4 | 5;
  difficultyTier: BossDifficultyTier;
  difficultyBadge: string;
  isEraMilestone: boolean;
  bossName: string;
  bossTitle: string;
  drawnSports: string[];
  drawnSportNames: string[];
  lore: string;
  tacticalTip: string;
  hpRemainingPercent: number;
  /** Delta acumulado de HP aplicado por Golpes de Série / Contra-Ataques (negativo = dano, positivo = cura) */
  strikeHpDeltaPercent?: number;
  /** Sessões de musculação já aplicadas sobre este Boss (idempotência) */
  appliedStrikeSessions?: Array<{
    sessionId: string;
    mode: 'direct' | 'flank';
    damagePct: number;
    healPct: number;
    netHpDeltaPct: number;
    hitsLanded: number;
    missedStrikesCount: number;
    appliedAt: string;
  }>;
  gateMinPoints: number;
  windowDays: number | null;
  spawnedAt: Date;
  expiresAt: Date | null;
  conditions: BossConditionDTO[];
}

export interface IBossGateProgressDocument extends Document {
  userId: string;
  ladderVersion?: number;
  highestUnlockedLevel: number;
  lastDrawnSports: string[];
  lastRerolledAt: Date | null;
  pendingSpawnForLevel: number | null;
  lastSpawnError: string | null;
  activeBoss: IStoredActiveBoss | null;
  defeatedBosses: DefeatedBossSummaryDTO[];
  lastDefeatedEvent: {
    bossId: string;
    eventPayload: Record<string, any>;
    createdAt: Date;
  } | null;
  createdAt: Date;
  updatedAt: Date;
}

const bossConditionSubSchema = new Schema<BossConditionDTO>(
  {
    id: { type: String, required: true },
    type: { type: String, required: true, enum: BOSS_CONDITION_TYPES },
    sportSlug: { type: String, required: true },
    sportName: { type: String, required: true },
    label: { type: String, required: true },
    targetValue: { type: Number, required: true },
    currentValue: { type: Number, required: true, default: 0 },
    progressPercent: { type: Number, required: true, default: 0 },
    completed: { type: Boolean, required: true, default: false },
    minRpe: { type: Number },
    minDistanceKm: { type: Number },
    partialHitNote: { type: String, default: null },
    unit: { type: String, required: true },
    mode: { type: String, required: true, enum: BOSS_CONDITION_MODES },
    minAllowedTarget: { type: Number, required: true },
    maxAllowedTarget: { type: Number, required: true },
  },
  { _id: false }
);

const activeBossSubSchema = new Schema<IStoredActiveBoss>(
  {
    id: { type: String, required: true },
    sourceTierLevel: { type: Number, required: true, default: 1 },
    sourceTierTitle: { type: String, required: true, default: 'Iniciante' },
    sourceUniverse: { type: String, required: true, enum: RANK_UNIVERSES, default: 'base' },
    lockedLevel: { type: Number, required: true },
    targetLevel: { type: Number, required: true },
    targetTierTitle: { type: String, required: true },
    universe: { type: String, required: true, enum: RANK_UNIVERSES },
    accentColor: { type: String, required: true },
    era: { type: Number, required: true, enum: [1, 2, 3, 4, 5] },
    difficultyTier: { type: String, required: true, enum: BOSS_DIFFICULTY_TIERS },
    difficultyBadge: { type: String, required: true },
    isEraMilestone: { type: Boolean, required: true, default: false },
    bossName: { type: String, required: true },
    bossTitle: { type: String, required: true },
    drawnSports: { type: [String], required: true },
    drawnSportNames: { type: [String], required: true },
    lore: { type: String, required: true },
    tacticalTip: { type: String, required: true },
    hpRemainingPercent: { type: Number, required: true, default: 100 },
    strikeHpDeltaPercent: { type: Number, default: 0 },
    appliedStrikeSessions: {
      type: [
        new Schema(
          {
            sessionId: { type: String, required: true },
            mode: { type: String, enum: ['direct', 'flank'], required: true },
            damagePct: { type: Number, required: true },
            healPct: { type: Number, required: true },
            netHpDeltaPct: { type: Number, required: true },
            hitsLanded: { type: Number, required: true },
            missedStrikesCount: { type: Number, required: true },
            appliedAt: { type: String, required: true },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    gateMinPoints: { type: Number, required: true },
    windowDays: { type: Number, default: null },
    spawnedAt: { type: Date, required: true, default: Date.now },
    expiresAt: { type: Date, default: null },
    conditions: { type: [bossConditionSubSchema], required: true },
  },
  { _id: false }
);

const defeatedBossSubSchema = new Schema<DefeatedBossSummaryDTO>(
  {
    id: { type: String, required: true },
    sourceTierLevel: { type: Number, required: true, default: 1 },
    sourceTierTitle: { type: String, required: true, default: 'Iniciante' },
    sourceUniverse: { type: String, required: true, enum: RANK_UNIVERSES, default: 'base' },
    lockedLevel: { type: Number, required: true },
    targetLevel: { type: Number, required: true },
    targetTierTitle: { type: String, required: true },
    universe: { type: String, required: true, enum: RANK_UNIVERSES },
    bossName: { type: String, required: true },
    bossTitle: { type: String, required: true },
    difficultyTier: { type: String, required: true, enum: BOSS_DIFFICULTY_TIERS },
    difficultyBadge: { type: String, required: true },
    isEraMilestone: { type: Boolean, required: true, default: false },
    drawnSports: { type: [String], required: true },
    drawnSportNames: { type: [String], required: true },
    lore: { type: String },
    defeatNarrative: { type: String, default: null },
    defeatNarrativeModelUsed: { type: String, default: null },
    completedConditions: {
      type: [
        new Schema(
          {
            label: { type: String, required: true },
            sportName: { type: String, required: true },
            targetValue: { type: Number, required: true },
            currentValue: { type: Number, required: true },
            unit: { type: String, required: true },
          },
          { _id: false }
        ),
      ],
      default: undefined,
    },
    defeatedAt: { type: String, required: true },
    decisiveSessionIds: { type: [String], default: [] },
    unlockedBankedXp: { type: Number, required: true, default: 0 },
  },
  { _id: false }
);

const bossGateProgressSchema = new Schema<IBossGateProgressDocument>(
  {
    userId: { type: String, required: true, unique: true, index: true },
    ladderVersion: { type: Number, default: 25 },
    highestUnlockedLevel: { type: Number, required: true, default: 1, min: 1 },
    lastDrawnSports: { type: [String], default: [] },
    lastRerolledAt: { type: Date, default: null },
    pendingSpawnForLevel: { type: Number, default: null },
    lastSpawnError: { type: String, default: null },
    activeBoss: { type: activeBossSubSchema, default: null },
    defeatedBosses: { type: [defeatedBossSubSchema], default: [] },
    lastDefeatedEvent: {
      type: new Schema(
        {
          bossId: { type: String, required: true },
          eventPayload: { type: Schema.Types.Mixed, required: true },
          createdAt: { type: Date, required: true, default: Date.now },
        },
        { _id: false }
      ),
      default: null,
    },
  },
  { timestamps: true }
);

export const BossGateProgressModel = mongoose.model<IBossGateProgressDocument>(
  'BossGateProgress',
  bossGateProgressSchema
);
