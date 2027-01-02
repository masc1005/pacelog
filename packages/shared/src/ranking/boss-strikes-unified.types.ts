import type { BossStrikeMode } from '../strength/boss-strikes.types.js';

export type UnifiedStrikeActivity = 'strength' | 'running' | 'cycling' | 'agenda';

export type UnifiedStrikeComparator = 'gte' | 'lte';

export interface StrikeMetricOption {
  metricKey: string;
  currentValue: number;
  targetValue: number;
  unit: string;
  comparator?: UnifiedStrikeComparator;
}

export interface UnifiedStrikeCandidate {
  id: string;
  activity: UnifiedStrikeActivity;
  metricKey: string;
  targetValue: number;
  comparator: UnifiedStrikeComparator;
  unit: string;
  effectPct: number;
  effectXp: number;
}

export interface StrikeCandidatePoolInput {
  activity: UnifiedStrikeActivity;
  mode: BossStrikeMode;
  metrics: readonly StrikeMetricOption[];
}

export interface EvaluatedUnifiedStrike {
  candidate: UnifiedStrikeCandidate;
  completed: boolean;
  currentValue: number;
}

export interface UnifiedStrikeProgress {
  strikes: EvaluatedUnifiedStrike[];
  hitsLanded: number;
  missedStrikesCount: number;
  totalStrikes: number;
}

export interface SessionStrikeSettlementInput {
  mode: BossStrikeMode;
  initialBossHpPct: number;
  readinessAtStart: number | null;
  strikes: readonly Pick<UnifiedStrikeCandidate, 'id' | 'effectPct' | 'effectXp'>[];
  completedCandidateIds: readonly string[];
  baseDamagePct?: number;
}

export interface SessionStrikeSettlement {
  mode: BossStrikeMode;
  hitsLanded: number;
  missedStrikesCount: number;
  appliedDamagePct: number;
  appliedHealPct: number;
  appliedBonusXp: number;
  initialBossHpPct: number;
  finalBossHpPct: number;
  healBlockedByFullHp: boolean;
  healBlockedByKnockout: boolean;
  healBlockedByReadinessShield: boolean;
  flankFloorClamped: boolean;
  bossDefeated: boolean;
}
