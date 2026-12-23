import type { RankUniverse } from './ranking.types.js';

export const BOSS_CONDITION_TYPES = [
  'STRENGTH_SESSION_VOLUME_KG',
  'STRENGTH_ACCUMULATED_VOLUME_KG',
  'STRENGTH_DENSITY_KG_MIN',
  'STRENGTH_VALID_SETS_COUNT',
  'BOXING_ROUNDS_SINGLE_SESSION',
  'BOXING_ROUNDS_ACCUMULATED',
  'JIUJITSU_ROLLS_OR_DURATION',
  'RUNNING_DISTANCE_KM',
  'RUNNING_PACE_UNDER',
  'CYCLING_DISTANCE_OR_DURATION',
  'SWIMMING_DISTANCE_M',
  'FITDANCE_DURATION_OR_SONGS',
  'ANY_SPORT_SRPE_LOAD_AU',
  'ANY_SPORT_DURATION_RPE',
  'SPORT_SESSIONS_IN_WINDOW',
] as const;

export type BossConditionType = (typeof BOSS_CONDITION_TYPES)[number];

export const BOSS_CONDITION_MODES = [
  'single_session',
  'accumulated',
  'pace_under',
  'sessions_count',
] as const;

export type BossConditionMode = (typeof BOSS_CONDITION_MODES)[number];

export const BOSS_DIFFICULTY_TIERS = [
  'moderado',
  'dificil',
  'elite',
  'brutal',
  'lendario',
] as const;

export type BossDifficultyTier = (typeof BOSS_DIFFICULTY_TIERS)[number];

export const BOSS_GATE_STATUSES = ['ACTIVE', 'DEFEATED', 'REROLLED'] as const;
export type BossGateStatus = (typeof BOSS_GATE_STATUSES)[number];

export const BOSS_STATUSES = ['ACTIVE', 'DEFEATED', 'PENDING_SPAWN', 'NONE'] as const;
export type BossStatus = (typeof BOSS_STATUSES)[number];

export const BOSS_GATE_KEY_STATUSES = [
  'IN_PROGRESS',
  'GATE_OPEN',
  'GATE_LOCKED',
  'MAX_LEVEL',
] as const;
export type BossGateKeyStatus = (typeof BOSS_GATE_KEY_STATUSES)[number];

export const BOSS_REROLL_REASONS = [
  'injury_conflict',
  'inactive_sport',
  'weekly_tactical',
  'cooldown',
] as const;
export type BossRerollReason = (typeof BOSS_REROLL_REASONS)[number];

export interface BossDifficultyProfile {
  era: 1 | 2 | 3 | 4 | 5;
  tier: BossDifficultyTier;
  label: string;
  badge: string;
  isEraMilestone: boolean;
  overloadMinMultiplier: number;
  overloadMaxMultiplier: number;
  /** Trava fisiológica: máximo de +20% sobre a baseline em metas de sessão única */
  singleSessionMaxCapMultiplier: number;
  conditionsCount: 1 | 2 | 3;
  sportsToDrawCount: 1 | 2;
  minRpeGate: number;
  windowDays: number | null;
}

export interface BossConditionDTO {
  id: string;
  type: BossConditionType;
  sportSlug: string;
  sportName: string;
  label: string;
  targetValue: number;
  currentValue: number;
  progressPercent: number;
  completed: boolean;
  minRpe?: number;
  minDistanceKm?: number;
  partialHitNote?: string | null;
  unit: string;
  mode: BossConditionMode;
  minAllowedTarget: number;
  maxAllowedTarget: number;
}

export interface ActiveBossGateDTO {
  id: string;
  status: 'ACTIVE';
  /** Patamar atual do atleta que gerou a identidade/tema deste Guardião */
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
  bankedXp: number;
  gateMinPoints: number;
  windowDays: number | null;
  spawnedAt: string;
  expiresAt: string | null;
  canReroll: boolean;
  rerollReason: BossRerollReason;
  nextRerollAvailableAt: string | null;
  conditions: BossConditionDTO[];
}

export interface DefeatedBossConditionSnapshot {
  label: string;
  sportName: string;
  targetValue: number;
  currentValue: number;
  unit: string;
}

export interface DefeatedBossSummaryDTO {
  id: string;
  sourceTierLevel: number;
  sourceTierTitle: string;
  sourceUniverse: RankUniverse;
  lockedLevel: number;
  targetLevel: number;
  targetTierTitle: string;
  universe: RankUniverse;
  bossName: string;
  bossTitle: string;
  difficultyTier: BossDifficultyTier;
  difficultyBadge: string;
  isEraMilestone: boolean;
  drawnSports: string[];
  drawnSportNames: string[];
  lore?: string;
  defeatNarrative?: string | null;
  defeatNarrativeModelUsed?: string | null;
  completedConditions?: DefeatedBossConditionSnapshot[];
  defeatedAt: string;
  decisiveSessionIds: string[];
  unlockedBankedXp: number;
}

export interface BossDefeatedEventDTO {
  bossId: string;
  bossName: string;
  bossTitle: string;
  difficultyBadge: string;
  drawnSportNames: string[];
  /** true se o XP já estava em 100% e promoveu imediatamente; false se apenas abriu o portão */
  promoted: boolean;
  previousLevel: number;
  previousTitle: string;
  newLevel: number;
  newTitle: string;
  accentColor: string;
  universe: RankUniverse;
  unlockedBankedXp: number;
  defeatNarrative?: string | null;
  defeatedAt: string;
}
