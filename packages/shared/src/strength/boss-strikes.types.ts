export const PROGRESSION_ACTIONS = ['increase_load', 'increase_reps', 'consolidate', 'establish_baseline'] as const;

export type ProgressionAction = (typeof PROGRESSION_ACTIONS)[number];

export interface ExerciseProgressionGuide {
  /** ID da entrada do exercício na sessão ativa (StrengthExerciseEntry.id) */
  exerciseId: string;
  referenceSessionDate?: string | null;
  lastPerformanceSummary?: string;
  targetLoadKg?: number | null;
  targetReps?: number | null;
  progressionAction?: 'increase_load' | 'increase_reps' | 'consolidate' | 'first_time';
  rationaleTag?: string;
  /** Chave canônica do exercício na biblioteca (fallback de lookup) */
  exerciseKey?: string;
  action: ProgressionAction;
  lastSummary: string;
  targetSummary: string;
  lastBestWeightKg: number | null;
  lastAvgReps: number | null;
  lastAvgRpe: number | null;
  lastValidVolumeKg: number;
  suggestedWeightKg: number | null;
  suggestedRepsMin: number | null;
  suggestedRepsMax: number | null;
  blockedByInjury: boolean;
  injuryReason?: string | null;
  /** Limites numéricos seguros pré-calculados para guardrail da IA nos Boss Strikes */
  safeMaxWeightKg?: number | null;
  safeMaxReps?: number | null;
  safeTargetVolumeKg?: number | null;
}

export const BOSS_STRIKE_MODES = ['direct', 'flank', 'xp_shadow'] as const;
export type BossStrikeMode = (typeof BOSS_STRIKE_MODES)[number];

export const BOSS_STRIKE_CONDITION_TYPES = [
  'SET_LOAD_AND_REPS',
  'SET_REP_BREAKTHROUGH',
  'SET_CONTROLLED_RPE',
  'EXERCISE_VOLUME_TARGET',
] as const;
export type BossStrikeConditionType = (typeof BOSS_STRIKE_CONDITION_TYPES)[number];

export const BOSS_STRIKES_STATUSES = ['idle', 'ready', 'unavailable'] as const;
export type BossStrikesStatus = (typeof BOSS_STRIKES_STATUSES)[number];

export interface BossStrike {
  id: string;
  /** ID da entrada do exercício na sessão ativa */
  exerciseEntryId: string;
  /** Alias opcional de compatibilidade para lookup */
  exerciseId?: string;
  exerciseKey?: string;
  exerciseName: string;
  conditionType: BossStrikeConditionType;
  title: string;
  taunt: string;
  targetWeightKg?: number | null;
  targetReps?: number | null;
  maxRpe?: number | null;
  targetVolumeKg?: number | null;
  damagePct: number;
  bonusXp: number;
}

export interface SessionBattleResultSummary {
  mode: BossStrikeMode;
  bossName: string;
  shadowReferenceVolumeKg: number;
  currentValidVolumeKg: number;
  shadowDeltaKg: number;
  surpassedShadow: boolean;
  hitsLanded: number;
  missedStrikesCount: number;
  totalStrikes: number;
  appliedDamagePct: number;
  appliedHealPct: number;
  appliedNetHpDeltaPct: number;
  healBlockedByReadinessShield: boolean;
  healBlockedByFullHp: boolean;
  flankFloorClamped: boolean;
  appliedBonusXp: number;
  bossHpBefore: number;
  bossHpAfter: number;
  bossDefeated: boolean;
  leveledUp: boolean;
}

export interface SessionBattleSnapshot {
  mode: BossStrikeMode;
  bossGateId: string | null;
  bossName: string;
  bossSubtitle: string;
  bossSportSlug: string | null;
  bossUniverse?: string | null;
  bossEra?: number | null;
  initialHpPct: number;
  maxSessionDamageCapPct: number;
  minFloorHpPct: number;
  healPerMissedStrikePct: number;
  maxSessionHealCapPct: number;
  readinessShieldActive: boolean;
  readinessAtStart?: number | null;
  maxSessionBonusXp: number;
  shadowReferenceVolumeKg: number;
  shadowSourceLabel: string | null;
  strikesStatus: BossStrikesStatus;
  generatedAt: string | null;
  strikes: BossStrike[];
  appliedAt?: string | null;
  appliedDamagePct?: number;
  appliedHealPct?: number;
  appliedNetHpDeltaPct?: number;
  appliedBonusXp?: number;
  shadowDeltaKg?: number;
  battleResult?: SessionBattleResultSummary | null;
}

export interface ShadowDeltaEvaluation {
  currentValidVolumeKg: number;
  shadowReferenceVolumeKg: number;
  deltaKg: number;
  progressPercent: number;
  surpassedShadow: boolean;
}

export interface EvaluatedBossStrikeItem {
  strike: BossStrike;
  completed: boolean;
  progressText: string;
}

export interface BossStrikesEvaluation {
  strikes: EvaluatedBossStrikeItem[];
  hitsLanded: number;
  missedStrikesCount: number;
  totalStrikes: number;
  effectiveDamagePct: number;
  effectiveHealPct: number;
  potentialMissedHealPct: number;
  netHpDeltaPct: number;
  projectedHpPct: number;
  flankFloorClamped: boolean;
  isKnockout: boolean;
  healBlockedByReadinessShield: boolean;
  healBlockedByFullHp: boolean;
  effectiveBonusXp: number;
}
