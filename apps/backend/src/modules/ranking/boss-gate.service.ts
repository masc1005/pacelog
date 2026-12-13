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
  type DefeatedBossSummaryDTO,
  type RankingTier,
} from '@pacelog/shared';
import { HttpError } from '../../utils/httpError.js';
import { scopedFilter } from '../../utils/scopedQuery.js';
import { InjuryModel } from '../injuries/injury.model.js';
import {
  BossGateProgressModel,
  type IBossGateProgressDocument,
  type IStoredActiveBoss,
} from './boss-gate.model.js';
import {
  BossAISpawnUnavailableError,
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

function getSessionMetricForCondition(
  cond: BossConditionDTO,
  session: BossCalibrationSessionItem
): { matches: boolean; value: number } {
  if (session.sportKey !== cond.sportSlug) {
    return { matches: false, value: 0 };
  }
  if (cond.minRpe !== undefined && (session.rpe ?? 0) < cond.minRpe) {
    return { matches: false, value: 0 };
  }

  const m = session.metrics ?? {};
  const durationMinutes = Math.max(1, session.durationSeconds / 60);

  switch (cond.type) {
    case 'STRENGTH_SESSION_VOLUME_KG':
    case 'STRENGTH_ACCUMULATED_VOLUME_KG': {
      const vol = Number(m.totalVolumeKg ?? 0);
      return { matches: vol > 0, value: vol };
    }
    case 'STRENGTH_DENSITY_KG_MIN': {
      const vol = Number(m.totalVolumeKg ?? 0);
      const density = vol > 0 ? Number((vol / durationMinutes).toFixed(1)) : 0;
      return { matches: density > 0, value: density };
    }
    case 'STRENGTH_VALID_SETS_COUNT': {
      const sets = Number(m.completedSets ?? m.totalSets ?? 0);
      return { matches: sets > 0, value: sets };
    }
    case 'BOXING_ROUNDS_SINGLE_SESSION':
    case 'BOXING_ROUNDS_ACCUMULATED': {
      const rounds = Number(m.roundsCount ?? m.rounds ?? 0);
      return { matches: rounds > 0, value: rounds };
    }
    case 'JIUJITSU_ROLLS_OR_DURATION': {
      if (cond.unit === 'rounds' || cond.unit === 'rolas') {
        const rolls = Number(m.roundsCount ?? m.rollsCount ?? 0);
        return { matches: rolls > 0, value: rolls };
      }
      return { matches: durationMinutes > 0, value: Math.round(durationMinutes) };
    }
    case 'RUNNING_DISTANCE_KM':
    case 'CYCLING_DISTANCE_OR_DURATION': {
      if (cond.unit === 'min') {
        return { matches: durationMinutes > 0, value: Math.round(durationMinutes) };
      }
      const km =
        Number(m.distanceKm ?? 0) > 0
          ? Number(m.distanceKm)
          : Number(m.distanceMeters ?? 0) / 1000;
      return { matches: km > 0, value: Number(km.toFixed(2)) };
    }
    case 'RUNNING_PACE_UNDER': {
      const km =
        Number(m.distanceKm ?? 0) > 0
          ? Number(m.distanceKm)
          : Number(m.distanceMeters ?? 0) / 1000;
      if (cond.minDistanceKm !== undefined && km < cond.minDistanceKm) {
        return { matches: false, value: 0 };
      }
      const pace =
        Number(m.paceSecondsPerKm ?? 0) > 0
          ? Number(m.paceSecondsPerKm)
          : km > 0
            ? Math.round(session.durationSeconds / km)
            : 0;
      return { matches: pace > 0, value: pace };
    }
    case 'SWIMMING_DISTANCE_M': {
      const meters = Number(m.totalDistanceMeters ?? m.distanceMeters ?? 0);
      return { matches: meters > 0, value: meters };
    }
    case 'FITDANCE_DURATION_OR_SONGS': {
      if (cond.unit === 'músicas' || cond.unit === 'songs') {
        const songs = Number(m.songsCount ?? 0);
        return { matches: songs > 0, value: songs };
      }
      return { matches: durationMinutes > 0, value: Math.round(durationMinutes) };
    }
    case 'ANY_SPORT_SRPE_LOAD_AU': {
      const srpe =
        Number(session.load?.srpe ?? session.sessionalLoad ?? 0) ||
        Math.round(durationMinutes * (session.rpe || 6));
      return { matches: srpe > 0, value: srpe };
    }
    case 'ANY_SPORT_DURATION_RPE': {
      return { matches: durationMinutes > 0, value: Math.round(durationMinutes) };
    }
    case 'SPORT_SESSIONS_IN_WINDOW': {
      return { matches: true, value: 1 };
    }
    default:
      return { matches: false, value: 0 };
  }
}

/**
 * Avaliador puro de dano no HP do Boss com base nas sessões concluídas após `spawnedAt`.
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

  const evaluatedConditions: BossConditionDTO[] = conditions.map((cond) => {
    const candidatePool =
      cond.mode === 'accumulated' || cond.mode === 'sessions_count'
        ? windowedSessions
        : eligibleSessions;

    if (cond.mode === 'pace_under') {
      let bestPace = Infinity;
      let bestSessionId: string | null = null;

      for (const s of candidatePool) {
        const res = getSessionMetricForCondition(cond, s);
        if (res.matches && res.value < bestPace) {
          bestPace = res.value;
          bestSessionId = s.id;
        }
      }

      if (!Number.isFinite(bestPace)) {
        return { ...cond, currentValue: 0, progressPercent: 0, completed: false };
      }

      const completed = bestPace <= cond.targetValue;
      if (completed && bestSessionId) decisiveIds.add(bestSessionId);
      const progressPercent = completed
        ? 100
        : Math.max(5, Math.min(95, Math.round((cond.targetValue / bestPace) * 100)));

      return {
        ...cond,
        currentValue: Math.round(bestPace),
        progressPercent,
        completed,
      };
    }

    if (cond.mode === 'single_session') {
      let bestVal = 0;
      let bestSessionId: string | null = null;

      for (const s of candidatePool) {
        const res = getSessionMetricForCondition(cond, s);
        if (res.matches && res.value > bestVal) {
          bestVal = res.value;
          bestSessionId = s.id;
        }
      }

      const completed = bestVal >= cond.targetValue;
      if (bestVal > 0 && bestSessionId) decisiveIds.add(bestSessionId);
      const progressPercent = completed
        ? 100
        : Math.min(99, Math.max(0, Math.round((bestVal / cond.targetValue) * 100)));

      return {
        ...cond,
        currentValue: Number(bestVal.toFixed(2)),
        progressPercent,
        completed,
      };
    }

    // accumulated | sessions_count
    let sumVal = 0;
    for (const s of candidatePool) {
      const res = getSessionMetricForCondition(cond, s);
      if (res.matches) {
        sumVal += res.value;
        decisiveIds.add(s.id);
      }
    }

    const completed = sumVal >= cond.targetValue;
    const progressPercent = completed
      ? 100
      : Math.min(99, Math.max(0, Math.round((sumVal / cond.targetValue) * 100)));

    return {
      ...cond,
      currentValue: Number(sumVal.toFixed(2)),
      progressPercent,
      completed,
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

function normalizeDefeatedSummary(b: DefeatedBossSummaryDTO): DefeatedBossSummaryDTO {
  const sourceTier = getRankingTierByLevel(Math.max(1, b.lockedLevel));
  return {
    ...b,
    sourceTierLevel: b.sourceTierLevel ?? b.lockedLevel,
    sourceTierTitle: b.sourceTierTitle ?? sourceTier.title,
    sourceUniverse: b.sourceUniverse ?? b.universe ?? sourceTier.universe,
  };
}

function toActiveBossDTO(params: {
  stored: IStoredActiveBoss;
  bankedXp: number;
  activeSportKeys: readonly string[];
  injuries: readonly BossInjuryContextItem[];
  lastRerolledAt: Date | null;
}): ActiveBossGateDTO {
  const { stored, bankedXp, activeSportKeys, injuries, lastRerolledAt } = params;
  const rerollInfo = resolveRerollEligibility({
    drawnSports: stored.drawnSports,
    activeSportKeys,
    injuries,
    lastRerolledAt,
  });
  const sourceTier = getRankingTierByLevel(Math.max(1, stored.lockedLevel));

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
    drawnSports: stored.drawnSports,
    drawnSportNames: stored.drawnSportNames,
    lore: stored.lore,
    tacticalTip: stored.tacticalTip,
    hpRemainingPercent: stored.hpRemainingPercent,
    bankedXp,
    gateMinPoints: stored.gateMinPoints,
    windowDays: stored.windowDays,
    spawnedAt: stored.spawnedAt.toISOString(),
    expiresAt: stored.expiresAt ? stored.expiresAt.toISOString() : null,
    canReroll: rerollInfo.canReroll,
    rerollReason: rerollInfo.rerollReason,
    nextRerollAvailableAt: rerollInfo.nextRerollAvailableAt,
    conditions: stored.conditions,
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

export class BossGateService {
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
    let doc: IBossGateProgressDocument | null = await BossGateProgressModel.findOne({ userId });

    // Grandfathering na primeira vez: atletas já evoluídos começam no seu patamar atual desbloqueado
    if (!doc) {
      doc = await BossGateProgressModel.create({
        userId,
        ladderVersion: BASE_RANKING_MAX_LEVEL,
        highestUnlockedLevel: Math.max(1, earnedTier.level),
        lastDrawnSports: [],
        lastRerolledAt: null,
        pendingSpawnForLevel: null,
        lastSpawnError: null,
        activeBoss: null,
        defeatedBosses: [],
        lastDefeatedEvent: null,
      });
    }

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
        const generated = await generateBossGateChallenge({
          lockedTier: currentTier,
          targetTier,
          maxLadderLevel: BASE_RANKING_MAX_LEVEL,
          userSports,
          sessions,
          injuries,
          lastDrawnSports: doc!.lastDrawnSports ?? [],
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
      const evaluation = evaluateBossConditionsAgainstSessions({
        conditions: doc.activeBoss.conditions,
        windowDays: doc.activeBoss.windowDays,
        spawnedAt: doc.activeBoss.spawnedAt,
        sessions,
      });

      doc.activeBoss.conditions = evaluation.conditions;
      doc.activeBoss.hpRemainingPercent = evaluation.hpRemainingPercent;
      dirty = true;

      if (evaluation.isDefeated) {
        const defeatedBoss = doc.activeBoss;
        const prevTier = getRankingTierByLevel(Math.max(1, defeatedBoss.lockedLevel));
        const nextUnlockedTier = getRankingTierByLevel(Math.max(2, defeatedBoss.targetLevel));
        const hasReachedXpGate = totalOverallPoints >= defeatedBoss.gateMinPoints;
        const unlockedBankedXp = hasReachedXpGate
          ? Math.max(0, Math.round(totalOverallPoints - defeatedBoss.gateMinPoints))
          : 0;
        const defeatedAtIso = new Date().toISOString();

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
          defeatedAt: defeatedAtIso,
        };

        doc.defeatedBosses = [summaryItem, ...(doc.defeatedBosses ?? [])];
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
    const { userId, earnedTier, userSports, sessions, rankingContext } = params;
    let doc = await BossGateProgressModel.findOne({ userId });

    if (!doc) {
      doc = await BossGateProgressModel.create({
        userId,
        ladderVersion: BASE_RANKING_MAX_LEVEL,
        highestUnlockedLevel: Math.max(1, earnedTier.level),
        lastDrawnSports: [],
        lastRerolledAt: null,
        pendingSpawnForLevel: null,
        lastSpawnError: null,
        activeBoss: null,
        defeatedBosses: [],
        lastDefeatedEvent: null,
      });
    }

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
      const generated = await generateBossGateChallenge({
        lockedTier: currentTier,
        targetTier,
        maxLadderLevel: BASE_RANKING_MAX_LEVEL,
        userSports,
        sessions,
        injuries,
        lastDrawnSports: doc.lastDrawnSports ?? [],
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
    try {
      const generated = await generateBossGateChallenge({
        lockedTier,
        targetTier,
        maxLadderLevel: BASE_RANKING_MAX_LEVEL,
        userSports,
        sessions,
        injuries,
        lastDrawnSports: previousSports,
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
}

export const bossGateService = new BossGateService();
