import type { GoogleGenAI } from '@google/genai';
import {
  BASE_RANKING_MAX_LEVEL,
  BOSS_TACTICAL_REROLL_COOLDOWN_DAYS,
  doesSportConflictWithSevereInjury,
  getRankingTierByLevel,
  type ActiveBossGateDTO,
  type BossConditionDTO,
  type BossDefeatedEventDTO,
  type BossGateKeyStatus,
  type BossRerollReason,
  type BossStatus,
  type BossStrikeMode,
  type DefeatedBossSummaryDTO,
  type RankingTier,
} from '@pacelog/shared';
import { HttpError } from '../../utils/httpError.js';
import { scopedFilter } from '../../utils/scopedQuery.js';
import { InjuryModel } from '../injuries/injury.model.js';
import { ProfileModel } from '../profile/profile.model.js';
import {
  BossGateProgressModel,
  type IBossGateProgressDocument,
  type IStoredActiveBoss,
} from './boss-gate.model.js';
import {
  BossAISpawnUnavailableError,
  generateBossDefeatNarrative,
  generateBossGateChallenge,
  type ActiveSportCandidate,
  type BossCalibrationSessionItem,
  type BossInjuryContextItem,
  type BossRankingContextInput,
  type GeneratedBossSpec,
} from './boss-gate.generator.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface BossEvaluationOutput {
  conditions: BossConditionDTO[];
  hpRemainingPercent: number;
  isDefeated: boolean;
  decisiveSessionIds: string[];
}

interface SessionConditionEvaluation {
  matchesSport: boolean;
  allCriteriaMet: boolean;
  criteriaRatio: number;
  value: number;
  missingCriteria: string[];
}

function getSessionMetricForCondition(
  cond: BossConditionDTO,
  session: BossCalibrationSessionItem
): SessionConditionEvaluation {
  if (session.sportKey !== cond.sportSlug) {
    return {
      matchesSport: false,
      allCriteriaMet: false,
      criteriaRatio: 0,
      value: 0,
      missingCriteria: [],
    };
  }

  let criteriaRatio = 1;
  const missingCriteria: string[] = [];

  if (cond.minRpe !== undefined) {
    const sessionRpe = Number(session.rpe ?? 0);
    if (sessionRpe < cond.minRpe) {
      criteriaRatio *= Math.max(0, Math.min(1, sessionRpe / cond.minRpe));
      missingCriteria.push(`RPE ${sessionRpe}/${cond.minRpe}`);
    }
  }

  const m = session.metrics ?? {};
  const durationMinutes = Math.max(1, session.durationSeconds / 60);
  let value = 0;

  switch (cond.type) {
    case 'STRENGTH_SESSION_VOLUME_KG':
    case 'STRENGTH_ACCUMULATED_VOLUME_KG': {
      value = Number(m.totalVolumeKg ?? 0);
      break;
    }
    case 'STRENGTH_DENSITY_KG_MIN': {
      const vol = Number(m.totalVolumeKg ?? 0);
      value = vol > 0 ? Number((vol / durationMinutes).toFixed(1)) : 0;
      break;
    }
    case 'STRENGTH_VALID_SETS_COUNT': {
      value = Number(m.completedSets ?? m.totalSets ?? 0);
      break;
    }
    case 'BOXING_ROUNDS_SINGLE_SESSION':
    case 'BOXING_ROUNDS_ACCUMULATED': {
      value = Number(m.roundsCount ?? m.rounds ?? 0);
      break;
    }
    case 'JIUJITSU_ROLLS_OR_DURATION': {
      if (cond.unit === 'rounds' || cond.unit === 'rolas') {
        value = Number(m.roundsCount ?? m.rollsCount ?? 0);
      } else {
        value = Math.round(durationMinutes);
      }
      break;
    }
    case 'RUNNING_DISTANCE_KM':
    case 'CYCLING_DISTANCE_OR_DURATION': {
      if (cond.unit === 'min') {
        value = Math.round(durationMinutes);
      } else {
        const km =
          Number(m.distanceKm ?? 0) > 0
            ? Number(m.distanceKm)
            : Number(m.distanceMeters ?? 0) / 1000;
        value = Number(km.toFixed(2));
      }
      break;
    }
    case 'RUNNING_PACE_UNDER': {
      const km =
        Number(m.distanceKm ?? 0) > 0
          ? Number(m.distanceKm)
          : Number(m.distanceMeters ?? 0) / 1000;
      if (cond.minDistanceKm !== undefined && km < cond.minDistanceKm) {
        criteriaRatio *= Math.max(0, Math.min(1, km / cond.minDistanceKm));
        missingCriteria.push(`${Number(km.toFixed(1))}/${cond.minDistanceKm} km`);
      }
      value =
        Number(m.paceSecondsPerKm ?? 0) > 0
          ? Number(m.paceSecondsPerKm)
          : km > 0
            ? Math.round(session.durationSeconds / km)
            : 0;
      break;
    }
    case 'SWIMMING_DISTANCE_M': {
      value = Number(m.totalDistanceMeters ?? m.distanceMeters ?? 0);
      break;
    }
    case 'FITDANCE_DURATION_OR_SONGS': {
      if (cond.unit === 'músicas' || cond.unit === 'songs') {
        value = Number(m.songsCount ?? 0);
      } else {
        value = Math.round(durationMinutes);
      }
      break;
    }
    case 'ANY_SPORT_SRPE_LOAD_AU': {
      value =
        Number(session.load?.srpe ?? session.sessionalLoad ?? 0) ||
        Math.round(durationMinutes * (session.rpe || 6));
      break;
    }
    case 'ANY_SPORT_DURATION_RPE': {
      value = Math.round(durationMinutes);
      break;
    }
    case 'SPORT_SESSIONS_IN_WINDOW': {
      value = 1;
      break;
    }
    default:
      value = 0;
      break;
  }

  if (value <= 0) {
    return {
      matchesSport: false,
      allCriteriaMet: false,
      criteriaRatio: 0,
      value: 0,
      missingCriteria,
    };
  }

  return {
    matchesSport: true,
    allCriteriaMet: missingCriteria.length === 0,
    criteriaRatio,
    value,
    missingCriteria,
  };
}

function toPlainObject<T>(value: T): T {
  if (value && typeof (value as any).toObject === 'function') {
    return (value as any).toObject({ depopulate: true, virtuals: false }) as T;
  }
  return value;
}

/**
 * Avaliador puro de dano no HP do Boss com base nas sessões concluídas após `spawnedAt`.
 * Sessões da modalidade correta que não cumprem critérios secundários (ex.: `minRpe` ou `minDistanceKm`)
 * causam hit parcial proporcional (sem nunca concluir/derrotar a condição sozinhas).
 */
export function evaluateBossConditionsAgainstSessions(params: {
  conditions: readonly BossConditionDTO[];
  windowDays: number | null;
  spawnedAt: Date;
  sessions: readonly BossCalibrationSessionItem[];
  referenceDate?: Date;
}): BossEvaluationOutput {
  const {
    conditions,
    windowDays,
    spawnedAt,
    sessions,
    referenceDate = new Date(),
  } = params;

  // Considera sessões registradas a partir do momento de invocação do Boss (com tolerância de 60s para skew)
  const spawnFloorMs = spawnedAt.getTime() - 60_000;
  const windowFloorMs =
    windowDays !== null
      ? Math.max(spawnFloorMs, referenceDate.getTime() - windowDays * MS_PER_DAY)
      : spawnFloorMs;

  const eligibleSessions = sessions.filter((s) => s.startedAt.getTime() >= spawnFloorMs);
  const windowedSessions = sessions.filter((s) => s.startedAt.getTime() >= windowFloorMs);

  const decisiveIds = new Set<string>();

  const evaluatedConditions: BossConditionDTO[] = conditions.map((rawCond) => {
    const cond = toPlainObject(rawCond);
    const candidatePool =
      cond.mode === 'accumulated' || cond.mode === 'sessions_count'
        ? windowedSessions
        : eligibleSessions;

    if (cond.mode === 'pace_under') {
      let bestFullPace = Infinity;
      let bestFullSessionId: string | null = null;
      let bestProgress = 0;
      let bestDisplayPace = Infinity;
      let bestPartialNote: string | null = null;

      for (const s of candidatePool) {
        const res = getSessionMetricForCondition(cond, s);
        if (!res.matchesSport) continue;

        const paceRatio = res.value <= cond.targetValue ? 1 : cond.targetValue / res.value;

        if (res.allCriteriaMet) {
          if (res.value < bestFullPace) {
            bestFullPace = res.value;
            bestFullSessionId = s.id;
          }
          const pct =
            res.value <= cond.targetValue
              ? 100
              : Math.max(5, Math.min(95, Math.round(paceRatio * 100)));
          if (pct >= bestProgress) {
            bestProgress = pct;
            bestDisplayPace = res.value;
            bestPartialNote = null;
          }
        } else if (res.criteriaRatio > 0) {
          const partialPct = Math.min(
            95,
            Math.max(1, Math.round(paceRatio * res.criteriaRatio * 100))
          );
          if (partialPct > bestProgress) {
            bestProgress = partialPct;
            bestDisplayPace = res.value;
            bestPartialNote = `Hit parcial (${partialPct}%): faltou ${res.missingCriteria.join(', ')}`;
          }
        }
      }

      if (bestFullPace <= cond.targetValue) {
        if (bestFullSessionId) decisiveIds.add(bestFullSessionId);
        return {
          ...cond,
          currentValue: Math.round(bestFullPace),
          progressPercent: 100,
          completed: true,
          partialHitNote: null,
        };
      }

      if (!Number.isFinite(bestDisplayPace) || bestProgress <= 0) {
        return {
          ...cond,
          currentValue: 0,
          progressPercent: 0,
          completed: false,
          partialHitNote: null,
        };
      }

      return {
        ...cond,
        currentValue: Math.round(bestDisplayPace),
        progressPercent: bestProgress,
        completed: false,
        partialHitNote: bestPartialNote,
      };
    }

    if (cond.mode === 'single_session') {
      let bestFullVal = 0;
      let bestFullSessionId: string | null = null;
      let bestProgress = 0;
      let bestDisplayVal = 0;
      let bestSessionId: string | null = null;
      let bestPartialNote: string | null = null;

      for (const s of candidatePool) {
        const res = getSessionMetricForCondition(cond, s);
        if (!res.matchesSport) continue;

        const primaryRatio = Math.min(1, res.value / cond.targetValue);

        if (res.allCriteriaMet) {
          if (res.value > bestFullVal) {
            bestFullVal = res.value;
            bestFullSessionId = s.id;
          }
          const isComplete = res.value >= cond.targetValue;
          const pct = isComplete
            ? 100
            : Math.min(99, Math.max(1, Math.round(primaryRatio * 100)));
          if (pct >= bestProgress) {
            bestProgress = pct;
            bestDisplayVal = res.value;
            bestSessionId = s.id;
            bestPartialNote = null;
          }
        } else if (res.criteriaRatio > 0) {
          const partialPct = Math.min(
            95,
            Math.max(1, Math.round(primaryRatio * res.criteriaRatio * 100))
          );
          if (partialPct > bestProgress) {
            bestProgress = partialPct;
            bestDisplayVal = res.value;
            bestSessionId = s.id;
            bestPartialNote = `Hit parcial (${partialPct}%): faltou ${res.missingCriteria.join(', ')}`;
          }
        }
      }

      if (bestFullVal >= cond.targetValue) {
        if (bestFullSessionId) decisiveIds.add(bestFullSessionId);
        return {
          ...cond,
          currentValue: Number(bestFullVal.toFixed(2)),
          progressPercent: 100,
          completed: true,
          partialHitNote: null,
        };
      }

      if (bestDisplayVal > 0 && bestSessionId) decisiveIds.add(bestSessionId);

      return {
        ...cond,
        currentValue: Number(bestDisplayVal.toFixed(2)),
        progressPercent: bestProgress,
        completed: false,
        partialHitNote: bestPartialNote,
      };
    }

    // accumulated | sessions_count
    let fullSum = 0;
    let partialSum = 0;
    let partialMissingSample: string | null = null;

    for (const s of candidatePool) {
      const res = getSessionMetricForCondition(cond, s);
      if (!res.matchesSport) continue;

      if (res.allCriteriaMet) {
        fullSum += res.value;
        decisiveIds.add(s.id);
      } else if (res.criteriaRatio > 0) {
        partialSum += res.value * res.criteriaRatio;
        if (!partialMissingSample && res.missingCriteria.length > 0) {
          partialMissingSample = res.missingCriteria.join(', ');
        }
      }
    }

    if (fullSum >= cond.targetValue) {
      return {
        ...cond,
        currentValue: Number(fullSum.toFixed(2)),
        progressPercent: 100,
        completed: true,
        partialHitNote: null,
      };
    }

    const effectiveSum = fullSum + partialSum;
    const hasPartialContribution = partialSum > 0;
    const maxIncompletePct = hasPartialContribution ? 95 : 99;
    const progressPercent =
      effectiveSum > 0
        ? Math.min(maxIncompletePct, Math.max(1, Math.round((effectiveSum / cond.targetValue) * 100)))
        : 0;
    const partialHitNote = hasPartialContribution
      ? `Hit parcial (${progressPercent}%): faltou ${partialMissingSample ?? 'critério mínimo'}`
      : null;

    let displayValue = Number(effectiveSum.toFixed(2));
    if (cond.mode === 'sessions_count') {
      displayValue = Math.min(
        Math.floor(fullSum),
        Math.max(0, Math.floor(cond.targetValue) - 1)
      );
    } else if (hasPartialContribution && effectiveSum >= cond.targetValue) {
      const proportionalCap = Number(((cond.targetValue * progressPercent) / 100).toFixed(2));
      displayValue = Math.min(displayValue, proportionalCap);
      if (displayValue >= cond.targetValue) {
        displayValue = Number(Math.max(0, cond.targetValue - 0.01).toFixed(2));
      }
    }

    return {
      ...cond,
      currentValue: displayValue,
      progressPercent,
      completed: false,
      partialHitNote,
    };
  });

  const allCompleted =
    evaluatedConditions.length > 0 && evaluatedConditions.every((c) => c.completed);
  const avgProgress =
    evaluatedConditions.length > 0
      ? evaluatedConditions.reduce((acc, c) => acc + c.progressPercent, 0) /
        evaluatedConditions.length
      : 0;

  const hpRemainingPercent = allCompleted
    ? 0
    : Math.max(1, Math.min(100, Math.round(100 - avgProgress)));

  return {
    conditions: evaluatedConditions,
    hpRemainingPercent,
    isDefeated: allCompleted,
    decisiveSessionIds: Array.from(decisiveIds),
  };
}

export function resolveRerollEligibility(params: {
  drawnSports: readonly string[];
  activeSportKeys?: readonly string[];
  injuries: readonly BossInjuryContextItem[];
  lastRerolledAt: Date | null;
  now?: Date;
}): {
  canReroll: boolean;
  rerollReason: BossRerollReason;
  nextRerollAvailableAt: string | null;
} {
  const { drawnSports, activeSportKeys, injuries, lastRerolledAt, now = new Date() } = params;

  // 1. Se o atleta desativou uma modalidade sorteada nas configurações, libera adaptação gratuita imediata
  if (activeSportKeys && activeSportKeys.length > 0) {
    const activeSet = new Set(activeSportKeys);
    const hasInactiveSport = drawnSports.some((slug) => !activeSet.has(slug));
    if (hasInactiveSport) {
      return {
        canReroll: true,
        rerollReason: 'inactive_sport',
        nextRerollAvailableAt: null,
      };
    }
  }

  // 2. Lesão ativa/em recuperação com severidade >= 5 conflitante libera Reroll imediato sem penalidade
  const conflictRegions = injuries
    .filter((i) => (i.status === 'active' || i.status === 'recovering') && i.severity >= 5)
    .map((i) => i.region);

  const hasInjuryConflict = drawnSports.some((slug) =>
    doesSportConflictWithSevereInjury(slug, conflictRegions)
  );

  if (hasInjuryConflict) {
    return {
      canReroll: true,
      rerollReason: 'injury_conflict',
      nextRerollAvailableAt: null,
    };
  }

  if (!lastRerolledAt) {
    return {
      canReroll: true,
      rerollReason: 'weekly_tactical',
      nextRerollAvailableAt: null,
    };
  }

  const nextAvailableMs =
    lastRerolledAt.getTime() + BOSS_TACTICAL_REROLL_COOLDOWN_DAYS * MS_PER_DAY;
  if (now.getTime() >= nextAvailableMs) {
    return {
      canReroll: true,
      rerollReason: 'weekly_tactical',
      nextRerollAvailableAt: null,
    };
  }

  return {
    canReroll: false,
    rerollReason: 'cooldown',
    nextRerollAvailableAt: new Date(nextAvailableMs).toISOString(),
  };
}

function toStoredActiveBoss(generated: GeneratedBossSpec, spawnedAt: Date): IStoredActiveBoss {
  return {
    id: generated.id,
    sourceTierLevel: generated.sourceTierLevel,
    sourceTierTitle: generated.sourceTierTitle,
    sourceUniverse: generated.sourceUniverse,
    lockedLevel: generated.lockedLevel,
    targetLevel: generated.targetLevel,
    targetTierTitle: generated.targetTierTitle,
    universe: generated.universe,
    accentColor: generated.accentColor,
    era: generated.era,
    difficultyTier: generated.difficultyTier,
    difficultyBadge: generated.difficultyBadge,
    isEraMilestone: generated.isEraMilestone,
    bossName: generated.bossName,
    bossTitle: generated.bossTitle,
    drawnSports: generated.drawnSports,
    drawnSportNames: generated.drawnSportNames,
    lore: generated.lore,
    tacticalTip: generated.tacticalTip,
    hpRemainingPercent: 100,
    gateMinPoints: generated.gateMinPoints,
    windowDays: generated.windowDays,
    spawnedAt,
    // Sem timer de expiração punitivo: o Boss acompanha o atleta durante todo o nível
    expiresAt: null,
    conditions: generated.conditions,
  };
}

export function normalizeDefeatedSummary(
  raw: DefeatedBossSummaryDTO
): DefeatedBossSummaryDTO {
  const b = toPlainObject(raw);
  const sourceTier = getRankingTierByLevel(Math.max(1, b.lockedLevel));
  return {
    ...b,
    drawnSports: [...(b.drawnSports ?? [])],
    drawnSportNames: [...(b.drawnSportNames ?? [])],
    decisiveSessionIds: [...(b.decisiveSessionIds ?? [])],
    lore: b.lore,
    defeatNarrative: b.defeatNarrative ?? null,
    defeatNarrativeModelUsed: b.defeatNarrativeModelUsed ?? null,
    completedConditions: Array.isArray(b.completedConditions)
      ? b.completedConditions.map((c: any) => ({ ...c }))
      : undefined,
    sourceTierLevel: b.sourceTierLevel ?? b.lockedLevel,
    sourceTierTitle: b.sourceTierTitle ?? sourceTier.title,
    sourceUniverse: b.sourceUniverse ?? b.universe ?? sourceTier.universe,
  };
}

export function toActiveBossDTO(params: {
  stored: IStoredActiveBoss;
  bankedXp: number;
  activeSportKeys: readonly string[];
  injuries: readonly BossInjuryContextItem[];
  lastRerolledAt: Date | null;
}): ActiveBossGateDTO {
  const { bankedXp, activeSportKeys, injuries, lastRerolledAt } = params;
  const stored = toPlainObject(params.stored);
  const rerollInfo = resolveRerollEligibility({
    drawnSports: stored.drawnSports,
    activeSportKeys,
    injuries,
    lastRerolledAt,
  });
  const sourceTier = getRankingTierByLevel(Math.max(1, stored.lockedLevel));
  const spawnedAtDate =
    stored.spawnedAt instanceof Date ? stored.spawnedAt : new Date(stored.spawnedAt);
  const expiresAtDate = stored.expiresAt
    ? stored.expiresAt instanceof Date
      ? stored.expiresAt
      : new Date(stored.expiresAt)
    : null;

  return {
    id: stored.id,
    status: 'ACTIVE',
    sourceTierLevel: stored.sourceTierLevel ?? stored.lockedLevel,
    sourceTierTitle: stored.sourceTierTitle ?? sourceTier.title,
    sourceUniverse: stored.sourceUniverse ?? stored.universe ?? sourceTier.universe,
    lockedLevel: stored.lockedLevel,
    targetLevel: stored.targetLevel,
    targetTierTitle: stored.targetTierTitle,
    universe: stored.universe,
    accentColor: stored.accentColor,
    era: stored.era,
    difficultyTier: stored.difficultyTier,
    difficultyBadge: stored.difficultyBadge,
    isEraMilestone: stored.isEraMilestone,
    bossName: stored.bossName,
    bossTitle: stored.bossTitle,
    drawnSports: [...(stored.drawnSports ?? [])],
    drawnSportNames: [...(stored.drawnSportNames ?? [])],
    lore: stored.lore,
    tacticalTip: stored.tacticalTip,
    hpRemainingPercent: stored.hpRemainingPercent,
    bankedXp,
    gateMinPoints: stored.gateMinPoints,
    windowDays: stored.windowDays,
    spawnedAt: spawnedAtDate.toISOString(),
    expiresAt: expiresAtDate ? expiresAtDate.toISOString() : null,
    canReroll: rerollInfo.canReroll,
    rerollReason: rerollInfo.rerollReason,
    nextRerollAvailableAt: rerollInfo.nextRerollAvailableAt,
    conditions: (stored.conditions ?? []).map((c) => toPlainObject(c)),
  };
}

export interface ReconciledBossRankingView {
  effectiveTier: RankingTier;
  effectiveNextTier: RankingTier | null;
  effectivePointsToNextTier: number;
  effectiveProgressPercent: number;
  isPromotionLocked: boolean;
  bossStatus: BossStatus;
  gateStatus: BossGateKeyStatus;
  bankedXp: number;
  activeBoss: ActiveBossGateDTO | null;
  currentLevelDefeatedBoss: DefeatedBossSummaryDTO | null;
  pendingSpawnReason: string | null;
  defeatedBosses: DefeatedBossSummaryDTO[];
  recentDefeatedBoss: DefeatedBossSummaryDTO | null;
  bossDefeatedEvent: BossDefeatedEventDTO | null;
}

function computeTierXpProgress(totalPoints: number, tier: RankingTier, nextTier: RankingTier | null) {
  if (!nextTier) {
    return { pointsToNextTier: 0, progressPercent: 100 };
  }
  const span = Math.max(1, nextTier.minPoints - tier.minPoints);
  const gained = Math.max(0, totalPoints - tier.minPoints);
  const pointsToNextTier = Math.max(0, Math.round(nextTier.minPoints - totalPoints));
  const progressPercent = Math.min(100, Math.max(0, Math.round((gained / span) * 100)));
  return { pointsToNextTier, progressPercent };
}

function areBossConditionsEqual(
  prev: readonly BossConditionDTO[],
  next: readonly BossConditionDTO[]
): boolean {
  if (prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i += 1) {
    const a = prev[i];
    const b = next[i];
    if (
      a.id !== b.id ||
      a.currentValue !== b.currentValue ||
      a.progressPercent !== b.progressPercent ||
      a.completed !== b.completed ||
      (a.partialHitNote ?? null) !== (b.partialHitNote ?? null)
    ) {
      return false;
    }
  }
  return true;
}

export function buildRecentBossSportsCooldownHistory(params: {
  defeatedBosses?: readonly Pick<DefeatedBossSummaryDTO, 'drawnSports'>[];
  lastDrawnSports?: readonly string[];
  extraMostRecentSports?: readonly string[];
}): string[][] {
  const history: string[][] = [];
  if (params.extraMostRecentSports && params.extraMostRecentSports.length > 0) {
    history.push([...params.extraMostRecentSports]);
  }
  for (const boss of params.defeatedBosses ?? []) {
    if (history.length >= 2) break;
    const sports = boss?.drawnSports ?? [];
    if (sports.length > 0) {
      history.push([...sports]);
    }
  }
  if (history.length === 0 && params.lastDrawnSports && params.lastDrawnSports.length > 0) {
    history.push([...params.lastDrawnSports]);
  }
  return history.slice(0, 2);
}

export class BossGateService {
  private readonly reconcileQueueByUser = new Map<string, Promise<unknown>>();

  private async withUserLock<T>(userId: string, task: () => Promise<T>): Promise<T> {
    const prev = this.reconcileQueueByUser.get(userId) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(() => task());

    this.reconcileQueueByUser.set(userId, next);
    try {
      return await next;
    } finally {
      if (this.reconcileQueueByUser.get(userId) === next) {
        this.reconcileQueueByUser.delete(userId);
      }
    }
  }

  private async getOrCreateProgressDoc(
    userId: string,
    initialLevel: number
  ): Promise<IBossGateProgressDocument> {
    const existing = await BossGateProgressModel.findOne({ userId });
    if (existing) return existing;

    try {
      const upserted = await BossGateProgressModel.findOneAndUpdate(
        { userId },
        {
          $setOnInsert: {
            userId,
            ladderVersion: BASE_RANKING_MAX_LEVEL,
            highestUnlockedLevel: Math.max(1, initialLevel),
            lastDrawnSports: [],
            lastRerolledAt: null,
            pendingSpawnForLevel: null,
            lastSpawnError: null,
            activeBoss: null,
            defeatedBosses: [],
            lastDefeatedEvent: null,
          },
        },
        { upsert: true, new: true }
      );
      if (upserted) return upserted;
    } catch (err: any) {
      if (err?.code !== 11000) {
        throw err;
      }
    }

    const fallback = await BossGateProgressModel.findOne({ userId });
    if (!fallback) {
      throw new HttpError(500, 'BOSS_PROGRESS_INIT_FAILED');
    }
    return fallback;
  }

  async loadActiveInjuries(userId: string): Promise<BossInjuryContextItem[]> {
    const docs = await InjuryModel.find(
      scopedFilter(userId, { status: { $in: ['active', 'recovering'] } })
    )
      .select('region side severity status')
      .lean()
      .catch(() => []);

    return docs.map((d: any) => ({
      region: d.region,
      side: d.side,
      severity: Number(d.severity ?? 1),
      status: d.status,
    }));
  }

  private async loadAthleteName(userId: string): Promise<string | null> {
    try {
      const profile = await ProfileModel.findOne({ userId }).select('name').lean();
      return typeof profile?.name === 'string' && profile.name.trim() ? profile.name.trim() : null;
    } catch {
      return null;
    }
  }

  /**
   * Reconcilia o Ciclo de Vida de 2 Chaves (XP + Guardião do Patamar Atual):
   * - O Guardião nasce ativo desde o 1º dia do nível atual (100% gerado pela IA).
   * - Se a IA estiver indisponível, nunca quebra o Ranking: marca `PENDING_SPAWN`.
   * - Cenário 1: derrotou Boss antes de 100% XP -> `DEFEATED` + `GATE_OPEN` (promove assim que fechar 100% XP).
   * - Cenário 2: bateu 100% XP com Boss vivo -> `GATE_LOCKED` + acumula excedente em `bankedXp`.
   * - Cenário 3: matou o Boss já com 100% XP -> promoção imediata + resgate de `bankedXp` + invocação do novo Boss.
   */
  async reconcileForUser(params: {
    userId: string;
    totalOverallPoints: number;
    earnedTier: RankingTier;
    earnedNextTier: RankingTier | null;
    earnedPointsToNextTier: number;
    earnedProgressPercent: number;
    userSports: readonly ActiveSportCandidate[];
    sessions: readonly BossCalibrationSessionItem[];
    rankingContext?: BossRankingContextInput;
  }): Promise<ReconciledBossRankingView> {
    return this.withUserLock(params.userId, () => this.executeReconcileForUser(params));
  }

  private async executeReconcileForUser(params: {
    userId: string;
    totalOverallPoints: number;
    earnedTier: RankingTier;
    earnedNextTier: RankingTier | null;
    earnedPointsToNextTier: number;
    earnedProgressPercent: number;
    userSports: readonly ActiveSportCandidate[];
    sessions: readonly BossCalibrationSessionItem[];
    rankingContext?: BossRankingContextInput;
  }): Promise<ReconciledBossRankingView> {
    const {
      userId,
      totalOverallPoints,
      earnedTier,
      userSports,
      sessions,
      rankingContext,
    } = params;

    const injuries = await this.loadActiveInjuries(userId);
    const activeSportKeys = userSports.filter((s) => s.isActive).map((s) => s.sportKey);
    // Grandfathering na primeira vez: atletas já evoluídos começam no seu patamar atual desbloqueado
    const doc = await this.getOrCreateProgressDoc(userId, earnedTier.level);

    let bossDefeatedEvent: BossDefeatedEventDTO | null = null;
    let dirty = false;

    // Migração suave de documentos legados da escada de 25 níveis para a escada de 50 níveis + Ascensão Infinita
    if ((doc.ladderVersion ?? 25) < BASE_RANKING_MAX_LEVEL) {
      doc.highestUnlockedLevel = Math.max(doc.highestUnlockedLevel, earnedTier.level);
      doc.ladderVersion = BASE_RANKING_MAX_LEVEL;
      const expectedNextGateMin = getRankingTierByLevel(doc.highestUnlockedLevel + 1).minPoints;
      if (
        doc.activeBoss &&
        (doc.activeBoss.lockedLevel !== doc.highestUnlockedLevel ||
          doc.activeBoss.gateMinPoints !== expectedNextGateMin)
      ) {
        doc.activeBoss = null;
      }
      dirty = true;
    }

    const trySpawnBossForLevel = async (level: number) => {
      const currentTier = getRankingTierByLevel(level);
      const targetTier = getRankingTierByLevel(level + 1);

      try {
        const recentBossSportsHistory = buildRecentBossSportsCooldownHistory({
          defeatedBosses: doc!.defeatedBosses,
          lastDrawnSports: doc!.lastDrawnSports,
        });
        const generated = await generateBossGateChallenge({
          lockedTier: currentTier,
          targetTier,
          maxLadderLevel: BASE_RANKING_MAX_LEVEL,
          userSports,
          sessions,
          injuries,
          lastDrawnSports: doc!.lastDrawnSports ?? [],
          recentBossSportsHistory,
          rankingContext,
        });
        doc!.activeBoss = toStoredActiveBoss(generated, new Date());
        doc!.pendingSpawnForLevel = null;
        doc!.lastSpawnError = null;
        dirty = true;
      } catch (err) {
        const reason =
          err instanceof BossAISpawnUnavailableError
            ? err.message
            : 'Guardião aguardando invocação pela IA.';
        doc!.pendingSpawnForLevel = level;
        doc!.lastSpawnError = reason;
        dirty = true;
      }
    };

    // 1. Se existe um Boss ATIVO para o nível atual, avalia dano causado pelas sessões pós-spawn
    if (doc.activeBoss) {
      const previousHp = doc.activeBoss.hpRemainingPercent;
      const previousConditions = (doc.activeBoss.conditions ?? []).map((c) => toPlainObject(c));
      const strikeHpDelta = Number(doc.activeBoss.strikeHpDeltaPercent ?? 0);
      const isStrengthDirectBoss = (doc.activeBoss.drawnSports ?? []).includes('strength');

      const evaluation = evaluateBossConditionsAgainstSessions({
        conditions: previousConditions,
        windowDays: doc.activeBoss.windowDays,
        spawnedAt: doc.activeBoss.spawnedAt,
        sessions,
      });

      let effectiveHpRemainingPercent = evaluation.hpRemainingPercent;
      if (!evaluation.isDefeated && strikeHpDelta !== 0) {
        const combined = Math.round(evaluation.hpRemainingPercent + strikeHpDelta);
        if (isStrengthDirectBoss) {
          effectiveHpRemainingPercent = Math.max(0, Math.min(100, combined));
        } else {
          // Modo Flanco nunca derruba abaixo de 1% HP sozinho
          const floor = evaluation.hpRemainingPercent >= 1 ? 1 : 0;
          effectiveHpRemainingPercent = Math.max(floor, Math.min(100, combined));
        }
      }
      const effectiveIsDefeated =
        evaluation.isDefeated || (isStrengthDirectBoss && effectiveHpRemainingPercent === 0);

      const hasProgressChanged =
        previousHp !== effectiveHpRemainingPercent ||
        !areBossConditionsEqual(previousConditions, evaluation.conditions);

      if (hasProgressChanged || effectiveIsDefeated) {
        doc.activeBoss.conditions = evaluation.conditions;
        doc.activeBoss.hpRemainingPercent = effectiveHpRemainingPercent;
        dirty = true;
      }

      if (effectiveIsDefeated) {
        const defeatedBoss = toPlainObject(doc.activeBoss);
        const prevTier = getRankingTierByLevel(Math.max(1, defeatedBoss.lockedLevel));
        const nextUnlockedTier = getRankingTierByLevel(Math.max(2, defeatedBoss.targetLevel));
        const hasReachedXpGate = totalOverallPoints >= defeatedBoss.gateMinPoints;
        const unlockedBankedXp = hasReachedXpGate
          ? Math.max(0, Math.round(totalOverallPoints - defeatedBoss.gateMinPoints))
          : 0;
        const defeatedAtIso = new Date().toISOString();
        const completedConditionsSnapshot = evaluation.conditions.map((c) => ({
          label: c.label,
          sportName: c.sportName,
          targetValue: c.targetValue,
          currentValue: c.currentValue,
          unit: c.unit,
        }));
        const decisiveSet = new Set(evaluation.decisiveSessionIds);
        const decisiveSessions = sessions.filter((s) => decisiveSet.has(s.id));

        const athleteName = await this.loadAthleteName(userId);
        const narrativeResult = await generateBossDefeatNarrative({
          athleteName,
          boss: {
            bossName: defeatedBoss.bossName,
            bossTitle: defeatedBoss.bossTitle,
            lockedLevel: defeatedBoss.lockedLevel,
            targetLevel: defeatedBoss.targetLevel,
            sourceTierTitle: defeatedBoss.sourceTierTitle ?? prevTier.title,
            targetTierTitle: defeatedBoss.targetTierTitle,
            universe: defeatedBoss.universe,
            difficultyBadge: defeatedBoss.difficultyBadge,
            lore: defeatedBoss.lore,
            drawnSportNames: defeatedBoss.drawnSportNames,
            completedConditions: completedConditionsSnapshot,
          },
          decisiveSessions,
          promoted: hasReachedXpGate,
          unlockedBankedXp,
        });

        const summaryItem: DefeatedBossSummaryDTO = {
          id: defeatedBoss.id,
          sourceTierLevel: defeatedBoss.sourceTierLevel ?? defeatedBoss.lockedLevel,
          sourceTierTitle: defeatedBoss.sourceTierTitle ?? prevTier.title,
          sourceUniverse: defeatedBoss.sourceUniverse ?? defeatedBoss.universe,
          lockedLevel: defeatedBoss.lockedLevel,
          targetLevel: defeatedBoss.targetLevel,
          targetTierTitle: defeatedBoss.targetTierTitle,
          universe: defeatedBoss.universe,
          bossName: defeatedBoss.bossName,
          bossTitle: defeatedBoss.bossTitle,
          difficultyTier: defeatedBoss.difficultyTier,
          difficultyBadge: defeatedBoss.difficultyBadge,
          isEraMilestone: defeatedBoss.isEraMilestone,
          drawnSports: defeatedBoss.drawnSports,
          drawnSportNames: defeatedBoss.drawnSportNames,
          lore: defeatedBoss.lore,
          defeatNarrative: narrativeResult.narrative,
          defeatNarrativeModelUsed: narrativeResult.modelUsed,
          completedConditions: completedConditionsSnapshot,
          defeatedAt: defeatedAtIso,
          decisiveSessionIds: evaluation.decisiveSessionIds,
          unlockedBankedXp,
        };

        bossDefeatedEvent = {
          bossId: defeatedBoss.id,
          bossName: defeatedBoss.bossName,
          bossTitle: defeatedBoss.bossTitle,
          difficultyBadge: defeatedBoss.difficultyBadge,
          drawnSportNames: defeatedBoss.drawnSportNames,
          promoted: hasReachedXpGate,
          previousLevel: prevTier.level,
          previousTitle: prevTier.title,
          newLevel: nextUnlockedTier.level,
          newTitle: nextUnlockedTier.title,
          accentColor: nextUnlockedTier.accentColor,
          universe: nextUnlockedTier.universe,
          unlockedBankedXp,
          defeatNarrative: narrativeResult.narrative,
          defeatedAt: defeatedAtIso,
        };

        doc.defeatedBosses = [
          summaryItem,
          ...(doc.defeatedBosses ?? []).map((b) => toPlainObject(b)),
        ];
        doc.lastDrawnSports = defeatedBoss.drawnSports;
        doc.activeBoss = null;
        if (hasReachedXpGate) {
          doc.highestUnlockedLevel = Math.max(doc.highestUnlockedLevel, defeatedBoss.targetLevel);
        }
        doc.lastDefeatedEvent = {
          bossId: summaryItem.id,
          eventPayload: bossDefeatedEvent,
          createdAt: new Date(),
        };
      }
    }

    // 2. Cenário 1 (fechamento): se o Boss do nível atual JÁ estava derrotado (PORTÃO ABERTO)
    //    e o atleta agora completou 100% do XP, promove automaticamente para Nv. X + 1 (inclusive em Ascensão Infinita)!
    let autoPromotionSteps = 0;
    while (!doc.activeBoss && autoPromotionSteps < 500) {
      autoPromotionSteps += 1;
      const nextTierCandidate = getRankingTierByLevel(doc.highestUnlockedLevel + 1);
      const alreadyDefeatedThisLevel = (doc.defeatedBosses ?? []).some(
        (b) => b.lockedLevel === doc!.highestUnlockedLevel
      );
      if (alreadyDefeatedThisLevel && totalOverallPoints >= nextTierCandidate.minPoints) {
        doc.highestUnlockedLevel = nextTierCandidate.level;
        doc.pendingSpawnForLevel = null;
        doc.lastSpawnError = null;
        dirty = true;
      } else {
        break;
      }
    }

    // 3. Sistema de 2 Chaves ativo desde o 1º dia do nível (1..50 e 51+ em Ascensão Infinita):
    //    Se não há Boss ativo e ainda não derrotou o Boss deste nível, invoca pela IA!
    const alreadyDefeatedCurrentLevel = (doc.defeatedBosses ?? []).some(
      (b) => b.lockedLevel === doc!.highestUnlockedLevel
    );
    if (!doc.activeBoss && !alreadyDefeatedCurrentLevel) {
      await trySpawnBossForLevel(doc.highestUnlockedLevel);
    }

    if (dirty) {
      doc.markModified('activeBoss');
      doc.markModified('defeatedBosses');
      await doc.save();
    }

    const defeatedBosses = (doc.defeatedBosses ?? []).map(normalizeDefeatedSummary);
    const recentDefeatedBoss = defeatedBosses[0] ?? null;

    const effectiveLevel = Math.max(1, doc.highestUnlockedLevel);
    const effectiveTier = getRankingTierByLevel(effectiveLevel);
    const effectiveNextTier = getRankingTierByLevel(effectiveLevel + 1);
    const currentLevelDefeatedBoss =
      defeatedBosses.find((b) => b.lockedLevel === effectiveLevel) ?? null;

    let bossStatus: BossStatus;
    if (!effectiveNextTier) {
      bossStatus = 'NONE';
    } else if (doc.activeBoss) {
      bossStatus = 'ACTIVE';
    } else if (currentLevelDefeatedBoss) {
      bossStatus = 'DEFEATED';
    } else {
      bossStatus = 'PENDING_SPAWN';
    }

    const hasReachedXpGate = Boolean(
      effectiveNextTier && totalOverallPoints >= effectiveNextTier.minPoints
    );
    const isPromotionLocked = Boolean(
      effectiveNextTier && hasReachedXpGate && bossStatus !== 'DEFEATED'
    );

    let gateStatus: BossGateKeyStatus;
    if (!effectiveNextTier) {
      gateStatus = 'MAX_LEVEL';
    } else if (isPromotionLocked) {
      gateStatus = 'GATE_LOCKED';
    } else if (bossStatus === 'DEFEATED') {
      gateStatus = 'GATE_OPEN';
    } else {
      gateStatus = 'IN_PROGRESS';
    }

    const bankedXp =
      isPromotionLocked && effectiveNextTier
        ? Math.max(0, Math.round(totalOverallPoints - effectiveNextTier.minPoints))
        : 0;

    const { pointsToNextTier, progressPercent } = isPromotionLocked
      ? { pointsToNextTier: 0, progressPercent: 100 }
      : computeTierXpProgress(totalOverallPoints, effectiveTier, effectiveNextTier);

    const activeBossDTO = doc.activeBoss
      ? toActiveBossDTO({
          stored: doc.activeBoss,
          bankedXp,
          activeSportKeys,
          injuries,
          lastRerolledAt: doc.lastRerolledAt,
        })
      : null;

    return {
      effectiveTier,
      effectiveNextTier,
      effectivePointsToNextTier: pointsToNextTier,
      effectiveProgressPercent: progressPercent,
      isPromotionLocked,
      bossStatus,
      gateStatus,
      bankedXp,
      activeBoss: activeBossDTO,
      currentLevelDefeatedBoss,
      pendingSpawnReason: bossStatus === 'PENDING_SPAWN' ? (doc.lastSpawnError ?? 'Guardião aguardando invocação pela IA.') : null,
      defeatedBosses,
      recentDefeatedBoss,
      bossDefeatedEvent,
    };
  }

  /**
   * Invocação manual do Guardião (`POST /api/ranking/boss/spawn`) quando em estado `PENDING_SPAWN`.
   */
  async spawnPendingBoss(params: {
    userId: string;
    earnedTier: RankingTier;
    userSports: readonly ActiveSportCandidate[];
    sessions: readonly BossCalibrationSessionItem[];
    rankingContext?: BossRankingContextInput;
  }): Promise<void> {
    return this.withUserLock(params.userId, () => this.executeSpawnPendingBoss(params));
  }

  private async executeSpawnPendingBoss(params: {
    userId: string;
    earnedTier: RankingTier;
    userSports: readonly ActiveSportCandidate[];
    sessions: readonly BossCalibrationSessionItem[];
    rankingContext?: BossRankingContextInput;
  }): Promise<void> {
    const { userId, earnedTier, userSports, sessions, rankingContext } = params;
    const doc = await this.getOrCreateProgressDoc(userId, earnedTier.level);

    if (doc.activeBoss) {
      return;
    }

    const alreadyDefeated = (doc.defeatedBosses ?? []).some(
      (b) => b.lockedLevel === doc!.highestUnlockedLevel
    );
    if (alreadyDefeated) {
      throw new HttpError(409, 'BOSS_ALREADY_DEFEATED', {
        message: 'O Guardião do seu patamar atual já foi derrotado. Complete o XP para subir.',
      });
    }

    const injuries = await this.loadActiveInjuries(userId);
    const currentTier = getRankingTierByLevel(doc.highestUnlockedLevel);
    const targetTier = getRankingTierByLevel(doc.highestUnlockedLevel + 1);

    try {
      const recentBossSportsHistory = buildRecentBossSportsCooldownHistory({
        defeatedBosses: doc.defeatedBosses,
        lastDrawnSports: doc.lastDrawnSports,
      });
      const generated = await generateBossGateChallenge({
        lockedTier: currentTier,
        targetTier,
        maxLadderLevel: BASE_RANKING_MAX_LEVEL,
        userSports,
        sessions,
        injuries,
        lastDrawnSports: doc.lastDrawnSports ?? [],
        recentBossSportsHistory,
        rankingContext,
      });
      doc.activeBoss = toStoredActiveBoss(generated, new Date());
      doc.pendingSpawnForLevel = null;
      doc.lastSpawnError = null;
      doc.markModified('activeBoss');
      await doc.save();
    } catch (err) {
      const msg =
        err instanceof BossAISpawnUnavailableError
          ? err.message
          : 'A IA está temporariamente indisponível para invocar o Guardião.';
      doc.pendingSpawnForLevel = doc.highestUnlockedLevel;
      doc.lastSpawnError = msg;
      await doc.save();
      throw new HttpError(503, 'BOSS_AI_UNAVAILABLE', { message: msg });
    }
  }

  /**
   * Reroll Tático ("Adaptar Prova"):
   * - Gratuito e imediato se a modalidade sorteada foi desativada (`inactive_sport`) ou conflita com lesão (`injury_conflict`).
   * - Caso contrário, permitido 1x a cada 7 dias.
   */
  async rerollActiveBoss(params: {
    userId: string;
    userSports: readonly ActiveSportCandidate[];
    sessions: readonly BossCalibrationSessionItem[];
    rankingContext?: BossRankingContextInput;
  }): Promise<void> {
    return this.withUserLock(params.userId, () => this.executeRerollActiveBoss(params));
  }

  private async executeRerollActiveBoss(params: {
    userId: string;
    userSports: readonly ActiveSportCandidate[];
    sessions: readonly BossCalibrationSessionItem[];
    rankingContext?: BossRankingContextInput;
  }): Promise<void> {
    const { userId, userSports, sessions, rankingContext } = params;
    const doc = await BossGateProgressModel.findOne({ userId });

    if (!doc || !doc.activeBoss) {
      throw new HttpError(404, 'NO_ACTIVE_BOSS_GATE', {
        message: 'Não há Guardião de Patamar ativo para adaptar no momento.',
      });
    }

    const injuries = await this.loadActiveInjuries(userId);
    const activeSportKeys = userSports.filter((s) => s.isActive).map((s) => s.sportKey);
    const eligibility = resolveRerollEligibility({
      drawnSports: doc.activeBoss.drawnSports,
      activeSportKeys,
      injuries,
      lastRerolledAt: doc.lastRerolledAt,
    });

    if (!eligibility.canReroll) {
      throw new HttpError(429, 'BOSS_REROLL_COOLDOWN', {
        message: 'Adaptação tática em recarga. Aguarde o prazo ou registre lesão conflitante.',
        nextRerollAvailableAt: eligibility.nextRerollAvailableAt,
      });
    }

    const lockedTier = getRankingTierByLevel(Math.max(1, doc.activeBoss.lockedLevel));
    const targetTier = getRankingTierByLevel(Math.max(2, doc.activeBoss.targetLevel));

    const previousSports = doc.activeBoss.drawnSports;
    const recentBossSportsHistory = buildRecentBossSportsCooldownHistory({
      defeatedBosses: doc.defeatedBosses,
      lastDrawnSports: doc.lastDrawnSports,
      extraMostRecentSports: previousSports,
    });
    try {
      const generated = await generateBossGateChallenge({
        lockedTier,
        targetTier,
        maxLadderLevel: BASE_RANKING_MAX_LEVEL,
        userSports,
        sessions,
        injuries,
        lastDrawnSports: previousSports,
        recentBossSportsHistory,
        rankingContext,
      });

      const spawnedAt = new Date();
      doc.activeBoss = toStoredActiveBoss(generated, spawnedAt);
      doc.lastDrawnSports = previousSports;
      doc.pendingSpawnForLevel = null;
      doc.lastSpawnError = null;
      if (
        eligibility.rerollReason !== 'injury_conflict' &&
        eligibility.rerollReason !== 'inactive_sport'
      ) {
        doc.lastRerolledAt = spawnedAt;
      }

      doc.markModified('activeBoss');
      await doc.save();
    } catch (err) {
      const msg =
        err instanceof BossAISpawnUnavailableError
          ? err.message
          : 'A IA está temporariamente indisponível para adaptar a prova.';
      throw new HttpError(503, 'BOSS_AI_UNAVAILABLE', { message: msg });
    }
  }

  /**
   * Gera (ou regenera) e persiste a crônica IA de derrota para um Guardião já presente
   * no histórico `defeatedBosses` do usuário (inclusive bosses legados sem narrativa).
   */
  async generateDefeatNarrativeForBoss(params: {
    userId: string;
    bossId: string;
    sessions: readonly BossCalibrationSessionItem[];
    allowAI?: boolean;
    aiClientOverride?: GoogleGenAI | null;
  }): Promise<DefeatedBossSummaryDTO> {
    const { userId, bossId, sessions, allowAI = true, aiClientOverride } = params;
    return this.withUserLock(userId, async () => {
      const doc = await BossGateProgressModel.findOne({ userId });
      if (!doc) {
        throw new HttpError(404, 'DEFEATED_BOSS_NOT_FOUND', {
          message: 'Guardião derrotado não encontrado.',
        });
      }

      const idx = (doc.defeatedBosses ?? []).findIndex((b) => b.id === bossId);
      if (idx === -1) {
        throw new HttpError(404, 'DEFEATED_BOSS_NOT_FOUND', {
          message: 'Guardião derrotado não encontrado.',
        });
      }

      const target = normalizeDefeatedSummary(doc.defeatedBosses[idx]);
      const decisiveSet = new Set(target.decisiveSessionIds ?? []);
      const decisiveSessions = sessions.filter((s) => decisiveSet.has(s.id));

      const athleteName = await this.loadAthleteName(userId);
      const narrativeResult = await generateBossDefeatNarrative({
        athleteName,
        boss: {
          bossName: target.bossName,
          bossTitle: target.bossTitle,
          lockedLevel: target.lockedLevel,
          targetLevel: target.targetLevel,
          sourceTierTitle: target.sourceTierTitle,
          targetTierTitle: target.targetTierTitle,
          universe: target.universe,
          difficultyBadge: target.difficultyBadge,
          lore: target.lore,
          drawnSportNames: target.drawnSportNames,
          completedConditions: target.completedConditions,
        },
        decisiveSessions,
        promoted: true,
        unlockedBankedXp: target.unlockedBankedXp,
        allowAI,
        aiClientOverride,
      });

      const updated: DefeatedBossSummaryDTO = {
        ...target,
        defeatNarrative: narrativeResult.narrative,
        defeatNarrativeModelUsed: narrativeResult.modelUsed,
      };

      doc.defeatedBosses[idx] = updated;
      doc.markModified('defeatedBosses');
      await doc.save();

      return updated;
    });
  }

  /**
   * Aplica de forma atômica e idempotente o saldo líquido dos Boss Strikes de uma sessão de musculação
   * (dano por acertos, regeneração por falhas respeitando as 3 travas de justiça, trava de 1% HP no Flanco,
   * nocaute imediato com Crônica da Vitória IA em Direto e bônus de XP em Sombra).
   */
  async applyStrengthBossStrikesOutcome(params: {
    userId: string;
    sessionId: string;
    bossGateId: string | null;
    mode: BossStrikeMode;
    damagePct: number;
    healPct: number;
    bonusXp: number;
    hitsLanded: number;
    missedStrikesCount: number;
    readinessShieldActive?: boolean;
    totalOverallPoints?: number;
    decisiveSession?: BossCalibrationSessionItem | null;
    allowAI?: boolean;
    aiClientOverride?: GoogleGenAI | null;
  }): Promise<{
    applied: boolean;
    bossHpBefore: number;
    bossHpAfter: number;
    appliedDamagePct: number;
    appliedHealPct: number;
    appliedNetHpDeltaPct: number;
    appliedBonusXp: number;
    bossDefeated: boolean;
    leveledUp: boolean;
    bossDefeatedEvent: BossDefeatedEventDTO | null;
  }> {
    const {
      userId,
      sessionId,
      bossGateId,
      mode,
      damagePct,
      healPct,
      bonusXp,
      hitsLanded,
      missedStrikesCount,
      readinessShieldActive = false,
      totalOverallPoints = 0,
      decisiveSession = null,
      allowAI = true,
      aiClientOverride,
    } = params;

    if (mode === 'xp_shadow') {
      const safeBonusXp = Math.max(0, Math.min(40, Math.round(bonusXp || 0)));
      return {
        applied: true,
        bossHpBefore: 0,
        bossHpAfter: 0,
        appliedDamagePct: 0,
        appliedHealPct: 0,
        appliedNetHpDeltaPct: 0,
        appliedBonusXp: safeBonusXp,
        bossDefeated: false,
        leveledUp: false,
        bossDefeatedEvent: null,
      };
    }

    return this.withUserLock(userId, async () => {
      const doc = await BossGateProgressModel.findOne({ userId });
      if (!doc || !doc.activeBoss) {
        return {
          applied: false,
          bossHpBefore: 0,
          bossHpAfter: 0,
          appliedDamagePct: 0,
          appliedHealPct: 0,
          appliedNetHpDeltaPct: 0,
          appliedBonusXp: 0,
          bossDefeated: false,
          leveledUp: false,
          bossDefeatedEvent: null,
        };
      }

      const activeBoss = toPlainObject(doc.activeBoss);
      if (bossGateId && activeBoss.id !== bossGateId) {
        return {
          applied: false,
          bossHpBefore: activeBoss.hpRemainingPercent,
          bossHpAfter: activeBoss.hpRemainingPercent,
          appliedDamagePct: 0,
          appliedHealPct: 0,
          appliedNetHpDeltaPct: 0,
          appliedBonusXp: 0,
          bossDefeated: false,
          leveledUp: false,
          bossDefeatedEvent: null,
        };
      }

      // Idempotência no documento do Boss
      const alreadyApplied = (activeBoss.appliedStrikeSessions ?? []).find(
        (entry) => entry.sessionId === sessionId
      );
      if (alreadyApplied) {
        return {
          applied: false,
          bossHpBefore: activeBoss.hpRemainingPercent,
          bossHpAfter: activeBoss.hpRemainingPercent,
          appliedDamagePct: alreadyApplied.damagePct,
          appliedHealPct: alreadyApplied.healPct,
          appliedNetHpDeltaPct: alreadyApplied.netHpDeltaPct,
          appliedBonusXp: 0,
          bossDefeated: false,
          leveledUp: false,
          bossDefeatedEvent: null,
        };
      }

      const currentHp = Math.max(0, Math.min(100, Math.round(activeBoss.hpRemainingPercent)));
      const maxDmgCap = mode === 'direct' ? 25 : 15;
      const maxHealCap = mode === 'direct' ? 9 : 3;
      const safeDamage = Math.max(0, Math.min(maxDmgCap, Math.round(damagePct || 0)));
      const safeHeal = readinessShieldActive
        ? 0
        : Math.max(0, Math.min(maxHealCap, Math.round(healPct || 0)));

      if (mode === 'direct') {
        // Trava 2: Nocaute imediato vence a cura
        if (currentHp > 0 && currentHp - safeDamage <= 0) {
          const prevTier = getRankingTierByLevel(Math.max(1, activeBoss.lockedLevel));
          const nextUnlockedTier = getRankingTierByLevel(Math.max(2, activeBoss.targetLevel));
          const hasReachedXpGate = totalOverallPoints >= activeBoss.gateMinPoints;
          const unlockedBankedXp = hasReachedXpGate
            ? Math.max(0, Math.round(totalOverallPoints - activeBoss.gateMinPoints))
            : 0;
          const defeatedAtIso = new Date().toISOString();
          const completedConditionsSnapshot = (activeBoss.conditions ?? []).map((c) => {
            const plainC = toPlainObject(c);
            return {
              label: plainC.label,
              sportName: plainC.sportName,
              targetValue: plainC.targetValue,
              currentValue: plainC.currentValue,
              unit: plainC.unit,
            };
          });

          const athleteName = await this.loadAthleteName(userId);
          const narrativeResult = await generateBossDefeatNarrative({
            athleteName,
            boss: {
              bossName: activeBoss.bossName,
              bossTitle: activeBoss.bossTitle,
              lockedLevel: activeBoss.lockedLevel,
              targetLevel: activeBoss.targetLevel,
              sourceTierTitle: activeBoss.sourceTierTitle ?? prevTier.title,
              targetTierTitle: activeBoss.targetTierTitle,
              universe: activeBoss.universe,
              difficultyBadge: activeBoss.difficultyBadge,
              lore: activeBoss.lore,
              drawnSportNames: activeBoss.drawnSportNames,
              completedConditions: completedConditionsSnapshot,
            },
            decisiveSessions: decisiveSession ? [decisiveSession] : [],
            promoted: hasReachedXpGate,
            unlockedBankedXp,
            allowAI,
            aiClientOverride,
          });

          const summaryItem: DefeatedBossSummaryDTO = {
            id: activeBoss.id,
            sourceTierLevel: activeBoss.sourceTierLevel ?? activeBoss.lockedLevel,
            sourceTierTitle: activeBoss.sourceTierTitle ?? prevTier.title,
            sourceUniverse: activeBoss.sourceUniverse ?? activeBoss.universe,
            lockedLevel: activeBoss.lockedLevel,
            targetLevel: activeBoss.targetLevel,
            targetTierTitle: activeBoss.targetTierTitle,
            universe: activeBoss.universe,
            bossName: activeBoss.bossName,
            bossTitle: activeBoss.bossTitle,
            difficultyTier: activeBoss.difficultyTier,
            difficultyBadge: activeBoss.difficultyBadge,
            isEraMilestone: activeBoss.isEraMilestone,
            drawnSports: activeBoss.drawnSports,
            drawnSportNames: activeBoss.drawnSportNames,
            lore: activeBoss.lore,
            defeatNarrative: narrativeResult.narrative,
            defeatNarrativeModelUsed: narrativeResult.modelUsed,
            completedConditions: completedConditionsSnapshot,
            defeatedAt: defeatedAtIso,
            decisiveSessionIds: [sessionId],
            unlockedBankedXp,
          };

          const bossDefeatedEvent: BossDefeatedEventDTO = {
            bossId: activeBoss.id,
            bossName: activeBoss.bossName,
            bossTitle: activeBoss.bossTitle,
            difficultyBadge: activeBoss.difficultyBadge,
            drawnSportNames: activeBoss.drawnSportNames,
            promoted: hasReachedXpGate,
            previousLevel: prevTier.level,
            previousTitle: prevTier.title,
            newLevel: nextUnlockedTier.level,
            newTitle: nextUnlockedTier.title,
            accentColor: nextUnlockedTier.accentColor,
            universe: nextUnlockedTier.universe,
            unlockedBankedXp,
            defeatNarrative: narrativeResult.narrative,
            defeatedAt: defeatedAtIso,
          };

          const prevHighestLevel = doc.highestUnlockedLevel;
          doc.defeatedBosses = [
            summaryItem,
            ...(doc.defeatedBosses ?? []).map((b) => toPlainObject(b)),
          ];
          doc.lastDrawnSports = activeBoss.drawnSports;
          doc.activeBoss = null;
          if (hasReachedXpGate) {
            doc.highestUnlockedLevel = Math.max(doc.highestUnlockedLevel, activeBoss.targetLevel);
          }
          doc.lastDefeatedEvent = {
            bossId: summaryItem.id,
            eventPayload: bossDefeatedEvent,
            createdAt: new Date(),
          };
          doc.markModified('activeBoss');
          doc.markModified('defeatedBosses');
          await doc.save();

          return {
            applied: true,
            bossHpBefore: currentHp,
            bossHpAfter: 0,
            appliedDamagePct: currentHp,
            appliedHealPct: 0,
            appliedNetHpDeltaPct: -currentHp,
            appliedBonusXp: 0,
            bossDefeated: true,
            leveledUp: doc.highestUnlockedLevel > prevHighestLevel,
            bossDefeatedEvent,
          };
        }

        const afterDmg = Math.max(0, currentHp - safeDamage);
        const effectiveHeal = currentHp < 100 ? Math.min(100 - afterDmg, safeHeal) : 0;
        const nextHp = Math.min(100, afterDmg + effectiveHeal);
        const appliedDamagePct = Math.max(0, currentHp - afterDmg);
        const appliedNetHpDeltaPct = nextHp - currentHp;

        doc.activeBoss.hpRemainingPercent = nextHp;
        doc.activeBoss.strikeHpDeltaPercent =
          Number(activeBoss.strikeHpDeltaPercent ?? 0) + appliedNetHpDeltaPct;
        doc.activeBoss.appliedStrikeSessions = [
          ...(activeBoss.appliedStrikeSessions ?? []),
          {
            sessionId,
            mode: 'direct',
            damagePct: appliedDamagePct,
            healPct: effectiveHeal,
            netHpDeltaPct: appliedNetHpDeltaPct,
            hitsLanded,
            missedStrikesCount,
            appliedAt: new Date().toISOString(),
          },
        ];
        doc.markModified('activeBoss');
        await doc.save();

        return {
          applied: true,
          bossHpBefore: currentHp,
          bossHpAfter: nextHp,
          appliedDamagePct,
          appliedHealPct: effectiveHeal,
          appliedNetHpDeltaPct,
          appliedBonusXp: 0,
          bossDefeated: false,
          leveledUp: false,
          bossDefeatedEvent: null,
        };
      }

      // Modo Flanco: trava rígida de 1% HP no dano, depois eventual cura (se < 100% HP e sem escudo)
      const afterDmg = currentHp >= 1 ? Math.max(1, currentHp - safeDamage) : 0;
      const effectiveHeal = currentHp < 100 ? Math.min(100 - afterDmg, safeHeal) : 0;
      const nextHp = Math.min(100, afterDmg + effectiveHeal);
      const appliedDamagePct = Math.max(0, currentHp - afterDmg);
      const appliedNetHpDeltaPct = nextHp - currentHp;

      doc.activeBoss.hpRemainingPercent = nextHp;
      doc.activeBoss.strikeHpDeltaPercent =
        Number(activeBoss.strikeHpDeltaPercent ?? 0) + appliedNetHpDeltaPct;
      doc.activeBoss.appliedStrikeSessions = [
        ...(activeBoss.appliedStrikeSessions ?? []),
        {
          sessionId,
          mode: 'flank',
          damagePct: appliedDamagePct,
          healPct: effectiveHeal,
          netHpDeltaPct: appliedNetHpDeltaPct,
          hitsLanded,
          missedStrikesCount,
          appliedAt: new Date().toISOString(),
        },
      ];
      doc.markModified('activeBoss');
      await doc.save();

      return {
        applied: true,
        bossHpBefore: currentHp,
        bossHpAfter: nextHp,
        appliedDamagePct,
        appliedHealPct: effectiveHeal,
        appliedNetHpDeltaPct,
        appliedBonusXp: 0,
        bossDefeated: false,
        leveledUp: false,
        bossDefeatedEvent: null,
      };
    });
  }
}

export const bossGateService = new BossGateService();
