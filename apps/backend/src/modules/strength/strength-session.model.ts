import mongoose, { Schema, Document } from 'mongoose';
import {
  SET_STATUSES,
  STRENGTH_SET_TYPES,
  LOAD_UNITS,
  STRENGTH_SESSION_STATUSES,
  EXERCISE_ENTRY_ROLES,
  STIMULUS_GOALS,
  STRENGTH_RPE_SOURCES,
  PROGRESSION_ACTIONS,
  BOSS_STRIKE_MODES,
  BOSS_STRIKE_CONDITION_TYPES,
  BOSS_STRIKES_STATUSES,
  EXERCISE_SUBSTITUTION_REASONS,
  type StrengthSessionStatus,
  type SetStatus,
  type StrengthSetType,
  type LoadUnit,
  type ExerciseEntryRole,
  type StimulusGoal,
  type StrengthRpeSource,
  type ExerciseProgressionGuide,
  type BossStrike,
  type SessionBattleSnapshot,
  type SessionBattleResultSummary,
  type ExerciseSubstitutionReason,
} from '@pacelog/shared';

export interface IStrengthSetDocument {
  id: string;
  setNumber: number;
  status: SetStatus;
  type: StrengthSetType;

  reps?: number;
  load?: number;
  loadUnit: LoadUnit;

  durationSeconds?: number;
  restSeconds?: number;
  rir?: number;
  rpe?: number;

  notes?: string;
  completedAt?: Date;
}

export interface IStrengthExerciseEntryDocument {
  id: string;
  exerciseKey: string;
  exerciseNameSnapshot: string;
  primaryMuscleGroup?: string;
  equipment?: string;
  order: number;
  role?: ExerciseEntryRole;
  stimulusGoal?: StimulusGoal;
  substitutedFrom?: {
    exerciseKey: string;
    exerciseNameSnapshot: string;
    reason?: ExerciseSubstitutionReason;
  };
  notes?: string;
  sets: IStrengthSetDocument[];
}

const strengthSetSchema = new Schema<IStrengthSetDocument>(
  {
    id: { type: String, required: true },
    setNumber: { type: Number, required: true },
    status: {
      type: String,
      enum: SET_STATUSES,
      required: true,
      default: 'planned',
    },
    type: {
      type: String,
      enum: STRENGTH_SET_TYPES,
      required: true,
      default: 'working',
    },

    reps: { type: Number, min: 1 },
    load: { type: Number, min: 0 },
    loadUnit: { type: String, enum: LOAD_UNITS, required: true, default: 'kg' },

    durationSeconds: { type: Number, min: 1 },
    restSeconds: { type: Number, min: 0 },
    rir: { type: Number, min: 0, max: 20 },
    rpe: { type: Number, min: 1, max: 10 },

    notes: { type: String, maxlength: 500 },
    completedAt: { type: Date },
  },
  { _id: false }
);

const strengthExerciseEntrySchema = new Schema<IStrengthExerciseEntryDocument>(
  {
    id: { type: String, required: true },
    exerciseKey: { type: String, required: true, index: true },
    exerciseNameSnapshot: { type: String, required: true, maxlength: 200 },
    primaryMuscleGroup: { type: String, maxlength: 100 },
    equipment: { type: String, maxlength: 100 },
    order: { type: Number, required: true, min: 0 },
    role: { type: String, enum: EXERCISE_ENTRY_ROLES, default: 'primary' },
    stimulusGoal: { type: String, enum: STIMULUS_GOALS },
    substitutedFrom: {
      type: new Schema(
        {
          exerciseKey: { type: String, required: true },
          exerciseNameSnapshot: {
            type: String,
            required: true,
            maxlength: 200,
          },
          reason: { type: String, enum: EXERCISE_SUBSTITUTION_REASONS },
        },
        { _id: false }
      ),
      default: undefined,
    },
    notes: { type: String, maxlength: 500 },
    sets: { type: [strengthSetSchema], default: [] },
  },
  { _id: false }
);

const exerciseProgressionGuideSubSchema = new Schema<ExerciseProgressionGuide>(
  {
    exerciseId: { type: String, required: true },
    referenceSessionDate: { type: String, default: null },
    lastPerformanceSummary: { type: String, maxlength: 180 },
    targetLoadKg: { type: Number, default: null },
    targetReps: { type: Number, min: 1, max: 100, default: null },
    progressionAction: {
      type: String,
      enum: ['increase_load', 'increase_reps', 'consolidate', 'first_time'],
    },
    rationaleTag: { type: String, maxlength: 60 },
    exerciseKey: { type: String },
    action: { type: String, enum: PROGRESSION_ACTIONS, required: true },
    lastSummary: { type: String, required: true, maxlength: 180 },
    targetSummary: { type: String, required: true, maxlength: 220 },
    lastBestWeightKg: { type: Number, default: null },
    lastAvgReps: { type: Number, default: null },
    lastAvgRpe: { type: Number, default: null },
    lastValidVolumeKg: { type: Number, required: true, default: 0 },
    suggestedWeightKg: { type: Number, default: null },
    suggestedRepsMin: { type: Number, default: null },
    suggestedRepsMax: { type: Number, default: null },
    blockedByInjury: { type: Boolean, required: true, default: false },
    injuryReason: { type: String, default: null },
    safeMaxWeightKg: { type: Number, default: null },
    safeMaxReps: { type: Number, default: null },
    safeTargetVolumeKg: { type: Number, default: null },
  },
  { _id: false }
);

const bossStrikeSubSchema = new Schema<BossStrike>(
  {
    id: { type: String, required: true },
    exerciseEntryId: { type: String, required: true },
    exerciseId: { type: String },
    exerciseKey: { type: String },
    exerciseName: { type: String, required: true, maxlength: 200 },
    conditionType: {
      type: String,
      enum: BOSS_STRIKE_CONDITION_TYPES,
      required: true,
    },
    title: { type: String, required: true, maxlength: 90 },
    taunt: { type: String, required: true, maxlength: 140 },
    targetWeightKg: { type: Number, default: null },
    targetReps: { type: Number, default: null },
    maxRpe: { type: Number, default: null },
    targetVolumeKg: { type: Number, default: null },
    damagePct: { type: Number, required: true, min: 0, max: 25 },
    bonusXp: { type: Number, required: true, min: 0, max: 40 },
  },
  { _id: false }
);

const sessionBattleResultSubSchema = new Schema<SessionBattleResultSummary>(
  {
    mode: { type: String, enum: BOSS_STRIKE_MODES, required: true },
    bossName: { type: String, required: true },
    shadowReferenceVolumeKg: { type: Number, required: true, default: 0 },
    currentValidVolumeKg: { type: Number, required: true, default: 0 },
    shadowDeltaKg: { type: Number, required: true, default: 0 },
    surpassedShadow: { type: Boolean, required: true, default: false },
    hitsLanded: { type: Number, required: true, default: 0 },
    missedStrikesCount: { type: Number, required: true, default: 0 },
    totalStrikes: { type: Number, required: true, default: 0 },
    appliedDamagePct: { type: Number, required: true, default: 0 },
    appliedHealPct: { type: Number, required: true, default: 0 },
    appliedNetHpDeltaPct: { type: Number, required: true, default: 0 },
    healBlockedByReadinessShield: {
      type: Boolean,
      required: true,
      default: false,
    },
    healBlockedByFullHp: { type: Boolean, required: true, default: false },
    flankFloorClamped: { type: Boolean, required: true, default: false },
    appliedBonusXp: { type: Number, required: true, default: 0 },
    bossHpBefore: { type: Number, required: true, default: 0 },
    bossHpAfter: { type: Number, required: true, default: 0 },
    bossDefeated: { type: Boolean, required: true, default: false },
    leveledUp: { type: Boolean, required: true, default: false },
  },
  { _id: false }
);

const sessionBattleSnapshotSubSchema = new Schema<SessionBattleSnapshot>(
  {
    mode: { type: String, enum: BOSS_STRIKE_MODES, required: true },
    bossGateId: { type: String, default: null },
    bossName: { type: String, required: true, maxlength: 120 },
    bossSubtitle: { type: String, required: true, maxlength: 160, default: '' },
    bossSportSlug: { type: String, default: null },
    bossUniverse: { type: String, default: null },
    bossEra: { type: Number, default: null },
    initialHpPct: { type: Number, required: true, min: 0, max: 100 },
    maxSessionDamageCapPct: { type: Number, required: true, min: 0, max: 25 },
    minFloorHpPct: { type: Number, required: true, min: 0, max: 100 },
    healPerMissedStrikePct: {
      type: Number,
      required: true,
      min: 0,
      max: 10,
      default: 0,
    },
    maxSessionHealCapPct: {
      type: Number,
      required: true,
      min: 0,
      max: 25,
      default: 0,
    },
    readinessShieldActive: { type: Boolean, required: true, default: false },
    readinessAtStart: { type: Number, min: 0, max: 100, default: null },
    maxSessionBonusXp: {
      type: Number,
      required: true,
      min: 0,
      max: 40,
      default: 0,
    },
    shadowReferenceVolumeKg: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    shadowSourceLabel: { type: String, default: null },
    strikesStatus: {
      type: String,
      enum: BOSS_STRIKES_STATUSES,
      required: true,
      default: 'idle',
    },
    generatedAt: { type: String, default: null },
    strikes: { type: [bossStrikeSubSchema], default: [] },
    appliedAt: { type: String, default: null },
    appliedDamagePct: { type: Number },
    appliedHealPct: { type: Number },
    appliedNetHpDeltaPct: { type: Number },
    appliedBonusXp: { type: Number },
    shadowDeltaKg: { type: Number },
    battleResult: { type: sessionBattleResultSubSchema, default: null },
  },
  { _id: false }
);

export interface IActiveStrengthSessionDocument extends Document {
  userId: string;
  sportKey: 'strength';
  status: StrengthSessionStatus;

  startedAt: Date;
  pausedAt?: Date;
  totalPausedSeconds: number;
  lastActivityAt: Date;

  exercises: IStrengthExerciseEntryDocument[];
  progressionGuides?: ExerciseProgressionGuide[];
  battleSnapshot?: SessionBattleSnapshot | null;
  battleResult?: SessionBattleResultSummary | null;
  notes?: string;
  templateId?: string;
  routinePlanId?: string;

  /** Versão monotônica para detecção de conflito entre dispositivos */
  clientVersion: number;
  /** IDs de operações já processadas (idempotência) */
  processedOperationIds: string[];

  // Métricas calculadas ao finalizar
  finishedAt?: Date;
  durationSeconds?: number;
  totalSets?: number;
  completedSets?: number;
  totalReps?: number;
  totalVolumeKg?: number | null;
  primaryVolumeKg?: number | null;
  stimulusVolumeKg?: number | null;
  primaryValidSets?: number;
  stimulusValidSets?: number;
  primaryMuscleGroups?: string[];
  estimatedOneRepMax?: number;
  rpe?: number;
  rpeSource?: StrengthRpeSource;
  sRPE?: number | null;

  createdAt: Date;
  updatedAt: Date;
}

const activeStrengthSessionSchema = new Schema<IActiveStrengthSessionDocument>(
  {
    userId: { type: String, required: true, index: true },
    sportKey: { type: String, default: 'strength', immutable: true },
    status: {
      type: String,
      enum: STRENGTH_SESSION_STATUSES,
      default: 'active',
    },

    startedAt: { type: Date, required: true, default: Date.now },
    pausedAt: { type: Date },
    totalPausedSeconds: { type: Number, default: 0, min: 0 },
    lastActivityAt: { type: Date, default: Date.now },

    exercises: { type: [strengthExerciseEntrySchema], default: [] },
    progressionGuides: {
      type: [exerciseProgressionGuideSubSchema],
      default: undefined,
    },
    battleSnapshot: { type: sessionBattleSnapshotSubSchema, default: null },
    battleResult: { type: sessionBattleResultSubSchema, default: null },
    notes: { type: String, maxlength: 1000 },
    templateId: { type: String, index: true },
    routinePlanId: { type: String, index: true },

    clientVersion: { type: Number, default: 0 },
    processedOperationIds: { type: [String], default: [] },

    // Preenchidos na finalização ou edição
    finishedAt: { type: Date },
    durationSeconds: { type: Number, min: 0 },
    totalSets: { type: Number, min: 0 },
    completedSets: { type: Number, min: 0 },
    totalReps: { type: Number, min: 0 },
    totalVolumeKg: { type: Number, default: null },
    primaryVolumeKg: { type: Number, default: null },
    stimulusVolumeKg: { type: Number, default: null },
    primaryValidSets: { type: Number, min: 0 },
    stimulusValidSets: { type: Number, min: 0 },
    primaryMuscleGroups: { type: [String], default: undefined },
    estimatedOneRepMax: { type: Number },
    rpe: { type: Number, min: 1, max: 10 },
    rpeSource: { type: String, enum: STRENGTH_RPE_SOURCES },
    sRPE: { type: Number, min: 0, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: any) => {
        ret.id = ret._id ? ret._id.toString() : ret.id;
        delete ret._id;
        delete ret.__v;
        // Não expor lista interna de operações
        delete ret.processedOperationIds;
        return ret;
      },
    },
  }
);

// Garante que cada usuário tenha no máximo uma sessão ativa por vez
activeStrengthSessionSchema.index(
  { userId: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['active', 'paused', 'finishing'] },
    },
  }
);

// Listagem cronológica eficiente por usuário
activeStrengthSessionSchema.index({ userId: 1, startedAt: -1 });

export const ActiveStrengthSessionModel = mongoose.model<IActiveStrengthSessionDocument>(
  'ActiveStrengthSession',
  activeStrengthSessionSchema
);
