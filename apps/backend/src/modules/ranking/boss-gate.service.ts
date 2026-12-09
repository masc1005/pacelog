import {
  BOSS_TACTICAL_REROLL_COOLDOWN_DAYS,
  RANKING_TIERS,
  doesSportConflictWithSevereInjury,
  type ActiveBossGateDTO,
  type BossConditionDTO,
  type BossDefeatedEventDTO,
  type BossRerollReason,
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
  generateBossGateChallenge,
  type ActiveSportCandidate,
  type BossCalibrationSessionItem,
  type BossInjuryContextItem,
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
  injuries: readonly BossInjuryContextItem[];
  lastRerolledAt: Date | null;
  now?: Date;
}): {
  canReroll: boolean;
  rerollReason: BossRerollReason;
  nextRerollAvailableAt: string | null;
} {
  const { drawnSports, injuries, lastRerolledAt, now = new Date() } = params;

  // Lesão ativa/em recuperação com severidade >= 5 conflitante libera Reroll imediato sem penalidade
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

function toActiveBossDTO(params: {
  stored: IStoredActiveBoss;
  bankedXp: number;
  injuries: readonly BossInjuryContextItem[];
  lastRerolledAt: Date | null;
}): ActiveBossGateDTO {
  const { stored, bankedXp, injuries, lastRerolledAt } = params;
  const rerollInfo = resolveRerollEligibility({
    drawnSports: stored.drawnSports,
    injuries,
    lastRerolledAt,
  });

  return {
    id: stored.id,
    status: 'ACTIVE',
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
  bankedXp: number;
  activeBoss: ActiveBossGateDTO | null;
  defeatedBosses: DefeatedBossSummaryDTO[];
  recentDefeatedBoss: DefeatedBossSummaryDTO | null;
  bossDefeatedEvent: BossDefeatedEventDTO | null;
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
   * Reconcilia o estado persistido do Boss Gate com os pontos totais e sessões do atleta:
   * - Inicializa atletas existentes no seu patamar atual (grandfathering sem rebaixar histórico).
   * - Avalia dano nas condições do Boss ativo e promove automaticamente se HP === 0%.
   * - Invoca um novo Guardião quando o XP atinge 100% do patamar desbloqueado atual.
   * - Guarda todo o XP excedente em `bankedXp` (Cofre de Espera).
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
  }): Promise<ReconciledBossRankingView> {
    const {
      userId,
      totalOverallPoints,
      earnedTier,
      earnedNextTier,
      earnedPointsToNextTier,
      earnedProgressPercent,
      userSports,
      sessions,
    } = params;

    const injuries = await this.loadActiveInjuries(userId);
    let doc: IBossGateProgressDocument | null = await BossGateProgressModel.findOne({ userId });

    // Grandfathering na primeira vez: atletas já evoluídos começam com seu patamar atual desbloqueado;
    // novos atletas começam em Nv. 1 e enfrentam o primeiro Boss ao atingir o Nv. 2.
    if (!doc) {
      doc = await BossGateProgressModel.create({
        userId,
        highestUnlockedLevel: Math.max(1, earnedTier.level),
        lastDrawnSports: [],
        lastRerolledAt: null,
        activeBoss: null,
        defeatedBosses: [],
        lastDefeatedEvent: null,
      });
    }

    let bossDefeatedEvent: BossDefeatedEventDTO | null = null;
    let dirty = false;

    // 1. Se existe um Boss ATIVO, avalia dano causado pelas sessões pós-spawn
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
        const unlockedBankedXp = Math.max(
          0,
          Math.round(totalOverallPoints - defeatedBoss.gateMinPoints)
        );
        const defeatedAtIso = new Date().toISOString();
        const prevTier =
          RANKING_TIERS[Math.max(0, defeatedBoss.lockedLevel - 1)] ?? RANKING_TIERS[0];
        const nextUnlockedTier =
          RANKING_TIERS[Math.min(RANKING_TIERS.length - 1, defeatedBoss.targetLevel - 1)] ??
          earnedTier;

        const summaryItem: DefeatedBossSummaryDTO = {
          id: defeatedBoss.id,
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
        doc.highestUnlockedLevel = Math.max(doc.highestUnlockedLevel, defeatedBoss.targetLevel);
        doc.lastDrawnSports = defeatedBoss.drawnSports;
        doc.activeBoss = null;
        doc.lastDefeatedEvent = {
          bossId: summaryItem.id,
          eventPayload: bossDefeatedEvent,
          createdAt: new Date(),
        };
      }
    }

    // 2. Se não há Boss ativo e o XP bruto já alcançou o próximo nível além de `highestUnlockedLevel`, invoca o Guardião!
    if (
      !doc.activeBoss &&
      earnedTier.level > doc.highestUnlockedLevel &&
      doc.highestUnlockedLevel < RANKING_TIERS.length
    ) {
      const lockedTier = RANKING_TIERS[doc.highestUnlockedLevel - 1] ?? RANKING_TIERS[0];
      const targetTier = RANKING_TIERS[doc.highestUnlockedLevel];

      if (targetTier && totalOverallPoints >= targetTier.minPoints) {
        const generated = await generateBossGateChallenge({
          lockedTier,
          targetTier,
          maxLadderLevel: RANKING_TIERS.length,
          userSports,
          sessions,
          injuries,
          lastDrawnSports: doc.lastDrawnSports ?? [],
        });

        const spawnedAt = new Date();
        const expiresAt = generated.windowDays
          ? new Date(spawnedAt.getTime() + generated.windowDays * MS_PER_DAY)
          : null;

        doc.activeBoss = {
          id: generated.id,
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
          expiresAt,
          conditions: generated.conditions,
        };
        dirty = true;
      }
    }

    if (dirty) {
      doc.markModified('activeBoss');
      doc.markModified('defeatedBosses');
      await doc.save();
    }

    const defeatedBosses = doc.defeatedBosses ?? [];
    const recentDefeatedBoss = defeatedBosses[0] ?? null;

    // 3. Monta a visão efetiva do patamar (travada em NV X se houver Boss ativo, ou livre)
    if (doc.activeBoss) {
      const lockedTier =
        RANKING_TIERS[Math.max(0, doc.activeBoss.lockedLevel - 1)] ?? RANKING_TIERS[0];
      const targetTier =
        RANKING_TIERS[Math.min(RANKING_TIERS.length - 1, doc.activeBoss.targetLevel - 1)] ?? null;
      const bankedXp = Math.max(
        0,
        Math.round(totalOverallPoints - doc.activeBoss.gateMinPoints)
      );

      const activeBossDTO = toActiveBossDTO({
        stored: doc.activeBoss,
        bankedXp,
        injuries,
        lastRerolledAt: doc.lastRerolledAt,
      });

      return {
        effectiveTier: lockedTier,
        effectiveNextTier: targetTier,
        effectivePointsToNextTier: 0,
        effectiveProgressPercent: 100,
        isPromotionLocked: true,
        bankedXp,
        activeBoss: activeBossDTO,
        defeatedBosses,
        recentDefeatedBoss,
        bossDefeatedEvent,
      };
    }

    return {
      effectiveTier: earnedTier,
      effectiveNextTier: earnedNextTier,
      effectivePointsToNextTier: earnedPointsToNextTier,
      effectiveProgressPercent: earnedProgressPercent,
      isPromotionLocked: false,
      bankedXp: 0,
      activeBoss: null,
      defeatedBosses,
      recentDefeatedBoss,
      bossDefeatedEvent,
    };
  }

  /**
   * Reroll Tático ("Adaptar Prova"):
   * - Imediato e sem consumir cooldown se houver conflito com lesão ativa/em recuperação (>= 5/10).
   * - Caso contrário, permitido 1x a cada 7 dias.
   */
  async rerollActiveBoss(params: {
    userId: string;
    userSports: readonly ActiveSportCandidate[];
    sessions: readonly BossCalibrationSessionItem[];
  }): Promise<void> {
    const { userId, userSports, sessions } = params;
    const doc = await BossGateProgressModel.findOne({ userId });

    if (!doc || !doc.activeBoss) {
      throw new HttpError(404, 'NO_ACTIVE_BOSS_GATE', {
        message: 'Não há Guardião de Patamar ativo para adaptar no momento.',
      });
    }

    const injuries = await this.loadActiveInjuries(userId);
    const eligibility = resolveRerollEligibility({
      drawnSports: doc.activeBoss.drawnSports,
      injuries,
      lastRerolledAt: doc.lastRerolledAt,
    });

    if (!eligibility.canReroll) {
      throw new HttpError(429, 'BOSS_REROLL_COOLDOWN', {
        message: 'Adaptação tática em recarga. Aguarde o prazo ou registre lesão conflitante.',
        nextRerollAvailableAt: eligibility.nextRerollAvailableAt,
      });
    }

    const lockedTier =
      RANKING_TIERS[Math.max(0, doc.activeBoss.lockedLevel - 1)] ?? RANKING_TIERS[0];
    const targetTier =
      RANKING_TIERS[Math.min(RANKING_TIERS.length - 1, doc.activeBoss.targetLevel - 1)] ??
      RANKING_TIERS[1];

    const previousSports = doc.activeBoss.drawnSports;
    const generated = await generateBossGateChallenge({
      lockedTier,
      targetTier,
      maxLadderLevel: RANKING_TIERS.length,
      userSports,
      sessions,
      injuries,
      lastDrawnSports: previousSports,
    });

    const spawnedAt = new Date();
    const expiresAt = generated.windowDays
      ? new Date(spawnedAt.getTime() + generated.windowDays * MS_PER_DAY)
      : null;

    doc.activeBoss = {
      id: generated.id,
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
      expiresAt,
      conditions: generated.conditions,
    };

    doc.lastDrawnSports = previousSports;
    if (eligibility.rerollReason !== 'injury_conflict') {
      doc.lastRerolledAt = spawnedAt;
    }

    doc.markModified('activeBoss');
    await doc.save();
  }
}

export const bossGateService = new BossGateService();
