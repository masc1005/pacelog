import {
  ATHLETIC_DOMAIN_META,
  BASE_RANKING_MAX_LEVEL,
  SPORT_KEYS,
  RankingDetailsSchema,
  RankingSummarySchema,
  TalentTreeSchema,
  getRankingTierByLevel,
  resolveSportDomain,
  resolveSportTierByPoints,
  resolveTierByPoints,
  resolveUnifiedAthleteClass,
  type AthleticDomainId,
  type BossDefeatedEventDTO,
  type DefeatedBossSummaryDTO,
  type ConvergenceStateDTO,
  type RankingDetails,
  type RankingPillarBreakdownItem,
  type RankingSportContribution,
  type RankingSummary,
  type RankingTimelineEvent,
  type RankingUnlockedMilestone,
  type SportKey,
  type SportRankingItemDTO,
  type SportRankTrend,
  type TalentTreeDTO,
  type UpdateConvergencePreferencesInput,
  type WeekStart,
} from '@pacelog/shared';
import { SessionModel } from '../sessions/session.model.js';
import { ActiveStrengthSessionModel } from '../strength/strength-session.model.js';
import { UserSportModel } from '../settings/userSport.model.js';
import { UserSettingsModel } from '../settings/settings.model.js';
import { ProfileModel } from '../profile/profile.model.js';
import { DailyReadinessModel } from '../readiness/readiness.model.js';
import { PhysiqueAssessmentModel } from '../physique/physique.model.js';
import {
  buildUserTalentTreeCacheKey,
  computeTalentTreeWithAudit,
} from './talent-tree.service.js';
import {
  computeConvergenceState,
  type ConvergenceSportStatInput,
} from './convergence.engine.js';
import { bossGateService } from './boss-gate.service.js';
import { scopedFilter } from '../../utils/scopedQuery.js';
import { cache } from '../../config/cache.js';
import {
  buildUserRankingCacheKey,
  buildUserRankingDetailsCacheKey,
  invalidateUserRankingOnlyCache,
} from '../../utils/userDomainCache.js';
import { HttpError } from '../../utils/httpError.js';
import {
  calculateActiveStreak,
  formatDateInTimeZone,
  resolveValidTimeZone,
} from '../progress/streak.service.js';
import { buildSessionLoad } from '../progress/load/load.service.js';
import {
  calculateConfidence,
  calculateFourWeekBaseline,
  calculateWeeklySrpeLoad,
} from '../progress/baseline.service.js';
import {
  compareBoxing,
  compareCycling,
  compareFitDance,
  compareFootball,
  compareFutevolei,
  compareJiuJitsu,
  compareRunning,
  compareStrength,
  compareSwimming,
} from '../progress/comparison/index.js';

export const RANKING_CACHE_TTL_SECONDS = 300; // 5 min
export const INACTIVITY_GRACE_DAYS = 14;

// Limites rígidos de recalibração hardcore (25 patamares)
const MIN_VALID_SESSION_PTS = 18;
const MAX_VALID_SESSION_PTS = 25;
const MAX_COUNTED_SESSIONS_PER_DAY = 2;
const WEEKLY_SESSION_PTS_CAP = 120;
const WEEKLY_LOAD_PTS_CAP = 60;
const WEEKLY_CONSISTENCY_BASE_PTS = 15;
const WEEKLY_CONSISTENCY_STEP_PTS = 5;
const WEEKLY_CONSISTENCY_PTS_CAP = 50;
const PROGRESSION_CYCLE_MIN_PTS = 35;
const PROGRESSION_CYCLE_MAX_PTS = 70;

const DAILY_SRPE_CAP = 900;
const OVERALL_WEEKLY_SRPE_CAP = 3200;
const SPORT_WEEKLY_SRPE_CAP = 2400;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const SPORT_DISPLAY_NAMES: Record<string, string> = {
  running: 'Corrida',
  football: 'Futebol',
  futevolei: 'Futevôlei',
  boxing: 'Boxe',
  strength: 'Musculação',
  swimming: 'Natação',
  cycling: 'Ciclismo',
  jiujitsu: 'Jiu-Jitsu',
  fitdance: 'FitDance',
};

export interface RankingSessionRecord {
  id: string;
  sportKey: string;
  title?: string;
  startedAt: Date | string;
  durationSeconds: number;
  rpe?: number;
  sessionalLoad?: number | null;
  load?: { srpe?: number | null } | null;
  metrics?: Record<string, any>;
}

export interface RankingUserSportInput {
  sportKey: string;
  displayName: string;
  domain?: AthleticDomainId | string | null;
  isActive?: boolean;
}

export interface ComputeRankingInput {
  sessions: RankingSessionRecord[];
  userSports?: RankingUserSportInput[];
  timezone?: string;
  weekStart?: WeekStart;
  streakGraceDays?: number;
  referenceDate?: Date;
  readinessCount?: number;
  physiqueAssessmentsCount?: number;
  convergenceFocusDomains?: AthleticDomainId[];
  equippedSynergyTitleId?: string | null;
  strengthBossBonusEvents?: Array<{
    sessionId: string;
    date: string;
    bonusXp: number;
    bossName?: string;
  }>;
}

interface NormalizedRankingSession {
  id: string;
  sportKey: string;
  title?: string;
  startedAt: Date;
  dayKey: string;
  durationSeconds: number;
  rpe: number;
  srpe: number;
  sessionPoints: number;
  sessionalLoad: number;
  load: { srpe: number };
  metrics: Record<string, any>;
}

interface ProgressionCycleEvent {
  sportKey: string;
  endedAt: Date;
  rawBonus: number;
  bestImprovementPct: number;
  loadDeltaPct: number;
}

interface CountedSessionAudit {
  session: NormalizedRankingSession;
  awardedPoints: number;
}

interface WeekAuditEntry {
  weekIdx: number;
  activeDays: number;
  consecutiveWeeks: number;
  cappedSessionPts: number;
  weekLoadPts: number;
  weekConsistencyPts: number;
  endedAt: Date;
}

interface ScopeScoreResult {
  points: number;
  consistencyPoints: number;
  volumePoints: number;
  sessionsPoints: number;
  loadPoints: number;
  progressionPoints: number;
  inactivityShieldDaysLeft: number;
  decayMultiplier: number;
  trend: SportRankTrend;
  totalValidSessions: number;
  activeWeeksCount: number;
  longestStreakWeeks: number;
  totalLoadAu: number;
  activeStreakBonus: number;
  countedSessionsAudit: CountedSessionAudit[];
  weekAudits: WeekAuditEntry[];
  progressionCycles: Array<ProgressionCycleEvent & { weightedBonus: number }>;
}

interface SportProgressionEval {
  totalBonusPoints: number;
  cycles: ProgressionCycleEvent[];
  recentImproved: boolean;
  recentDeclined: boolean;
  recentLoadDeltaPct: number;
  recentCount: number;
  priorCount: number;
}

function parseDayKeyUtcMs(dayKey: string): number {
  const [y, m, d] = dayKey.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function diffCalendarDays(laterDayKey: string, earlierDayKey: string): number {
  return Math.round((parseDayKeyUtcMs(laterDayKey) - parseDayKeyUtcMs(earlierDayKey)) / MS_PER_DAY);
}

/**
 * Converte um `dayKey` (YYYY-MM-DD no fuso do atleta) para o índice inteiro da semana calendário,
 * garantindo que semanas consecutivas tenham diferença exata de +1.
 */
function getCalendarWeekIndex(dayKey: string, weekStart: WeekStart): number {
  const utcMs = parseDayKeyUtcMs(dayKey);
  const dayOfWeek = new Date(utcMs).getUTCDay(); // 0 = Dom .. 6 = Sáb
  const diffToStart =
    weekStart === 'monday' ? (dayOfWeek === 0 ? 6 : dayOfWeek - 1) : dayOfWeek;
  const weekStartMs = utcMs - diffToStart * MS_PER_DAY;
  return Math.round(weekStartMs / (7 * MS_PER_DAY));
}

/**
 * Pontuação individual por sessão concluída:
 * - Sessões válidas (>= 15 min): entre 18 e 25 pontos conforme duração e intensidade (RPE).
 * - Sessões curtíssimas (< 15 min): proporcional abaixo de 18 pts para impedir micro-farming.
 */
function calculateSingleSessionPoints(durationSeconds: number, rpe: number): number {
  if (durationSeconds <= 0) return 0;
  const durationMinutes = durationSeconds / 60;
  if (durationMinutes < 15) {
    return Math.max(3, Math.round(MIN_VALID_SESSION_PTS * (durationMinutes / 15)));
  }

  const durationFactor = Math.min(1, Math.max(0, (durationMinutes - 15) / 60));
  const intensityFactor = Math.min(1, Math.max(0, (rpe - 4) / 5));
  const combinedEffort = durationFactor * 0.65 + intensityFactor * 0.35;

  return Math.min(
    MAX_VALID_SESSION_PTS,
    Math.max(
      MIN_VALID_SESSION_PTS,
      Math.round(
        MIN_VALID_SESSION_PTS +
          (MAX_VALID_SESSION_PTS - MIN_VALID_SESSION_PTS) * combinedEffort
      )
    )
  );
}

function normalizeSessions(
  rawSessions: RankingSessionRecord[],
  tz: string
): NormalizedRankingSession[] {
  const normalized: NormalizedRankingSession[] = [];

  for (const item of rawSessions) {
    const startedAt = item.startedAt instanceof Date ? item.startedAt : new Date(item.startedAt);
    if (Number.isNaN(startedAt.getTime())) continue;

    const durationSeconds = Math.max(0, Number(item.durationSeconds) || 0);
    const rpe = Math.min(10, Math.max(1, Number(item.rpe) || 6));

    const explicitSrpe = Number(item.load?.srpe ?? item.sessionalLoad ?? NaN);
    let srpe = 0;
    if (Number.isFinite(explicitSrpe) && explicitSrpe > 0) {
      srpe = explicitSrpe;
    } else if (durationSeconds > 0) {
      const built = buildSessionLoad(rpe, durationSeconds, 'completed');
      srpe = built.sessionalLoad ?? 0;
    }

    const sessionPoints = calculateSingleSessionPoints(durationSeconds, rpe);

    normalized.push({
      id: String(item.id),
      sportKey: String(item.sportKey),
      title: typeof item.title === 'string' && item.title.trim() ? item.title.trim() : undefined,
      startedAt,
      dayKey: formatDateInTimeZone(startedAt, tz),
      durationSeconds,
      rpe,
      srpe,
      sessionPoints,
      sessionalLoad: srpe,
      load: { srpe },
      metrics: item.metrics ?? {},
    });
  }

  normalized.sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
  return normalized;
}

function runSportComparator(
  sportKey: string,
  currentSessions: NormalizedRankingSession[],
  baselineSessions: NormalizedRankingSession[]
): {
  primaryMetric: { status: string; direction: string; relativeChangePercent: number } | null;
  secondaryMetrics: Array<{ status: string; direction: string; relativeChangePercent: number }>;
} {
  if (sportKey === 'running') return compareRunning(currentSessions as any, baselineSessions as any);
  if (sportKey === 'football') return compareFootball(currentSessions as any, baselineSessions as any);
  if (sportKey === 'futevolei') return compareFutevolei(currentSessions as any, baselineSessions as any);
  if (sportKey === 'boxing') return compareBoxing(currentSessions as any, baselineSessions as any);
  if (sportKey === 'strength') return compareStrength(currentSessions as any, baselineSessions as any);
  if (sportKey === 'cycling') return compareCycling(currentSessions as any, baselineSessions as any);
  if (sportKey === 'jiujitsu') return compareJiuJitsu(currentSessions as any, baselineSessions as any);
  if (sportKey === 'swimming') return compareSwimming(currentSessions as any, baselineSessions as any);
  if (sportKey === 'fitdance') return compareFitDance(currentSessions as any, baselineSessions as any);
  return { primaryMetric: null, secondaryMetrics: [] };
}

function scoreComparisonWindow(
  sportKey: string,
  currentWindow: NormalizedRankingSession[],
  baselineWindow: NormalizedRankingSession[],
  confidenceMult: number,
  weekStart: WeekStart
): {
  bonus: number;
  bestImprovementPct: number;
  hasDecline: boolean;
  loadDeltaPct: number;
} {
  if (currentWindow.length < 2 || baselineWindow.length < 2) {
    return { bonus: 0, bestImprovementPct: 0, hasDecline: false, loadDeltaPct: 0 };
  }

  const comp = runSportComparator(sportKey, currentWindow, baselineWindow);
  const allMetrics = [
    ...(comp.primaryMetric ? [comp.primaryMetric] : []),
    ...(comp.secondaryMetrics ?? []),
  ];

  const hasDecline = comp.primaryMetric?.status === 'declined';
  let bestImprovementPct = 0;
  let improvedMetricsCount = 0;

  for (const metric of allMetrics) {
    if (metric.status === 'improved' && metric.relativeChangePercent > 0) {
      improvedMetricsCount += 1;
      bestImprovementPct = Math.max(bestImprovementPct, metric.relativeChangePercent);
    } else if (
      metric.direction === 'neutral' &&
      metric.status === 'changed' &&
      metric.relativeChangePercent > 0
    ) {
      improvedMetricsCount += 1;
      bestImprovementPct = Math.max(bestImprovementPct, metric.relativeChangePercent * 0.75);
    }
  }

  const baseWeeklyLoads = calculateWeeklySrpeLoad(baselineWindow as any, weekStart);
  const currWeeklyLoads = calculateWeeklySrpeLoad(currentWindow as any, weekStart);
  const baselineAvgLoad = calculateFourWeekBaseline(baseWeeklyLoads) ?? 0;
  const currentAvgLoad = calculateFourWeekBaseline(currWeeklyLoads) ?? 0;

  let loadDeltaPct = 0;
  if (baselineAvgLoad >= 180 && currentAvgLoad > 0) {
    loadDeltaPct = Math.round(((currentAvgLoad - baselineAvgLoad) / baselineAvgLoad) * 1000) / 10;
  }

  const beatMetricBaseline = !hasDecline && bestImprovementPct >= 1.5;
  const beatLoadBaseline = !hasDecline && baselineAvgLoad >= 220 && loadDeltaPct >= 12;

  if (!beatMetricBaseline && !beatLoadBaseline) {
    return { bonus: 0, bestImprovementPct, hasDecline, loadDeltaPct };
  }

  const gainMagnitude = Math.max(bestImprovementPct, beatLoadBaseline ? loadDeltaPct * 0.4 : 0);
  const rawBonus =
    PROGRESSION_CYCLE_MIN_PTS +
    Math.min(25, Math.round(10 * Math.log1p(gainMagnitude))) +
    (improvedMetricsCount >= 2 ? 6 : 0) +
    (beatLoadBaseline ? 4 : 0);

  const scaledBonus = Math.round(
    PROGRESSION_CYCLE_MIN_PTS + (rawBonus - PROGRESSION_CYCLE_MIN_PTS) * confidenceMult
  );

  return {
    bonus: Math.min(PROGRESSION_CYCLE_MAX_PTS, Math.max(PROGRESSION_CYCLE_MIN_PTS, scaledBonus)),
    bestImprovementPct,
    hasDecline,
    loadDeltaPct,
  };
}

/**
 * Avalia evolução real em ciclos de 4 semanas (28 dias) contra a linha de base histórica anterior.
 * Atribui bônus estritamente entre +35 e +70 pts apenas quando métricas reais superam a linha de base.
 */
function evaluateSportProgression(
  sportKey: string,
  sportSessions: NormalizedRankingSession[],
  anchorDate: Date,
  weekStart: WeekStart
): SportProgressionEval {
  const dayCounts = new Map<string, number>();
  for (const s of sportSessions) {
    dayCounts.set(s.dayKey, (dayCounts.get(s.dayKey) ?? 0) + 1);
  }

  const anchorMs = anchorDate.getTime();
  const twentyEightDaysAgo = new Date(anchorMs - 28 * MS_PER_DAY);
  const fiftySixDaysAgo = new Date(anchorMs - 56 * MS_PER_DAY);

  const recent28d = sportSessions.filter(
    (s) => s.startedAt >= twentyEightDaysAgo && s.startedAt <= anchorDate
  );
  const prior28d = sportSessions.filter(
    (s) => s.startedAt >= fiftySixDaysAgo && s.startedAt < twentyEightDaysAgo
  );

  if (dayCounts.size < 5 || sportSessions.length < 6) {
    return {
      totalBonusPoints: 0,
      cycles: [],
      recentImproved: false,
      recentDeclined: false,
      recentLoadDeltaPct: 0,
      recentCount: recent28d.length,
      priorCount: prior28d.length,
    };
  }

  const firstMs = sportSessions[0].startedAt.getTime();
  const lastMs = sportSessions[sportSessions.length - 1].startedAt.getTime();
  const historySpanDays = Math.max(
    1,
    diffCalendarDays(sportSessions[sportSessions.length - 1].dayKey, sportSessions[0].dayKey) + 1
  );

  if (historySpanDays < 21) {
    return {
      totalBonusPoints: 0,
      cycles: [],
      recentImproved: false,
      recentDeclined: false,
      recentLoadDeltaPct: 0,
      recentCount: recent28d.length,
      priorCount: prior28d.length,
    };
  }

  let effectiveSessionsCount = 0;
  for (const countOnDay of dayCounts.values()) {
    effectiveSessionsCount += Math.min(MAX_COUNTED_SESSIONS_PER_DAY, countOnDay);
  }

  const confidence = calculateConfidence(effectiveSessionsCount, historySpanDays);
  const confidenceMult = confidence === 'high' ? 1.0 : confidence === 'medium' ? 0.85 : 0.7;

  const blockMs = 28 * MS_PER_DAY;
  let totalBonusPoints = 0;
  const cycles: ProgressionCycleEvent[] = [];

  if (lastMs - firstMs < blockMs) {
    // Entre 3 e 4 semanas de histórico consistente: compara metade final com linha de base inicial
    const mid = Math.floor(sportSessions.length / 2);
    const baseHalf = sportSessions.slice(0, mid);
    const currHalf = sportSessions.slice(mid);
    const res = scoreComparisonWindow(sportKey, currHalf, baseHalf, confidenceMult, weekStart);
    totalBonusPoints += res.bonus;
    if (res.bonus > 0) {
      cycles.push({
        sportKey,
        endedAt: currHalf[currHalf.length - 1]?.startedAt ?? anchorDate,
        rawBonus: res.bonus,
        bestImprovementPct: res.bestImprovementPct,
        loadDeltaPct: res.loadDeltaPct,
      });
    }

    return {
      totalBonusPoints,
      cycles,
      recentImproved: res.bonus > 0,
      recentDeclined: res.hasDecline,
      recentLoadDeltaPct: res.loadDeltaPct,
      recentCount: currHalf.length,
      priorCount: baseHalf.length,
    };
  }

  // Avalia mesociclos cronológicos de 28 dias contra a linha de base histórica anterior (até 56d prévios)
  let windowEndMs = firstMs + 2 * blockMs;
  while (windowEndMs <= anchorMs + blockMs * 0.5) {
    const clampedEndMs = Math.min(anchorMs, windowEndMs);
    const currentStartMs = clampedEndMs - blockMs;
    const baselineStartMs = Math.max(firstMs, currentStartMs - 2 * blockMs);

    const currentWindow = sportSessions.filter(
      (s) => s.startedAt.getTime() >= currentStartMs && s.startedAt.getTime() <= clampedEndMs
    );
    const baselineWindow = sportSessions.filter(
      (s) => s.startedAt.getTime() >= baselineStartMs && s.startedAt.getTime() < currentStartMs
    );

    const cycleRes = scoreComparisonWindow(
      sportKey,
      currentWindow,
      baselineWindow,
      confidenceMult,
      weekStart
    );
    totalBonusPoints += cycleRes.bonus;
    if (cycleRes.bonus > 0) {
      const lastInWindow = currentWindow[currentWindow.length - 1];
      cycles.push({
        sportKey,
        endedAt: lastInWindow ? lastInWindow.startedAt : new Date(clampedEndMs),
        rawBonus: cycleRes.bonus,
        bestImprovementPct: cycleRes.bestImprovementPct,
        loadDeltaPct: cycleRes.loadDeltaPct,
      });
    }

    if (clampedEndMs >= anchorMs) break;
    windowEndMs += blockMs;
  }

  const recentEval = scoreComparisonWindow(
    sportKey,
    recent28d,
    prior28d,
    confidenceMult,
    weekStart
  );

  return {
    totalBonusPoints,
    cycles,
    recentImproved: recentEval.bonus > 0 || recentEval.bestImprovementPct >= 2,
    recentDeclined: recentEval.hasDecline,
    recentLoadDeltaPct: recentEval.loadDeltaPct,
    recentCount: recent28d.length,
    priorCount: prior28d.length,
  };
}

function computeScopeScore(
  sessions: NormalizedRankingSession[],
  mode: 'overall' | 'sport',
  options: {
    tz: string;
    weekStart: WeekStart;
    streakGraceDays: number;
    referenceDate: Date;
    sportKey?: string;
  }
): ScopeScoreResult {
  if (sessions.length === 0) {
    return {
      points: 0,
      consistencyPoints: 0,
      volumePoints: 0,
      sessionsPoints: 0,
      loadPoints: 0,
      progressionPoints: 0,
      inactivityShieldDaysLeft: INACTIVITY_GRACE_DAYS,
      decayMultiplier: 1,
      trend: 'stable',
      totalValidSessions: 0,
      activeWeeksCount: 0,
      longestStreakWeeks: 0,
      totalLoadAu: 0,
      activeStreakBonus: 0,
      countedSessionsAudit: [],
      weekAudits: [],
      progressionCycles: [],
    };
  }

  const { tz, weekStart, streakGraceDays, referenceDate } = options;
  const referenceDayKey = formatDateInTimeZone(referenceDate, tz);
  const lastSession = sessions[sessions.length - 1];
  const lastSessionDayKey = lastSession.dayKey;

  const daysSinceLastSession = Math.max(0, diffCalendarDays(referenceDayKey, lastSessionDayKey));
  const inactivityShieldDaysLeft = Math.max(0, INACTIVITY_GRACE_DAYS - daysSinceLastSession);
  const daysOverGrace = Math.max(0, daysSinceLastSession - INACTIVITY_GRACE_DAYS);

  // Proteção de patamar: 14 dias de carência sem penalidade (descanso planejado / deload).
  // Após o 14º dia sem treinar, decaimento suave de 1.5% ao dia até o piso de 45%.
  const decayMultiplier =
    daysOverGrace > 0 ? Math.max(0.45, 1 - daysOverGrace * 0.015) : 1;

  const anchorDate =
    lastSession.startedAt.getTime() <= referenceDate.getTime()
      ? lastSession.startedAt
      : referenceDate;

  // 1. Agrupamento diário anti-inflação (máx 2 sessões contabilizadas e teto de sRPE diário)
  const sessionsByDay = new Map<string, NormalizedRankingSession[]>();
  for (const s of sessions) {
    const list = sessionsByDay.get(s.dayKey);
    if (list) {
      list.push(s);
    } else {
      sessionsByDay.set(s.dayKey, [s]);
    }
  }

  interface WeekAggregate {
    activeDays: number;
    sessionPointsSum: number;
    srpeSum: number;
    countedSessions: NormalizedRankingSession[];
    endedAt: Date;
  }

  const weekMap = new Map<number, WeekAggregate>();
  let totalValidSessions = 0;
  let totalLoadAu = 0;

  for (const [dayKey, daySessions] of sessionsByDay.entries()) {
    const sortedByPts = [...daySessions].sort((a, b) => b.sessionPoints - a.sessionPoints);
    const countedSessions = sortedByPts
      .slice(0, MAX_COUNTED_SESSIONS_PER_DAY)
      .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
    const daySessionPts = countedSessions.reduce((sum, s) => sum + s.sessionPoints, 0);
    const daySrpe = Math.min(
      DAILY_SRPE_CAP,
      daySessions.reduce((sum, s) => sum + s.srpe, 0)
    );

    totalValidSessions += countedSessions.length;
    totalLoadAu += daySrpe;

    const lastDaySession = daySessions[daySessions.length - 1];
    const weekIdx = getCalendarWeekIndex(dayKey, weekStart);
    const existing = weekMap.get(weekIdx);
    if (existing) {
      existing.activeDays += 1;
      existing.sessionPointsSum += daySessionPts;
      existing.srpeSum += daySrpe;
      existing.countedSessions.push(...countedSessions);
      if (lastDaySession.startedAt.getTime() > existing.endedAt.getTime()) {
        existing.endedAt = lastDaySession.startedAt;
      }
    } else {
      weekMap.set(weekIdx, {
        activeDays: 1,
        sessionPointsSum: daySessionPts,
        srpeSum: daySrpe,
        countedSessions: [...countedSessions],
        endedAt: lastDaySession.startedAt,
      });
    }
  }

  // 2. Soma semanal acumulada com tetos rígidos:
  // - Sessões concluídas: máx 120 pts/semana
  // - Carga sustentada (sRPE-TL): curva logarítmica com teto de 60 pts/semana
  // - Consistência semanal: +15 pts/semana ativa crescendo até +50 pts após 8+ semanas seguidas
  const sortedWeekIndices = Array.from(weekMap.keys()).sort((a, b) => a - b);
  const weeklySrpeCap = mode === 'overall' ? OVERALL_WEEKLY_SRPE_CAP : SPORT_WEEKLY_SRPE_CAP;

  let totalSessionPts = 0;
  let totalLoadPts = 0;
  let totalWeeklyConsistencyPts = 0;
  let consecutiveActiveWeeks = 0;
  let longestStreakWeeks = 0;
  let prevWeekIdx: number | null = null;

  const countedSessionsAudit: CountedSessionAudit[] = [];
  const weekAudits: WeekAuditEntry[] = [];

  for (const weekIdx of sortedWeekIndices) {
    const wk = weekMap.get(weekIdx)!;

    if (prevWeekIdx !== null) {
      const gapWeeks = weekIdx - prevWeekIdx - 1;
      if (gapWeeks === 1 && consecutiveActiveWeeks >= 4) {
        // 1 semana de deload reduz levemente o embalo sem zerar toda a sequência
        consecutiveActiveWeeks = Math.max(1, consecutiveActiveWeeks - 2);
      } else if (gapWeeks >= 1) {
        consecutiveActiveWeeks = 0;
      }
    }

    const cappedWeekSessionPts = Math.min(WEEKLY_SESSION_PTS_CAP, wk.sessionPointsSum);
    totalSessionPts += cappedWeekSessionPts;

    const orderedWeekSessions = [...wk.countedSessions].sort(
      (a, b) => a.startedAt.getTime() - b.startedAt.getTime()
    );
    let remainingWeekCap = WEEKLY_SESSION_PTS_CAP;
    for (const cs of orderedWeekSessions) {
      const awarded = Math.max(0, Math.min(cs.sessionPoints, remainingWeekCap));
      remainingWeekCap = Math.max(0, remainingWeekCap - awarded);
      countedSessionsAudit.push({ session: cs, awardedPoints: awarded });
    }

    const clampedWeekSrpe = Math.min(weeklySrpeCap, wk.srpeSum);
    let weekLoadPts = 0;
    if (clampedWeekSrpe > 0) {
      weekLoadPts =
        mode === 'overall'
          ? Math.min(
              WEEKLY_LOAD_PTS_CAP,
              Math.round(17.6 * Math.log1p(clampedWeekSrpe / 110))
            )
          : Math.min(
              WEEKLY_LOAD_PTS_CAP,
              Math.round(19.0 * Math.log1p(clampedWeekSrpe / 105))
            );
      totalLoadPts += weekLoadPts;
    }

    let weekConsistencyPts = 0;
    if (wk.activeDays >= 2) {
      consecutiveActiveWeeks += 1;
      longestStreakWeeks = Math.max(longestStreakWeeks, consecutiveActiveWeeks);
      weekConsistencyPts = Math.min(
        WEEKLY_CONSISTENCY_PTS_CAP,
        WEEKLY_CONSISTENCY_BASE_PTS + (consecutiveActiveWeeks - 1) * WEEKLY_CONSISTENCY_STEP_PTS
      );
      totalWeeklyConsistencyPts += weekConsistencyPts;
    } else if (wk.activeDays === 1) {
      if (mode === 'sport') {
        weekConsistencyPts = 10;
        totalWeeklyConsistencyPts += 10;
      } else {
        consecutiveActiveWeeks = 0;
        weekConsistencyPts = 5;
        totalWeeklyConsistencyPts += 5;
      }
    }

    weekAudits.push({
      weekIdx,
      activeDays: wk.activeDays,
      consecutiveWeeks: consecutiveActiveWeeks,
      cappedSessionPts: cappedWeekSessionPts,
      weekLoadPts,
      weekConsistencyPts,
      endedAt: wk.endedAt,
    });

    prevWeekIdx = weekIdx;
  }

  // Bônus complementar da sequência ativa atual (streak.service.ts)
  const effectiveGrace =
    mode === 'overall' ? Math.max(1, streakGraceDays) : Math.max(2, streakGraceDays);
  const activeStreakDays = calculateActiveStreak(
    sessions.map((s) => s.startedAt),
    anchorDate,
    tz,
    effectiveGrace
  );
  const activeStreakBonus =
    activeStreakDays >= 3 ? Math.min(45, Math.round(activeStreakDays * 1.5)) : 0;

  const rawConsistency = totalWeeklyConsistencyPts + activeStreakBonus;
  const rawVolume = totalSessionPts + totalLoadPts;

  // 3. Evolução real (bônus de +35 a +70 pts por ciclo superando baseline histórica)
  let rawProgression = 0;
  let trend: SportRankTrend = 'stable';
  const progressionCycles: Array<ProgressionCycleEvent & { weightedBonus: number }> = [];

  if (mode === 'sport' && options.sportKey) {
    const evalRes = evaluateSportProgression(options.sportKey, sessions, anchorDate, weekStart);
    rawProgression = evalRes.totalBonusPoints;
    for (const c of evalRes.cycles) {
      progressionCycles.push({ ...c, weightedBonus: c.rawBonus });
    }

    if (
      daysOverGrace > 0 ||
      evalRes.recentDeclined ||
      (evalRes.recentCount === 0 && evalRes.priorCount > 0)
    ) {
      trend = 'down';
    } else if (evalRes.recentImproved || evalRes.recentLoadDeltaPct >= 10) {
      trend = 'up';
    } else {
      trend = 'stable';
    }
  } else {
    const bySportMap = new Map<string, NormalizedRankingSession[]>();
    for (const s of sessions) {
      const arr = bySportMap.get(s.sportKey) ?? [];
      arr.push(s);
      bySportMap.set(s.sportKey, arr);
    }

    const sportEvals: Array<{ sportKey: string; evalRes: SportProgressionEval }> = [];
    for (const [sportKey, sportList] of bySportMap.entries()) {
      const evalRes = evaluateSportProgression(sportKey, sportList, anchorDate, weekStart);
      if (evalRes.totalBonusPoints > 0) {
        sportEvals.push({ sportKey, evalRes });
      }
    }
    sportEvals.sort((a, b) => b.evalRes.totalBonusPoints - a.evalRes.totalBonusPoints);

    // Modalidade principal soma 100%, modalidades adicionais somam sinergia controlada (60% / 40%)
    rawProgression = sportEvals.reduce((acc, entry, idx) => {
      const weight = idx === 0 ? 1 : idx === 1 ? 0.6 : 0.4;
      const weightedSportTotal = Math.round(entry.evalRes.totalBonusPoints * weight);

      let distributed = 0;
      entry.evalRes.cycles.forEach((c, cIdx) => {
        const isLast = cIdx === entry.evalRes.cycles.length - 1;
        const cycleWeighted = isLast
          ? Math.max(0, weightedSportTotal - distributed)
          : Math.round(c.rawBonus * weight);
        distributed += cycleWeighted;
        progressionCycles.push({ ...c, weightedBonus: cycleWeighted });
      });

      return acc + weightedSportTotal;
    }, 0);
  }

  const consistencyPoints = Math.round(rawConsistency * decayMultiplier);
  const volumePoints = Math.round(rawVolume * decayMultiplier);
  const sessionsPoints = Math.min(volumePoints, Math.round(totalSessionPts * decayMultiplier));
  const loadPoints = Math.max(0, volumePoints - sessionsPoints);
  const progressionPoints = Math.round(rawProgression * decayMultiplier);
  const points = consistencyPoints + volumePoints + progressionPoints;

  return {
    points,
    consistencyPoints,
    volumePoints,
    sessionsPoints,
    loadPoints,
    progressionPoints,
    inactivityShieldDaysLeft,
    decayMultiplier,
    trend,
    totalValidSessions,
    activeWeeksCount: sortedWeekIndices.length,
    longestStreakWeeks,
    totalLoadAu: Math.round(totalLoadAu),
    activeStreakBonus,
    countedSessionsAudit,
    weekAudits,
    progressionCycles,
  };
}

function formatSessionTimelineTitle(session: NormalizedRankingSession): string {
  const sportLabel = SPORT_DISPLAY_NAMES[session.sportKey] || session.sportKey;
  const durationMin = Math.max(1, Math.round(session.durationSeconds / 60));
  const baseTitle = session.title ? session.title : sportLabel;
  return `${baseTitle} (${durationMin} min, RPE ${session.rpe})`;
}

/**
 * Calcula o estado completo da Árvore de Convergência por Domínios filtrando estritamente
 * os esportes ativos (`isActive === true`) em `input.userSports` (com fallback seguro quando omitido em testes).
 */
function buildConvergenceFromNormalized(
  normalizedSessions: NormalizedRankingSession[],
  input: ComputeRankingInput,
  options: {
    tz: string;
    weekStart: WeekStart;
    streakGraceDays: number;
    referenceDate: Date;
  }
): ConvergenceStateDTO {
  const sixtyDaysAgoMs = options.referenceDate.getTime() - 60 * MS_PER_DAY;

  let effectiveUserSports: RankingUserSportInput[];
  if (input.userSports && input.userSports.length > 0) {
    effectiveUserSports = input.userSports;
  } else {
    const inferredKeys = Array.from(new Set(normalizedSessions.map((s) => s.sportKey)));
    effectiveUserSports = (inferredKeys.length > 0 ? inferredKeys : ['strength']).map((k) => ({
      sportKey: k,
      displayName: SPORT_DISPLAY_NAMES[k] || k,
      domain: resolveSportDomain(k, undefined, SPORT_DISPLAY_NAMES[k] || k),
      isActive: true,
    }));
  }

  const sportStats: ConvergenceSportStatInput[] = [];
  for (const us of effectiveUserSports) {
    if (us.isActive !== true) continue;
    const sportSessions = normalizedSessions.filter((s) => s.sportKey === us.sportKey);
    const allTimeScore = computeScopeScore(sportSessions, 'sport', {
      ...options,
      sportKey: us.sportKey,
    });
    const recentSessions = sportSessions.filter(
      (s) =>
        s.startedAt.getTime() >= sixtyDaysAgoMs &&
        s.startedAt.getTime() <= options.referenceDate.getTime()
    );
    const recentScore = computeScopeScore(recentSessions, 'sport', {
      ...options,
      sportKey: us.sportKey,
    });

    sportStats.push({
      sportKey: us.sportKey,
      sportName: us.displayName || SPORT_DISPLAY_NAMES[us.sportKey] || us.sportKey,
      domain: us.domain ?? resolveSportDomain(us.sportKey, undefined, us.displayName),
      isActive: true,
      xp: allTimeScore.points,
      recent60dXp: recentScore.points,
      sessionsCount: sportSessions.length,
    });
  }

  return computeConvergenceState({
    sportStats,
    manualFocusDomains: input.convergenceFocusDomains,
    equippedSynergyTitleId: input.equippedSynergyTitleId ?? null,
  });
}

export function computeRankingSummaryFromData(input: ComputeRankingInput): RankingSummary {
  const tz = resolveValidTimeZone(input.timezone);
  const weekStart: WeekStart = input.weekStart === 'sunday' ? 'sunday' : 'monday';
  const streakGraceDays = Math.max(0, Math.min(3, Number(input.streakGraceDays ?? 1)));
  const referenceDate = input.referenceDate ?? new Date();

  const normalizedSessions = normalizeSessions(input.sessions, tz);

  const overallScore = computeScopeScore(normalizedSessions, 'overall', {
    tz,
    weekStart,
    streakGraceDays,
    referenceDate,
  });

  const breakthroughsBySport: Record<string, number> = {};
  for (const cyc of overallScore.progressionCycles) {
    breakthroughsBySport[cyc.sportKey] = (breakthroughsBySport[cyc.sportKey] ?? 0) + 1;
  }
  const talentEval = computeTalentTreeWithAudit({
    sessions: input.sessions,
    userSports: input.userSports,
    timezone: tz,
    weekStart,
    readinessCount: input.readinessCount,
    physiqueAssessmentsCount: input.physiqueAssessmentsCount,
    progressionBreakthroughsBySport: breakthroughsBySport,
  });
  const scaledTalentPoints = Math.round(
    talentEval.allTimeRawTalentXp * overallScore.decayMultiplier
  );
  const strengthBossBonusXp = (input.strengthBossBonusEvents ?? []).reduce(
    (sum, ev) => sum + Math.max(0, Math.min(40, Math.round(ev.bonusXp || 0))),
    0
  );
  const totalOverallPoints = overallScore.points + scaledTalentPoints + strengthBossBonusXp;

  const overallTierInfo = resolveTierByPoints(totalOverallPoints);

  const convergence = buildConvergenceFromNormalized(normalizedSessions, input, {
    tz,
    weekStart,
    streakGraceDays,
    referenceDate,
  });

  // Filtro estrito: exibe em `bySport` EXCLUSIVAMENTE os esportes ativos configurados pelo usuário
  const activeSportsMap = new Map<string, { name: string; domain: AthleticDomainId }>();
  for (const us of input.userSports ?? []) {
    if (us.isActive === true) {
      const sportName = us.displayName || SPORT_DISPLAY_NAMES[us.sportKey] || us.sportKey;
      activeSportsMap.set(us.sportKey, {
        name: sportName,
        domain: resolveSportDomain(us.sportKey, us.domain, sportName),
      });
    }
  }

  const bySport: SportRankingItemDTO[] = [];
  for (const [sportSlug, meta] of activeSportsMap.entries()) {
    const sportSessions = normalizedSessions.filter((s) => s.sportKey === sportSlug);
    const sportScore = computeScopeScore(sportSessions, 'sport', {
      tz,
      weekStart,
      streakGraceDays,
      referenceDate,
      sportKey: sportSlug,
    });
    const sportTierInfo = resolveSportTierByPoints(sportScore.points);

    bySport.push({
      sportSlug,
      sportName: meta.name,
      domain: meta.domain,
      points: sportScore.points,
      tier: sportTierInfo.tier,
      progressPercent: sportTierInfo.progressPercent,
      sessionsCount: sportSessions.length,
      trend: sportScore.trend,
    });
  }

  bySport.sort(
    (a, b) =>
      b.points - a.points ||
      b.sessionsCount - a.sessionsCount ||
      a.sportName.localeCompare(b.sportName)
  );

  const activeSportKeys = Array.from(activeSportsMap.keys()).filter((k): k is SportKey =>
    (SPORT_KEYS as readonly string[]).includes(k)
  );
  const unifiedClass = resolveUnifiedAthleteClass({
    convergence,
    activeSports: activeSportKeys,
  });

  const summary: RankingSummary = {
    overall: {
      points: totalOverallPoints,
      maxLevel: BASE_RANKING_MAX_LEVEL,
      routeName: unifiedClass.name,
      equippedSynergyTitle: convergence.equippedSynergyTitle,
      tier: overallTierInfo.tier,
      nextTier: overallTierInfo.nextTier,
      pointsToNextTier: overallTierInfo.pointsToNextTier,
      progressPercent: overallTierInfo.progressPercent,
      breakdown: {
        consistencyPoints: overallScore.consistencyPoints,
        volumePoints: overallScore.volumePoints,
        progressionPoints: overallScore.progressionPoints,
        talentPoints: scaledTalentPoints,
      },
      inactivityShieldDaysLeft: overallScore.inactivityShieldDaysLeft,
    },
    bySport,
    convergence,
  };

  return RankingSummarySchema.parse(summary);
}

export function computeRankingDetailsFromData(input: ComputeRankingInput): RankingDetails {
  const tz = resolveValidTimeZone(input.timezone);
  const weekStart: WeekStart = input.weekStart === 'sunday' ? 'sunday' : 'monday';
  const streakGraceDays = Math.max(0, Math.min(3, Number(input.streakGraceDays ?? 1)));
  const referenceDate = input.referenceDate ?? new Date();

  const normalizedSessions = normalizeSessions(input.sessions, tz);

  const overallScore = computeScopeScore(normalizedSessions, 'overall', {
    tz,
    weekStart,
    streakGraceDays,
    referenceDate,
  });

  const breakthroughsBySport: Record<string, number> = {};
  for (const cyc of overallScore.progressionCycles) {
    breakthroughsBySport[cyc.sportKey] = (breakthroughsBySport[cyc.sportKey] ?? 0) + 1;
  }
  const talentEval = computeTalentTreeWithAudit({
    sessions: input.sessions,
    userSports: input.userSports,
    timezone: tz,
    weekStart,
    readinessCount: input.readinessCount,
    physiqueAssessmentsCount: input.physiqueAssessmentsCount,
    progressionBreakthroughsBySport: breakthroughsBySport,
  });
  const scaledTalentPoints = Math.round(
    talentEval.allTimeRawTalentXp * overallScore.decayMultiplier
  );
  const strengthBossBonusXp = (input.strengthBossBonusEvents ?? []).reduce(
    (sum, ev) => sum + Math.max(0, Math.min(40, Math.round(ev.bonusXp || 0))),
    0
  );
  const totalPoints = overallScore.points + scaledTalentPoints + strengthBossBonusXp;
  const overallTierInfo = resolveTierByPoints(totalPoints);

  const convergence = buildConvergenceFromNormalized(normalizedSessions, input, {
    tz,
    weekStart,
    streakGraceDays,
    referenceDate,
  });

  const pct = (part: number): number =>
    totalPoints > 0 ? Math.min(100, Math.max(0, Math.round((part / totalPoints) * 100))) : 0;

  const baselineBreakthroughsCount = overallScore.progressionCycles.length;
  const effectiveProgressionPoints = overallScore.progressionPoints + strengthBossBonusXp;

  const pillarsBreakdown: RankingPillarBreakdownItem[] = [
    {
      key: 'sessions',
      label: 'Sessões Concluídas',
      points: overallScore.sessionsPoints,
      sharePercent: pct(overallScore.sessionsPoints),
      metricSummary: `${overallScore.totalValidSessions} ${
        overallScore.totalValidSessions === 1 ? 'sessão válida concluída' : 'sessões válidas concluídas'
      }`,
      explanation:
        'Cada sessão válida (≥ 15 min) rende de 18 a 25 pts conforme duração e RPE, com teto diário e semanal anti-inflação.',
    },
    {
      key: 'consistency',
      label: 'Consistência Semanal',
      points: overallScore.consistencyPoints,
      sharePercent: pct(overallScore.consistencyPoints),
      metricSummary: `${overallScore.activeWeeksCount} ${
        overallScore.activeWeeksCount === 1 ? 'semana ativa' : 'semanas ativas'
      } (maior sequência: ${overallScore.longestStreakWeeks} sem.)`,
      explanation:
        'Premia semanas consecutivas com pelo menos 2 dias ativos (+15 até +50 pts/sem.) somado ao embalo da sequência atual.',
    },
    {
      key: 'load',
      label: 'Carga Sustentada',
      points: overallScore.loadPoints,
      sharePercent: pct(overallScore.loadPoints),
      metricSummary: `${overallScore.totalLoadAu.toLocaleString('pt-BR')} AU de carga sustentada`,
      explanation:
        'Converte o sRPE-TL semanal em curva logarítmica controlada (até +60 pts/sem.), valorizando volume sustentável.',
    },
    {
      key: 'progression',
      label: 'Evolução vs. Base',
      points: effectiveProgressionPoints,
      sharePercent: pct(effectiveProgressionPoints),
      metricSummary:
        strengthBossBonusXp > 0
          ? `${baselineBreakthroughsCount} superações + ${strengthBossBonusXp} XP em Desafios da Sombra`
          : `${baselineBreakthroughsCount} ${
              baselineBreakthroughsCount === 1
                ? 'superação de linha de base'
                : 'superações de linha de base'
            }`,
      explanation:
        'Atribui +35 a +70 pts por ciclo de 4 semanas quando pace, carga ou volume superam sua linha de base anterior, além de bônus de desafios táticos na musculação.',
    },
    {
      key: 'talents',
      label: 'Domínios & Sinergias',
      points: scaledTalentPoints,
      sharePercent: pct(scaledTalentPoints),
      metricSummary: `${convergence.routeName} • Nv. ${convergence.level}/${convergence.maxLevel} (${convergence.classTitle})`,
      explanation:
        'Marcos de maestria nos 4 Domínios Atléticos, Títulos de Sinergia e Bônus de Versatilidade entre modalidades.',
    },
  ];

  // Contribuição por esporte (estritamente esportes ativos em userSports)
  const activeSportsMap = new Map<string, { name: string; domain: AthleticDomainId }>();
  for (const us of input.userSports ?? []) {
    if (us.isActive === true) {
      const sportName = us.displayName || SPORT_DISPLAY_NAMES[us.sportKey] || us.sportKey;
      activeSportsMap.set(us.sportKey, {
        name: sportName,
        domain: resolveSportDomain(us.sportKey, us.domain, sportName),
      });
    }
  }

  const allSportSlugs = new Set<string>([
    ...activeSportsMap.keys(),
    ...normalizedSessions.map((s) => s.sportKey),
  ]);

  const computedBySlug = new Map<
    string,
    {
      sportName: string;
      domain: AthleticDomainId;
      score: ScopeScoreResult;
      sessionsCount: number;
      lastSessionDate: string | null;
    }
  >();

  let sumAllSportScores = 0;
  for (const slug of allSportSlugs) {
    const sportSessions = normalizedSessions.filter((s) => s.sportKey === slug);
    const sportScore = computeScopeScore(sportSessions, 'sport', {
      tz,
      weekStart,
      streakGraceDays,
      referenceDate,
      sportKey: slug,
    });
    sumAllSportScores += sportScore.points;
    const activeMeta = activeSportsMap.get(slug);
    const sportName = activeMeta?.name || SPORT_DISPLAY_NAMES[slug] || slug;
    computedBySlug.set(slug, {
      sportName,
      domain: activeMeta?.domain ?? resolveSportDomain(slug, undefined, sportName),
      score: sportScore,
      sessionsCount: sportSessions.length,
      lastSessionDate:
        sportSessions.length > 0
          ? sportSessions[sportSessions.length - 1].startedAt.toISOString()
          : null,
    });
  }

  const sportContributions: RankingSportContribution[] = [];
  for (const [sportSlug, meta] of activeSportsMap.entries()) {
    const entry = computedBySlug.get(sportSlug)!;
    const tierInfo = resolveSportTierByPoints(entry.score.points);
    const shareOfOverallPercent =
      sumAllSportScores > 0 && entry.score.points > 0
        ? Math.min(100, Math.max(1, Math.round((entry.score.points / sumAllSportScores) * 100)))
        : 0;

    sportContributions.push({
      sportSlug,
      sportName: meta.name,
      domain: meta.domain,
      domainName: ATHLETIC_DOMAIN_META[meta.domain].name,
      level: tierInfo.tier.level,
      title: tierInfo.tier.title,
      accentColor: tierInfo.tier.accentColor,
      universe: tierInfo.tier.universe,
      points: entry.score.points,
      shareOfOverallPercent,
      sessionsCount: entry.sessionsCount,
      baselineImprovementsCount: entry.score.progressionCycles.length,
      lastSessionDate: entry.lastSessionDate,
    });
  }

  sportContributions.sort(
    (a, b) =>
      b.points - a.points ||
      b.sessionsCount - a.sessionsCount ||
      a.sportName.localeCompare(b.sportName)
  );

  let topContributingSport: RankingDetails['highlights']['topContributingSport'] = null;
  const activeWithPoints = sportContributions.find((s) => s.points > 0);
  if (activeWithPoints) {
    topContributingSport = {
      sportSlug: activeWithPoints.sportSlug,
      sportName: activeWithPoints.sportName,
      points: activeWithPoints.points,
    };
  } else {
    let bestOverall: { sportSlug: string; sportName: string; points: number } | null = null;
    for (const [slug, data] of computedBySlug.entries()) {
      if (data.score.points > 0 && (!bestOverall || data.score.points > bestOverall.points)) {
        bestOverall = {
          sportSlug: slug,
          sportName: data.sportName,
          points: data.score.points,
        };
      }
    }
    topContributingSport = bestOverall;
  }

  interface RawAuditEvent {
    id: string;
    timestampMs: number;
    orderPriority: number;
    date: string;
    type: 'session' | 'consistency_bonus' | 'progression_bonus' | 'talent_unlocked';
    title: string;
    subtitle: string;
    sportSlug?: string;
    rawPoints: number;
    displayPoints: number;
    emitInTimeline: boolean;
  }

  const rawEvents: RawAuditEvent[] = [];

  for (const item of overallScore.countedSessionsAudit) {
    if (item.awardedPoints <= 0) continue;
    const sportName =
      activeSportsMap.get(item.session.sportKey)?.name ||
      SPORT_DISPLAY_NAMES[item.session.sportKey] ||
      item.session.sportKey;
    rawEvents.push({
      id: `sess-${item.session.id}`,
      timestampMs: item.session.startedAt.getTime(),
      orderPriority: 1,
      date: item.session.startedAt.toISOString(),
      type: 'session',
      title: formatSessionTimelineTitle(item.session),
      subtitle: `${sportName} • ${Math.round(item.session.srpe)} AU de carga`,
      sportSlug: item.session.sportKey,
      rawPoints: item.awardedPoints,
      displayPoints: Math.max(1, Math.round(item.awardedPoints * overallScore.decayMultiplier)),
      emitInTimeline: true,
    });
  }

  for (const wk of overallScore.weekAudits) {
    const combinedWeekBonus = wk.weekConsistencyPts + wk.weekLoadPts;
    if (combinedWeekBonus <= 0) continue;
    rawEvents.push({
      id: `wk-${wk.weekIdx}`,
      timestampMs: wk.endedAt.getTime(),
      orderPriority: 2,
      date: wk.endedAt.toISOString(),
      type: 'consistency_bonus',
      title:
        wk.activeDays >= 2
          ? `Semana consistente fechada (${wk.activeDays} dias ativos)`
          : 'Bônus semanal de carga e presença',
      subtitle:
        wk.consecutiveWeeks >= 2
          ? `${wk.consecutiveWeeks} semanas seguidas (+${wk.weekConsistencyPts} consistência • +${wk.weekLoadPts} carga)`
          : `+${wk.weekConsistencyPts} consistência • +${wk.weekLoadPts} carga sustentada`,
      rawPoints: combinedWeekBonus,
      displayPoints: Math.max(1, Math.round(combinedWeekBonus * overallScore.decayMultiplier)),
      emitInTimeline: wk.activeDays >= 2 || wk.weekLoadPts >= 15,
    });
  }

  overallScore.progressionCycles.forEach((cyc, idx) => {
    if (cyc.weightedBonus <= 0) return;
    const sportName =
      activeSportsMap.get(cyc.sportKey)?.name ||
      SPORT_DISPLAY_NAMES[cyc.sportKey] ||
      cyc.sportKey;
    const metricDesc =
      cyc.bestImprovementPct >= 1.5
        ? `+${Math.round(cyc.bestImprovementPct * 10) / 10}% vs. linha de base`
        : `+${Math.round(cyc.loadDeltaPct)}% de carga sustentada`;

    rawEvents.push({
      id: `prog-${cyc.sportKey}-${idx}`,
      timestampMs: cyc.endedAt.getTime(),
      orderPriority: 3,
      date: cyc.endedAt.toISOString(),
      type: 'progression_bonus',
      title: `Superação de linha de base em ${sportName}`,
      subtitle: `Evolução confirmada no ciclo de 4 semanas (${metricDesc})`,
      sportSlug: cyc.sportKey,
      rawPoints: cyc.weightedBonus,
      displayPoints: Math.max(1, Math.round(cyc.weightedBonus * overallScore.decayMultiplier)),
      emitInTimeline: true,
    });
  });

  if (overallScore.activeStreakBonus > 0 && normalizedSessions.length > 0) {
    const latestSession = normalizedSessions[normalizedSessions.length - 1];
    rawEvents.push({
      id: `streak-active-${latestSession.id}`,
      timestampMs: latestSession.startedAt.getTime(),
      orderPriority: 4,
      date: latestSession.startedAt.toISOString(),
      type: 'consistency_bonus',
      title: 'Bônus de ofensiva diária ativa',
      subtitle: 'Sequência contínua de dias ativos sem quebrar a carência',
      rawPoints: overallScore.activeStreakBonus,
      displayPoints: Math.max(
        1,
        Math.round(overallScore.activeStreakBonus * overallScore.decayMultiplier)
      ),
      emitInTimeline: true,
    });
  }

  for (const milestone of talentEval.milestones) {
    if (milestone.xpReward <= 0) continue;
    const ms = new Date(milestone.reachedAtIso).getTime();
    rawEvents.push({
      id: milestone.id,
      timestampMs: Number.isFinite(ms) ? ms : referenceDate.getTime(),
      orderPriority: 5,
      date: milestone.reachedAtIso,
      type: 'talent_unlocked',
      title: milestone.title,
      subtitle: milestone.subtitle,
      ...(milestone.sportSlug ? { sportSlug: milestone.sportSlug } : {}),
      rawPoints: milestone.xpReward,
      displayPoints: Math.max(
        1,
        Math.round(milestone.xpReward * overallScore.decayMultiplier)
      ),
      emitInTimeline: true,
    });
  }

  for (const ev of input.strengthBossBonusEvents ?? []) {
    const xp = Math.max(0, Math.min(40, Math.round(ev.bonusXp || 0)));
    if (xp <= 0) continue;
    const ms = new Date(ev.date).getTime();
    rawEvents.push({
      id: `shadow-strike-${ev.sessionId}`,
      timestampMs: Number.isFinite(ms) ? ms : referenceDate.getTime(),
      orderPriority: 5,
      date: ev.date,
      type: 'progression_bonus',
      title: 'Acerto na Sombra (Desafios IA)',
      subtitle: ev.bossName
        ? `Bônus tático na musculação (${ev.bossName})`
        : 'Bônus tático em desafios de série na musculação',
      sportSlug: 'strength',
      rawPoints: xp,
      displayPoints: xp,
      emitInTimeline: true,
    });
  }

  rawEvents.sort(
    (a, b) => a.timestampMs - b.timestampMs || a.orderPriority - b.orderPriority
  );

  const firstReachedIso =
    normalizedSessions.length > 0
      ? normalizedSessions[0].startedAt.toISOString()
      : referenceDate.toISOString();

  const currentLevel = overallTierInfo.tier.level;
  const milestoneMap = new Map<number, string>();
  milestoneMap.set(1, firstReachedIso);

  const chronologicalTimeline: RankingTimelineEvent[] = [];
  let cumulativeScaledPts = 0;

  for (const ev of rawEvents) {
    cumulativeScaledPts += ev.rawPoints * overallScore.decayMultiplier;
    const roundedCum = Math.round(cumulativeScaledPts);

    if (ev.emitInTimeline) {
      chronologicalTimeline.push({
        id: ev.id,
        date: ev.date,
        type: ev.type,
        title: ev.title,
        subtitle: ev.subtitle,
        ...(ev.sportSlug ? { sportSlug: ev.sportSlug } : {}),
        pointsAwarded: ev.displayPoints,
      });
    }

    for (let lvl = 2; lvl <= currentLevel; lvl++) {
      if (!milestoneMap.has(lvl)) {
        const tierObj = getRankingTierByLevel(lvl);
        if (roundedCum >= tierObj.minPoints) {
          milestoneMap.set(lvl, ev.date);
          chronologicalTimeline.push({
            id: `tier-unlock-${lvl}`,
            date: ev.date,
            type: 'tier_unlocked',
            title: `Alcançou Nv. ${tierObj.level} • ${tierObj.title}`,
            subtitle: `Patamar desbloqueado ao cruzar ${tierObj.minPoints.toLocaleString('pt-BR')} pts`,
            pointsAwarded: 0,
          });
        }
      }
    }
  }

  const fallbackLatestIso =
    normalizedSessions.length > 0
      ? normalizedSessions[normalizedSessions.length - 1].startedAt.toISOString()
      : firstReachedIso;

  const unlockedMilestones: RankingUnlockedMilestone[] = [];
  for (let lvl = 1; lvl <= currentLevel; lvl++) {
    const tierObj = getRankingTierByLevel(lvl);
    unlockedMilestones.push({
      level: tierObj.level,
      title: tierObj.title,
      universe: tierObj.universe,
      minPoints: tierObj.minPoints,
      accentColor: tierObj.accentColor,
      reachedAt: milestoneMap.get(lvl) ?? fallbackLatestIso,
    });
  }

  const recentPointsTimeline = chronologicalTimeline.slice(-20).reverse();

  let nextTierPlan: RankingDetails['nextTierPlan'];
  if (!overallTierInfo.nextTier) {
    nextTierPlan = {
      nextLevel: null,
      nextTitle: null,
      pointsRemaining: 0,
      estimatedWeeksAtCurrentPace: null,
      actionableSteps: [
        'Registrar ao menos 1 sessão válida a cada 14 dias para manter a Proteção de Patamar intacta',
        'Sustentar 3+ sessões semanais para preservar o topo absoluto (Instinto Superior)',
      ],
    };
  } else {
    const twentyEightDaysAgoMs = referenceDate.getTime() - 28 * MS_PER_DAY;
    const recentPoints28d = rawEvents
      .filter(
        (ev) =>
          ev.timestampMs >= twentyEightDaysAgoMs &&
          ev.timestampMs <= referenceDate.getTime() &&
          ev.id.indexOf('streak-active-') !== 0
      )
      .reduce((acc, ev) => acc + ev.rawPoints, 0);

    const avgWeeklyPts = recentPoints28d / 4;
    const pointsRemaining = overallTierInfo.pointsToNextTier;
    const estimatedWeeksAtCurrentPace =
      avgWeeklyPts >= 10 ? Math.max(1, Math.ceil(pointsRemaining / avgWeeklyPts)) : null;

    const activeNames = Array.from(activeSportsMap.values()).map((m) => m.name);
    const sportsPhrase =
      activeNames.length >= 2
        ? `${activeNames[0]} ou ${activeNames[1]}`
        : activeNames.length === 1
          ? activeNames[0]
          : 'suas modalidades principais';

    const steps: string[] = [];
    if (convergence.balanceNotice) {
      steps.push(convergence.balanceNotice);
    } else if (convergence.fastestNextStepHint) {
      steps.push(convergence.fastestNextStepHint.summary);
    }

    if (estimatedWeeksAtCurrentPace !== null) {
      steps.push(
        `Manter o ritmo atual (~${Math.round(avgWeeklyPts)} pts/sem.) por cerca de ~${estimatedWeeksAtCurrentPace} ${
          estimatedWeeksAtCurrentPace === 1 ? 'semana' : 'semanas'
        }`
      );
    } else {
      const approxSessionsNeeded = Math.max(1, Math.ceil(pointsRemaining / 22));
      steps.push(
        `Retomar constância de 3 a 4 sessões válidas/semana (~${approxSessionsNeeded} sessões completas se pontuar apenas volume base)`
      );
    }

    steps.push(
      `Superar sua linha de base de 4 semanas em ${sportsPhrase} (+35 a +70 pts extras por ciclo)`
    );

    if (overallScore.inactivityShieldDaysLeft <= 5) {
      steps.push(
        `Concluir 1 sessão nos próximos ${overallScore.inactivityShieldDaysLeft} dias para renovar os 14 dias de Proteção de Patamar`
      );
    }

    nextTierPlan = {
      nextLevel: overallTierInfo.nextTier.level,
      nextTitle: overallTierInfo.nextTier.title,
      pointsRemaining,
      estimatedWeeksAtCurrentPace,
      actionableSteps: steps,
    };
  }

  const detailsActiveSports = (input.userSports ?? [])
    .filter((us) => us.isActive)
    .map((us) => us.sportKey)
    .filter((k): k is SportKey => (SPORT_KEYS as readonly string[]).includes(k));
  const unifiedDetailsClass = resolveUnifiedAthleteClass({
    convergence,
    activeSports: detailsActiveSports,
  });

  const details: RankingDetails = {
    summary: {
      level: overallTierInfo.tier.level,
      maxLevel: BASE_RANKING_MAX_LEVEL,
      routeName: unifiedDetailsClass.name,
      equippedSynergyTitle: convergence.equippedSynergyTitle,
      title: overallTierInfo.tier.title,
      universe: overallTierInfo.tier.universe,
      tagline: overallTierInfo.tier.tagline,
      accentColor: overallTierInfo.tier.accentColor,
      tier: overallTierInfo.tier,
      points: totalPoints,
      nextTier: overallTierInfo.nextTier,
      pointsToNextTier: overallTierInfo.pointsToNextTier,
      progressPercent: overallTierInfo.progressPercent,
      inactivityShieldDaysLeft: overallScore.inactivityShieldDaysLeft,
    },
    pillarsBreakdown,
    highlights: {
      totalValidSessions: overallScore.totalValidSessions,
      activeWeeksCount: overallScore.activeWeeksCount,
      longestStreakWeeks: overallScore.longestStreakWeeks,
      totalLoadAu: overallScore.totalLoadAu,
      baselineBreakthroughsCount,
      topContributingSport,
    },
    sportContributions,
    recentPointsTimeline,
    unlockedMilestones,
    nextTierPlan,
    convergence,
  };

  return RankingDetailsSchema.parse(details);
}

export { buildUserRankingCacheKey, buildUserRankingDetailsCacheKey };

export async function invalidateUserRankingCache(userId: string): Promise<void> {
  await invalidateUserRankingOnlyCache(userId);
}

export class RankingService {
  private async loadUserRankingInput(userId: string): Promise<ComputeRankingInput> {
    const [
      mainSessions,
      strengthSessions,
      allUserSports,
      userSettings,
      userProfile,
      readinessCount,
      physiqueAssessmentsCount,
    ] = await Promise.all([
      SessionModel.find(scopedFilter(userId, { status: 'completed' }))
        .select('sportKey startedAt durationSeconds rpe sessionalLoad load metrics notes')
        .sort({ startedAt: 1 })
        .lean(),
      ActiveStrengthSessionModel.find(scopedFilter(userId, { status: 'completed' }))
        .select(
          'routineName startedAt finishedAt durationSeconds rpe totalVolumeKg totalSets completedSets totalReps estimatedOneRepMax exercises battleSnapshot'
        )
        .sort({ startedAt: 1 })
        .lean(),
      UserSportModel.find(scopedFilter(userId))
        .select('sportKey domain displayName isActive')
        .sort({ isCustom: 1, createdAt: 1 })
        .lean(),
      UserSettingsModel.findOne(scopedFilter(userId))
        .select('timezone weekStart streakGraceDays')
        .lean(),
      ProfileModel.findOne(scopedFilter(userId))
        .select('convergenceFocusDomains equippedSynergyTitleId activeSports')
        .lean(),
      DailyReadinessModel.countDocuments(scopedFilter(userId)),
      PhysiqueAssessmentModel.countDocuments(scopedFilter(userId)),
    ]);

    const seenIds = new Set<string>();
    const unifiedSessions: RankingSessionRecord[] = [];
    const strengthBossBonusEvents: Array<{
      sessionId: string;
      date: string;
      bonusXp: number;
      bossName?: string;
    }> = [];

    for (const st of strengthSessions) {
      const bonusXp = Number((st as any).battleSnapshot?.appliedBonusXp ?? 0);
      if (bonusXp > 0 && (st as any).battleSnapshot?.appliedAt) {
        const dt = st.finishedAt ?? st.startedAt ?? new Date();
        strengthBossBonusEvents.push({
          sessionId: String(st._id),
          date: dt instanceof Date ? dt.toISOString() : new Date(dt).toISOString(),
          bonusXp: Math.min(40, Math.round(bonusXp)),
          bossName: (st as any).battleSnapshot?.bossName,
        });
      }
    }

    for (const s of mainSessions) {
      const id = String(s._id);
      seenIds.add(id);
      const metricsObj = (s.metrics as Record<string, any>) ?? {};
      const customTitle =
        typeof metricsObj.title === 'string' && metricsObj.title.trim()
          ? metricsObj.title.trim()
          : undefined;

      unifiedSessions.push({
        id,
        sportKey: s.sportKey as SportKey,
        title: customTitle,
        startedAt: s.startedAt,
        durationSeconds: s.durationSeconds,
        rpe: s.rpe,
        sessionalLoad: s.sessionalLoad,
        load: s.load as any,
        metrics: metricsObj,
      });
    }

    for (const st of strengthSessions) {
      const id = String(st._id);
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const durationSeconds = st.durationSeconds || 1800;
      const rpe = st.rpe ?? 6;
      const loadPayload = buildSessionLoad(rpe, durationSeconds, 'completed');
      const routineTitle =
        typeof (st as any).routineName === 'string' && (st as any).routineName.trim()
          ? `Musculação — ${(st as any).routineName.trim()}`
          : 'Musculação';

      unifiedSessions.push({
        id,
        sportKey: SPORT_KEYS[4], // 'strength'
        title: routineTitle,
        startedAt: st.startedAt,
        durationSeconds,
        rpe,
        sessionalLoad: loadPayload.sessionalLoad,
        load: loadPayload.load,
        metrics: {
          totalVolumeKg: st.totalVolumeKg ?? 0,
          totalSets: st.totalSets ?? 0,
          completedSets: st.completedSets ?? 0,
          totalReps: st.totalReps ?? 0,
          estimatedOneRepMax: st.estimatedOneRepMax,
        },
      });
    }

    // Se o usuário ainda não inicializou UserSportModel no banco, usa activeSports do perfil como fallback
    const mappedSports: RankingUserSportInput[] =
      allUserSports.length > 0
        ? allUserSports.map((us) => ({
            sportKey: us.sportKey,
            displayName: us.displayName,
            domain: us.domain ?? null,
            isActive: Boolean(us.isActive),
          }))
        : (userProfile?.activeSports ?? ['running']).map((sk) => ({
            sportKey: sk,
            displayName: SPORT_DISPLAY_NAMES[sk] || sk,
            domain: resolveSportDomain(sk),
            isActive: true,
          }));

    return {
      sessions: unifiedSessions,
      userSports: mappedSports,
      timezone: userSettings?.timezone,
      weekStart: userSettings?.weekStart === 'sunday' ? 'sunday' : 'monday',
      streakGraceDays: userSettings?.streakGraceDays ?? 1,
      readinessCount,
      physiqueAssessmentsCount,
      convergenceFocusDomains: (userProfile?.convergenceFocusDomains as AthleticDomainId[]) ?? [],
      equippedSynergyTitleId: userProfile?.equippedSynergyTitleId ?? null,
      strengthBossBonusEvents,
    };
  }

  async getTotalOverallPointsForUser(userId: string): Promise<number> {
    const input = await this.loadUserRankingInput(userId);
    const baseSummary = computeRankingSummaryFromData(input);
    return baseSummary.overall.points;
  }

  async getUserRanking(
    userId: string,
    options?: { bypassCache?: boolean }
  ): Promise<RankingSummary> {
    const cacheKey = buildUserRankingCacheKey(userId);

    if (!options?.bypassCache) {
      const cached = await cache.get(cacheKey);
      if (cached) {
        try {
          const parsed = RankingSummarySchema.safeParse(JSON.parse(cached));
          if (parsed.success && parsed.data.convergence) {
            return parsed.data;
          }
        } catch {
          // Cache inválido/expirado: recalcula abaixo
        }
      }
    }

    const input = await this.loadUserRankingInput(userId);
    const baseSummary = computeRankingSummaryFromData(input);
    const bossView = await bossGateService.reconcileForUser({
      userId,
      totalOverallPoints: baseSummary.overall.points,
      earnedTier: baseSummary.overall.tier,
      earnedNextTier: baseSummary.overall.nextTier,
      earnedPointsToNextTier: baseSummary.overall.pointsToNextTier,
      earnedProgressPercent: baseSummary.overall.progressPercent,
      userSports: this.mapUserSportsForBoss(input.userSports),
      sessions: this.mapSessionsForBoss(input.sessions),
      rankingContext: this.buildBossRankingContextFromSummary(baseSummary),
    });

    const summary: RankingSummary = RankingSummarySchema.parse({
      ...baseSummary,
      overall: {
        ...baseSummary.overall,
        tier: bossView.effectiveTier,
        nextTier: bossView.effectiveNextTier,
        pointsToNextTier: bossView.effectivePointsToNextTier,
        progressPercent: bossView.effectiveProgressPercent,
        isPromotionLocked: bossView.isPromotionLocked,
        bossStatus: bossView.bossStatus,
        gateStatus: bossView.gateStatus,
        bankedXp: bossView.bankedXp,
        activeBoss: bossView.activeBoss,
      },
      bossStatus: bossView.bossStatus,
      gateStatus: bossView.gateStatus,
      activeBoss: bossView.activeBoss,
      currentLevelDefeatedBoss: bossView.currentLevelDefeatedBoss,
      pendingSpawnReason: bossView.pendingSpawnReason,
      bankedXp: bossView.bankedXp,
      recentDefeatedBoss: bossView.recentDefeatedBoss,
      defeatedBosses: bossView.defeatedBosses,
    });

    await cache.set(cacheKey, JSON.stringify(summary), { ex: RANKING_CACHE_TTL_SECONDS });

    return summary;
  }

  async getRankingDetails(
    userId: string,
    options?: { bypassCache?: boolean }
  ): Promise<RankingDetails> {
    const cacheKey = buildUserRankingDetailsCacheKey(userId);

    if (!options?.bypassCache) {
      const cached = await cache.get(cacheKey);
      if (cached) {
        try {
          const parsed = RankingDetailsSchema.safeParse(JSON.parse(cached));
          if (parsed.success && parsed.data.convergence) {
            return parsed.data;
          }
        } catch {
          // Cache inválido/expirado: recalcula abaixo
        }
      }
    }

    const input = await this.loadUserRankingInput(userId);
    const baseDetails = computeRankingDetailsFromData(input);
    const baseSummaryForContext = computeRankingSummaryFromData(input);
    const bossView = await bossGateService.reconcileForUser({
      userId,
      totalOverallPoints: baseDetails.summary.points,
      earnedTier: baseDetails.summary.tier,
      earnedNextTier: baseDetails.summary.nextTier,
      earnedPointsToNextTier: baseDetails.summary.pointsToNextTier,
      earnedProgressPercent: baseDetails.summary.progressPercent,
      userSports: this.mapUserSportsForBoss(input.userSports),
      sessions: this.mapSessionsForBoss(input.sessions),
      rankingContext: this.buildBossRankingContextFromSummary(baseSummaryForContext),
    });

    const unlockedMilestones = baseDetails.unlockedMilestones.filter(
      (m) => m.level <= bossView.effectiveTier.level
    );
    const safeMilestones =
      unlockedMilestones.length > 0 ? unlockedMilestones : [baseDetails.unlockedMilestones[0]];

    const nextTierPlan = bossView.activeBoss
      ? {
          nextLevel: bossView.activeBoss.targetLevel,
          nextTitle: bossView.activeBoss.targetTierTitle,
          pointsRemaining: bossView.effectivePointsToNextTier,
          estimatedWeeksAtCurrentPace:
            bossView.effectivePointsToNextTier > 0
              ? baseDetails.nextTierPlan.estimatedWeeksAtCurrentPace
              : null,
          actionableSteps: [
            ...(bossView.effectivePointsToNextTier > 0
              ? [
                  `Chave 1 (XP): somar mais ${bossView.effectivePointsToNextTier.toLocaleString('pt-BR')} pts para completar 100% da barra`,
                ]
              : []),
            `Chave 2 — Guardião ativo (${bossView.activeBoss.bossName}): ${bossView.activeBoss.conditions
              .map((c) => c.label)
              .join(' • ')}`,
            bossView.activeBoss.tacticalTip,
          ],
        }
      : baseDetails.nextTierPlan;

    const details: RankingDetails = RankingDetailsSchema.parse({
      ...baseDetails,
      summary: {
        ...baseDetails.summary,
        level: bossView.effectiveTier.level,
        title: bossView.effectiveTier.title,
        universe: bossView.effectiveTier.universe,
        tagline: bossView.effectiveTier.tagline,
        accentColor: bossView.effectiveTier.accentColor,
        tier: bossView.effectiveTier,
        nextTier: bossView.effectiveNextTier,
        pointsToNextTier: bossView.effectivePointsToNextTier,
        progressPercent: bossView.effectiveProgressPercent,
        isPromotionLocked: bossView.isPromotionLocked,
        bossStatus: bossView.bossStatus,
        gateStatus: bossView.gateStatus,
        bankedXp: bossView.bankedXp,
      },
      unlockedMilestones: safeMilestones,
      nextTierPlan,
      bossStatus: bossView.bossStatus,
      gateStatus: bossView.gateStatus,
      activeBoss: bossView.activeBoss,
      currentLevelDefeatedBoss: bossView.currentLevelDefeatedBoss,
      pendingSpawnReason: bossView.pendingSpawnReason,
      bankedXp: bossView.bankedXp,
      defeatedBosses: bossView.defeatedBosses,
    });

    await cache.set(cacheKey, JSON.stringify(details), { ex: RANKING_CACHE_TTL_SECONDS });

    return details;
  }

  private mapUserSportsForBoss(userSports?: RankingUserSportInput[]) {
    return (userSports ?? []).map((us) => ({
      sportKey: us.sportKey,
      displayName: us.displayName || SPORT_DISPLAY_NAMES[us.sportKey] || us.sportKey,
      isActive: Boolean(us.isActive),
    }));
  }

  private mapSessionsForBoss(sessions: RankingSessionRecord[]) {
    return sessions.map((s, idx) => ({
      id: s.id ?? `${s.sportKey}_${idx}`,
      sportKey: s.sportKey,
      startedAt: s.startedAt instanceof Date ? s.startedAt : new Date(s.startedAt),
      durationSeconds: s.durationSeconds,
      rpe: s.rpe ?? 6,
      sessionalLoad: s.sessionalLoad ?? undefined,
      load: s.load ? { srpe: s.load.srpe ?? undefined } : undefined,
      metrics: s.metrics,
    }));
  }

  private buildBossRankingContextFromSummary(summary: RankingSummary) {
    return {
      athleteClassName: summary.overall.routeName ?? summary.convergence?.routeName ?? null,
      athleteClassTagline: summary.convergence?.routeTagline ?? null,
      pillarsSummary: {
        consistencyPoints: summary.overall.breakdown.consistencyPoints,
        volumePoints: summary.overall.breakdown.volumePoints,
        progressionPoints: summary.overall.breakdown.progressionPoints,
        talentPoints: summary.overall.breakdown.talentPoints,
      },
      sportSubRanks: summary.bySport.map((sp) => ({
        sportSlug: sp.sportSlug,
        sportName: sp.sportName,
        level: sp.tier.level,
        title: sp.tier.title,
        sessionsCount: sp.sessionsCount,
      })),
    };
  }

  /**
   * Avalia impacto pós-sessão no Boss Gate (dano de HP, derrota e liberação de bankedXp),
   * retornando `BossDefeatedEventDTO` caso o treino tenha zerado o HP do Guardião.
   */
  async evaluateBossAfterWorkout(userId: string): Promise<BossDefeatedEventDTO | null> {
    const input = await this.loadUserRankingInput(userId);
    const baseSummary = computeRankingSummaryFromData(input);
    const bossView = await bossGateService.reconcileForUser({
      userId,
      totalOverallPoints: baseSummary.overall.points,
      earnedTier: baseSummary.overall.tier,
      earnedNextTier: baseSummary.overall.nextTier,
      earnedPointsToNextTier: baseSummary.overall.pointsToNextTier,
      earnedProgressPercent: baseSummary.overall.progressPercent,
      userSports: this.mapUserSportsForBoss(input.userSports),
      sessions: this.mapSessionsForBoss(input.sessions),
      rankingContext: this.buildBossRankingContextFromSummary(baseSummary),
    });

    await invalidateUserRankingCache(userId);
    return bossView.bossDefeatedEvent;
  }

  /**
   * Invocação manual do Guardião pela IA (`POST /api/ranking/boss/spawn`) quando em `PENDING_SPAWN`.
   */
  async spawnBossGate(userId: string): Promise<RankingSummary> {
    const input = await this.loadUserRankingInput(userId);
    const baseSummary = computeRankingSummaryFromData(input);
    await bossGateService.spawnPendingBoss({
      userId,
      earnedTier: baseSummary.overall.tier,
      userSports: this.mapUserSportsForBoss(input.userSports),
      sessions: this.mapSessionsForBoss(input.sessions),
      rankingContext: this.buildBossRankingContextFromSummary(baseSummary),
    });
    await invalidateUserRankingCache(userId);
    return this.getUserRanking(userId, { bypassCache: true });
  }

  /**
   * Executa o Reroll Tático ("Adaptar Prova") do Guardião ativo e devolve o RankingSummary atualizado.
   */
  async rerollBossGate(userId: string): Promise<RankingSummary> {
    const input = await this.loadUserRankingInput(userId);
    const baseSummary = computeRankingSummaryFromData(input);
    await bossGateService.rerollActiveBoss({
      userId,
      userSports: this.mapUserSportsForBoss(input.userSports),
      sessions: this.mapSessionsForBoss(input.sessions),
      rankingContext: this.buildBossRankingContextFromSummary(baseSummary),
    });
    await invalidateUserRankingCache(userId);
    return this.getUserRanking(userId, { bypassCache: true });
  }

  async generateBossDefeatNarrative(
    userId: string,
    bossId: string
  ): Promise<DefeatedBossSummaryDTO> {
    const input = await this.loadUserRankingInput(userId);
    const updated = await bossGateService.generateDefeatNarrativeForBoss({
      userId,
      bossId,
      sessions: this.mapSessionsForBoss(input.sessions),
    });
    await invalidateUserRankingCache(userId);
    return updated;
  }

  async updatePreferences(
    userId: string,
    payload: UpdateConvergencePreferencesInput
  ): Promise<RankingSummary> {
    if (
      payload.equippedSynergyTitleId !== undefined &&
      payload.equippedSynergyTitleId !== null
    ) {
      const currentSummary = computeRankingSummaryFromData(await this.loadUserRankingInput(userId));
      const unlocked = currentSummary.convergence?.synergyTitles.some(
        (title) => title.id === payload.equippedSynergyTitleId && title.unlocked
      );
      if (!unlocked) {
        throw new HttpError(400, 'SYNERGY_TITLE_LOCKED', {
          titleId: payload.equippedSynergyTitleId,
        });
      }
    }

    const updateSet: Record<string, any> = {};
    if (payload.convergenceFocusDomains !== undefined) {
      updateSet.convergenceFocusDomains = payload.convergenceFocusDomains;
    }
    if (payload.equippedSynergyTitleId !== undefined) {
      updateSet.equippedSynergyTitleId = payload.equippedSynergyTitleId;
    }

    if (Object.keys(updateSet).length > 0) {
      await ProfileModel.findOneAndUpdate(
        scopedFilter(userId),
        { $set: updateSet, $setOnInsert: { userId, name: 'Atleta' } },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      await invalidateUserRankingCache(userId);
    }

    return this.getUserRanking(userId, { bypassCache: true });
  }

  async getTalentTree(
    userId: string,
    options?: { bypassCache?: boolean }
  ): Promise<TalentTreeDTO> {
    const cacheKey = buildUserTalentTreeCacheKey(userId);

    if (!options?.bypassCache) {
      const cached = await cache.get(cacheKey);
      if (cached) {
        try {
          const parsed = TalentTreeSchema.safeParse(JSON.parse(cached));
          if (parsed.success) {
            return parsed.data;
          }
        } catch {
          // Cache inválido: recalcula abaixo
        }
      }
    }

    const input = await this.loadUserRankingInput(userId);
    const tz = resolveValidTimeZone(input.timezone);
    const weekStart: WeekStart = input.weekStart === 'sunday' ? 'sunday' : 'monday';
    const streakGraceDays = Math.max(0, Math.min(3, Number(input.streakGraceDays ?? 1)));
    const normalizedSessions = normalizeSessions(input.sessions, tz);
    const overallScore = computeScopeScore(normalizedSessions, 'overall', {
      tz,
      weekStart,
      streakGraceDays,
      referenceDate: new Date(),
    });
    const breakthroughsBySport: Record<string, number> = {};
    for (const cyc of overallScore.progressionCycles) {
      breakthroughsBySport[cyc.sportKey] = (breakthroughsBySport[cyc.sportKey] ?? 0) + 1;
    }

    const convergence = buildConvergenceFromNormalized(normalizedSessions, input, {
      tz,
      weekStart,
      streakGraceDays,
      referenceDate: new Date(),
    });
    const activeSportKeys = (input.userSports ?? [])
      .filter((us) => us.isActive)
      .map((us) => us.sportKey)
      .filter((k): k is SportKey => (SPORT_KEYS as readonly string[]).includes(k));
    const unifiedClass = resolveUnifiedAthleteClass({
      convergence,
      activeSports: activeSportKeys,
    });

    const { tree } = computeTalentTreeWithAudit({
      sessions: input.sessions,
      userSports: input.userSports,
      timezone: tz,
      weekStart,
      readinessCount: input.readinessCount,
      physiqueAssessmentsCount: input.physiqueAssessmentsCount,
      progressionBreakthroughsBySport: breakthroughsBySport,
      unifiedClass,
    });

    await cache.set(cacheKey, JSON.stringify(tree), { ex: RANKING_CACHE_TTL_SECONDS });

    return tree;
  }
}

export const rankingService = new RankingService();
