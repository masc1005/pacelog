import {
  SPORT_KEYS,
  RankingSummarySchema,
  resolveSportTierByPoints,
  resolveTierByPoints,
  type RankingSummary,
  type SportKey,
  type SportRankingItemDTO,
  type SportRankTrend,
  type WeekStart,
} from '@pacelog/shared';
import { SessionModel } from '../sessions/session.model.js';
import { ActiveStrengthSessionModel } from '../strength/strength-session.model.js';
import { UserSportModel } from '../settings/userSport.model.js';
import { UserSettingsModel } from '../settings/settings.model.js';
import { scopedFilter } from '../../utils/scopedQuery.js';
import { cache } from '../../config/cache.js';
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
};

export interface RankingSessionRecord {
  id: string;
  sportKey: string;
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
  isActive?: boolean;
}

export interface ComputeRankingInput {
  sessions: RankingSessionRecord[];
  userSports?: RankingUserSportInput[];
  timezone?: string;
  weekStart?: WeekStart;
  streakGraceDays?: number;
  referenceDate?: Date;
}

interface NormalizedRankingSession {
  id: string;
  sportKey: string;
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

interface ScopeScoreResult {
  points: number;
  consistencyPoints: number;
  volumePoints: number;
  progressionPoints: number;
  inactivityShieldDaysLeft: number;
  trend: SportRankTrend;
}

interface SportProgressionEval {
  totalBonusPoints: number;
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

  if (lastMs - firstMs < blockMs) {
    // Entre 3 e 4 semanas de histórico consistente: compara metade final com linha de base inicial
    const mid = Math.floor(sportSessions.length / 2);
    const baseHalf = sportSessions.slice(0, mid);
    const currHalf = sportSessions.slice(mid);
    const res = scoreComparisonWindow(sportKey, currHalf, baseHalf, confidenceMult, weekStart);
    totalBonusPoints += res.bonus;

    return {
      totalBonusPoints,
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
      progressionPoints: 0,
      inactivityShieldDaysLeft: INACTIVITY_GRACE_DAYS,
      trend: 'stable',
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
  }

  const weekMap = new Map<number, WeekAggregate>();
  for (const [dayKey, daySessions] of sessionsByDay.entries()) {
    const sortedByPts = [...daySessions].sort((a, b) => b.sessionPoints - a.sessionPoints);
    const countedSessions = sortedByPts.slice(0, MAX_COUNTED_SESSIONS_PER_DAY);
    const daySessionPts = countedSessions.reduce((sum, s) => sum + s.sessionPoints, 0);
    const daySrpe = Math.min(
      DAILY_SRPE_CAP,
      daySessions.reduce((sum, s) => sum + s.srpe, 0)
    );

    const weekIdx = getCalendarWeekIndex(dayKey, weekStart);
    const existing = weekMap.get(weekIdx);
    if (existing) {
      existing.activeDays += 1;
      existing.sessionPointsSum += daySessionPts;
      existing.srpeSum += daySrpe;
    } else {
      weekMap.set(weekIdx, {
        activeDays: 1,
        sessionPointsSum: daySessionPts,
        srpeSum: daySrpe,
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
  let prevWeekIdx: number | null = null;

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

    const clampedWeekSrpe = Math.min(weeklySrpeCap, wk.srpeSum);
    if (clampedWeekSrpe > 0) {
      const weekLoadPts =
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

    if (wk.activeDays >= 2) {
      consecutiveActiveWeeks += 1;
      const weekConsistencyBonus = Math.min(
        WEEKLY_CONSISTENCY_PTS_CAP,
        WEEKLY_CONSISTENCY_BASE_PTS + (consecutiveActiveWeeks - 1) * WEEKLY_CONSISTENCY_STEP_PTS
      );
      totalWeeklyConsistencyPts += weekConsistencyBonus;
    } else if (wk.activeDays === 1) {
      if (mode === 'sport') {
        totalWeeklyConsistencyPts += 10;
      } else {
        consecutiveActiveWeeks = 0;
        totalWeeklyConsistencyPts += 5;
      }
    }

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

  if (mode === 'sport' && options.sportKey) {
    const evalRes = evaluateSportProgression(options.sportKey, sessions, anchorDate, weekStart);
    rawProgression = evalRes.totalBonusPoints;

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

    const sportBonuses: number[] = [];
    for (const [sportKey, sportList] of bySportMap.entries()) {
      const res = evaluateSportProgression(sportKey, sportList, anchorDate, weekStart);
      if (res.totalBonusPoints > 0) {
        sportBonuses.push(res.totalBonusPoints);
      }
    }
    sportBonuses.sort((a, b) => b - a);

    // Modalidade principal soma 100%, modalidades adicionais somam sinergia controlada (60% / 40%)
    rawProgression = sportBonuses.reduce((acc, bonus, idx) => {
      const weight = idx === 0 ? 1 : idx === 1 ? 0.6 : 0.4;
      return acc + Math.round(bonus * weight);
    }, 0);
  }

  const consistencyPoints = Math.round(rawConsistency * decayMultiplier);
  const volumePoints = Math.round(rawVolume * decayMultiplier);
  const progressionPoints = Math.round(rawProgression * decayMultiplier);
  const points = consistencyPoints + volumePoints + progressionPoints;

  return {
    points,
    consistencyPoints,
    volumePoints,
    progressionPoints,
    inactivityShieldDaysLeft,
    trend,
  };
}

/**
 * Motor determinístico puro de cálculo de Ranking Geral (25 níveis) e Sub-ranks por Esporte.
 * - `overall` contabiliza todo o histórico válido do atleta.
 * - `bySport` respeita ESTRITAMENTE as modalidades ativas em `userSports` (`isActive: true`).
 */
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

  const overallTierInfo = resolveTierByPoints(overallScore.points);

  // Filtro estrito: exibe em `bySport` EXCLUSIVAMENTE os esportes ativos configurados pelo usuário
  const activeSportsMap = new Map<string, string>();
  for (const us of input.userSports ?? []) {
    if (us.isActive === true) {
      activeSportsMap.set(
        us.sportKey,
        us.displayName || SPORT_DISPLAY_NAMES[us.sportKey] || us.sportKey
      );
    }
  }

  const bySport: SportRankingItemDTO[] = [];
  for (const [sportSlug, sportName] of activeSportsMap.entries()) {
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
      sportName,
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

  const summary: RankingSummary = {
    overall: {
      points: overallScore.points,
      tier: overallTierInfo.tier,
      nextTier: overallTierInfo.nextTier,
      pointsToNextTier: overallTierInfo.pointsToNextTier,
      progressPercent: overallTierInfo.progressPercent,
      breakdown: {
        consistencyPoints: overallScore.consistencyPoints,
        volumePoints: overallScore.volumePoints,
        progressionPoints: overallScore.progressionPoints,
      },
      inactivityShieldDaysLeft: overallScore.inactivityShieldDaysLeft,
    },
    bySport,
  };

  return RankingSummarySchema.parse(summary);
}

export function buildUserRankingCacheKey(userId: string): string {
  return `user:${userId}:ranking`;
}

export async function invalidateUserRankingCache(userId: string): Promise<void> {
  try {
    const exactKey = buildUserRankingCacheKey(userId);
    await cache.del(exactKey);
    const extraKeys = await cache.keys(`${exactKey}*`);
    if (extraKeys.length > 0) {
      await Promise.all(extraKeys.map((k) => cache.del(k)));
    }
  } catch {
    // Silencioso caso o cache esteja indisponível
  }
}

export class RankingService {
  async getUserRanking(userId: string, options?: { bypassCache?: boolean }): Promise<RankingSummary> {
    const cacheKey = buildUserRankingCacheKey(userId);

    if (!options?.bypassCache) {
      const cached = await cache.get(cacheKey);
      if (cached) {
        try {
          const parsed = RankingSummarySchema.safeParse(JSON.parse(cached));
          if (parsed.success) {
            return parsed.data;
          }
        } catch {
          // Cache inválido/expirado: recalcula abaixo
        }
      }
    }

    const [mainSessions, strengthSessions, activeUserSports, userSettings] = await Promise.all([
      SessionModel.find(scopedFilter(userId, { status: 'completed' }))
        .select('sportKey startedAt durationSeconds rpe sessionalLoad load metrics')
        .sort({ startedAt: 1 })
        .lean(),
      ActiveStrengthSessionModel.find(scopedFilter(userId, { status: 'completed' }))
        .select('startedAt finishedAt durationSeconds rpe totalVolumeKg totalSets completedSets totalReps estimatedOneRepMax exercises')
        .sort({ startedAt: 1 })
        .lean(),
      UserSportModel.find(scopedFilter(userId, { isActive: true }))
        .select('sportKey displayName isActive')
        .sort({ isCustom: 1, createdAt: 1 })
        .lean(),
      UserSettingsModel.findOne(scopedFilter(userId))
        .select('timezone weekStart streakGraceDays')
        .lean(),
    ]);

    const seenIds = new Set<string>();
    const unifiedSessions: RankingSessionRecord[] = [];

    for (const s of mainSessions) {
      const id = String(s._id);
      seenIds.add(id);
      unifiedSessions.push({
        id,
        sportKey: s.sportKey as SportKey,
        startedAt: s.startedAt,
        durationSeconds: s.durationSeconds,
        rpe: s.rpe,
        sessionalLoad: s.sessionalLoad,
        load: s.load as any,
        metrics: (s.metrics as Record<string, any>) ?? {},
      });
    }

    for (const st of strengthSessions) {
      const id = String(st._id);
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const durationSeconds = st.durationSeconds || 1800;
      const rpe = st.rpe ?? 6;
      const loadPayload = buildSessionLoad(rpe, durationSeconds, 'completed');

      unifiedSessions.push({
        id,
        sportKey: SPORT_KEYS[4], // 'strength'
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

    const summary = computeRankingSummaryFromData({
      sessions: unifiedSessions,
      userSports: activeUserSports.map((us) => ({
        sportKey: us.sportKey,
        displayName: us.displayName,
        isActive: Boolean(us.isActive),
      })),
      timezone: userSettings?.timezone,
      weekStart: userSettings?.weekStart === 'sunday' ? 'sunday' : 'monday',
      streakGraceDays: userSettings?.streakGraceDays ?? 1,
    });

    await cache.set(cacheKey, JSON.stringify(summary), { ex: RANKING_CACHE_TTL_SECONDS });

    return summary;
  }
}

export const rankingService = new RankingService();
