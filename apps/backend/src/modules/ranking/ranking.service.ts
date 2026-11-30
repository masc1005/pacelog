import {
  SPORT_KEYS,
  RankingSummarySchema,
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
  getWeekBounds,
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
const DAILY_SRPE_CAP = 900;
const MAX_COUNTED_SESSIONS_PER_DAY = 2;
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
  score: number;
  bestImprovementPct: number;
  hasDecline: boolean;
  loadDeltaPct: number;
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

    normalized.push({
      id: String(item.id),
      sportKey: String(item.sportKey),
      startedAt,
      dayKey: formatDateInTimeZone(startedAt, tz),
      durationSeconds,
      rpe,
      srpe,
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

function evaluateSportProgression(
  sportKey: string,
  sportSessions: NormalizedRankingSession[],
  anchorDate: Date,
  weekStart: WeekStart
): SportProgressionEval {
  const uniqueDays = new Set(sportSessions.map((s) => s.dayKey));
  if (uniqueDays.size < 2 || sportSessions.length < 3) {
    return {
      score: 0,
      bestImprovementPct: 0,
      hasDecline: false,
      loadDeltaPct: 0,
      recentCount: sportSessions.length,
      priorCount: 0,
    };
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

  let effectiveCurrent = recent28d;
  let effectiveBaseline = prior28d;

  if (effectiveBaseline.length === 0 && recent28d.length >= 4) {
    const recentDays = new Set(recent28d.map((s) => s.dayKey));
    if (recentDays.size >= 3) {
      const mid = Math.floor(recent28d.length / 2);
      effectiveBaseline = recent28d.slice(0, mid);
      effectiveCurrent = recent28d.slice(mid);
    }
  } else if (effectiveCurrent.length === 0 && sportSessions.length >= 4) {
    const mid = Math.floor(sportSessions.length / 2);
    effectiveBaseline = sportSessions.slice(0, mid);
    effectiveCurrent = sportSessions.slice(mid);
  }

  const firstDayKey = sportSessions[0].dayKey;
  const lastDayKey = sportSessions[sportSessions.length - 1].dayKey;
  const historySpanDays = Math.max(1, diffCalendarDays(lastDayKey, firstDayKey) + 1);
  const effectiveSessionsCount = Array.from(uniqueDays).reduce((acc, day) => {
    const countOnDay = sportSessions.filter((s) => s.dayKey === day).length;
    return acc + Math.min(MAX_COUNTED_SESSIONS_PER_DAY, countOnDay);
  }, 0);

  const confidence = calculateConfidence(effectiveSessionsCount, historySpanDays);
  const confidenceMult = confidence === 'high' ? 1.0 : confidence === 'medium' ? 0.85 : 0.55;

  let bestImprovementPct = 0;
  let improvedMetricsCount = 0;
  let hasDecline = false;

  if (effectiveCurrent.length >= 1 && effectiveBaseline.length >= 1) {
    const comp = runSportComparator(sportKey, effectiveCurrent, effectiveBaseline);
    const allMetrics = [
      ...(comp.primaryMetric ? [comp.primaryMetric] : []),
      ...(comp.secondaryMetrics ?? []),
    ];

    if (comp.primaryMetric?.status === 'declined') {
      hasDecline = true;
    }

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
  }

  // Progressão sustentada de carga semanal (baseline de 4 semanas via baseline.service.ts)
  const sessionsLast8w = sportSessions.filter((s) => s.startedAt >= fiftySixDaysAgo);
  const weeklyLoads = calculateWeeklySrpeLoad(sessionsLast8w as any, weekStart);
  let loadDeltaPct = 0;
  let loadProgressionBonus = 0;

  if (weeklyLoads.length >= 4) {
    const splitAt = Math.max(1, weeklyLoads.length - 4);
    const priorWeeks = weeklyLoads.slice(0, splitAt);
    const recentWeeks = weeklyLoads.slice(splitAt);
    const baselineAvg = calculateFourWeekBaseline(priorWeeks) ?? 0;
    const recentAvg = calculateFourWeekBaseline(recentWeeks) ?? 0;

    if (baselineAvg >= 150 && recentAvg > 0) {
      loadDeltaPct = Math.round(((recentAvg - baselineAvg) / baselineAvg) * 1000) / 10;
      if (loadDeltaPct >= -5) {
        const clampedGain = Math.max(0, Math.min(40, loadDeltaPct));
        loadProgressionBonus = Math.round((45 + clampedGain * 2.1) * confidenceMult);
      }
    }
  }

  let metricScore = 0;
  if (effectiveCurrent.length >= 2 && effectiveBaseline.length >= 1 && !hasDecline) {
    metricScore += Math.round(65 * confidenceMult);
  }
  if (bestImprovementPct > 0) {
    metricScore += Math.min(
      245,
      Math.round(80 * Math.log1p(bestImprovementPct / 2.5) * confidenceMult)
    );
  }
  if (improvedMetricsCount >= 2) {
    metricScore += Math.round(60 * confidenceMult);
  }

  const totalScore = Math.min(500, metricScore + loadProgressionBonus);

  return {
    score: totalScore,
    bestImprovementPct,
    hasDecline,
    loadDeltaPct,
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

  // Proteção de patamar: 14 dias de carência total (0% penalidade).
  // Após o 14º dia sem treinar, decaimento suave de 1.5% ao dia até o piso de 45%.
  const decayMultiplier =
    daysOverGrace > 0 ? Math.max(0.45, 1 - daysOverGrace * 0.015) : 1;

  // Ancora a janela de avaliação na última sessão (limitada a referenceDate) para garantir
  // que até 14 dias de descanso planejado / deload não derrubem streak nem semanas consistentes.
  const anchorDate =
    lastSession.startedAt.getTime() <= referenceDate.getTime()
      ? lastSession.startedAt
      : referenceDate;

  // Agrupamento diário anti-inflação (impede farming em um único dia)
  const sessionsByDay = new Map<string, NormalizedRankingSession[]>();
  for (const s of sessions) {
    const bucket = sessionsByDay.get(s.dayKey);
    if (bucket) {
      bucket.push(s);
    } else {
      sessionsByDay.set(s.dayKey, [s]);
    }
  }

  let effectiveLifetimeSessions = 0;
  const dailyCappedSrpe = new Map<string, number>();
  for (const [dayKey, list] of sessionsByDay.entries()) {
    effectiveLifetimeSessions += Math.min(MAX_COUNTED_SESSIONS_PER_DAY, list.length);
    const rawDaySrpe = list.reduce((sum, item) => sum + item.srpe, 0);
    dailyCappedSrpe.set(dayKey, Math.min(DAILY_SRPE_CAP, rawDaySrpe));
  }

  // Construir os 8 buckets semanais relativos ao anchorDate
  const maxActiveDaysPerWeek = mode === 'overall' ? 5 : 4;
  const qualifyingDaysThreshold = mode === 'overall' ? 3 : 2;
  const weeklySrpeCap = mode === 'overall' ? OVERALL_WEEKLY_SRPE_CAP : SPORT_WEEKLY_SRPE_CAP;

  let cappedActiveDays8w = 0;
  let qualifyingWeeksCount = 0;
  const weekQualifiedFlags: boolean[] = [];
  let weeklyLoadScoreSum = 0;

  for (let w = -7; w <= 0; w++) {
    const { start, end } = getWeekBounds(anchorDate, weekStart, w);
    const weekSessions = sessions.filter((s) => s.startedAt >= start && s.startedAt <= end);
    const uniqueWeekDays = new Set(weekSessions.map((s) => s.dayKey));

    cappedActiveDays8w += Math.min(maxActiveDaysPerWeek, uniqueWeekDays.size);
    const qualified = uniqueWeekDays.size >= qualifyingDaysThreshold;
    weekQualifiedFlags.push(qualified);
    if (qualified) qualifyingWeeksCount += 1;

    let weekSrpe = 0;
    for (const dayKey of uniqueWeekDays) {
      // Se um dia teve múltiplos esportes, no modo sport soma apenas o srpe do esporte naquele dia (com cap)
      const dayList = weekSessions.filter((s) => s.dayKey === dayKey);
      const dayRaw = dayList.reduce((sum, s) => sum + s.srpe, 0);
      weekSrpe += Math.min(DAILY_SRPE_CAP, Math.min(dailyCappedSrpe.get(dayKey) ?? dayRaw, dayRaw));
    }

    const clampedWeekSrpe = Math.min(weeklySrpeCap, weekSrpe);
    if (clampedWeekSrpe > 0) {
      const weekLoadPts =
        mode === 'overall'
          ? Math.min(55, Math.round(16 * Math.log1p(clampedWeekSrpe / 110)))
          : Math.min(55, Math.round(17.5 * Math.log1p(clampedWeekSrpe / 85)));
      weeklyLoadScoreSum += weekLoadPts;
    }
  }

  // Semanas consecutivas consistentes a partir da mais recente
  let consecutiveQualifyingWeeks = 0;
  for (let i = weekQualifiedFlags.length - 1; i >= 0; i--) {
    if (weekQualifiedFlags[i]) {
      consecutiveQualifyingWeeks += 1;
    } else if (i === weekQualifiedFlags.length - 1) {
      // Se a semana corrente acabou de iniciar, permite continuar a contagem a partir da anterior
      continue;
    } else {
      break;
    }
  }

  const effectiveGrace =
    mode === 'overall' ? Math.max(1, streakGraceDays) : Math.max(2, streakGraceDays);
  const streakDays = calculateActiveStreak(
    sessions.map((s) => s.startedAt),
    anchorDate,
    tz,
    effectiveGrace
  );

  // 1. PILAR CONSISTÊNCIA (máx 750)
  const dayWeight = mode === 'overall' ? 9.5 : 11.875;
  const frequencyScore = Math.min(380, Math.round(cappedActiveDays8w * dayWeight));
  const qualifyingWeeksScore = qualifyingWeeksCount * 25; // máx 200
  const consecutiveWeeksScore = consecutiveQualifyingWeeks * 10; // máx 80
  const streakScore = Math.min(90, Math.round(streakDays * 3)); // máx 90
  const rawConsistency = Math.min(
    750,
    frequencyScore + qualifyingWeeksScore + consecutiveWeeksScore + streakScore
  );

  // 2. PILAR VOLUME & CARGA SUSTENTADA (máx 750)
  const tenureMultiplier = mode === 'overall' ? 25 : 30;
  const tenureScore = Math.min(
    310,
    Math.round(tenureMultiplier * Math.sqrt(effectiveLifetimeSessions))
  );
  const rawVolume = Math.min(750, weeklyLoadScoreSum + tenureScore);

  // 3. PILAR EVOLUÇÃO REAL (máx 500)
  let rawProgression = 0;
  let trend: SportRankTrend = 'stable';

  if (mode === 'sport' && options.sportKey) {
    const evalRes = evaluateSportProgression(options.sportKey, sessions, anchorDate, weekStart);
    rawProgression = evalRes.score;

    if (daysOverGrace > 0 || evalRes.hasDecline || (evalRes.recentCount === 0 && evalRes.priorCount > 0)) {
      trend = 'down';
    } else if (evalRes.bestImprovementPct >= 2 || evalRes.loadDeltaPct >= 10) {
      trend = 'up';
    } else {
      trend = 'stable';
    }
  } else {
    // No geral, avalia a progressão real de todas as modalidades praticadas + carga global
    const bySportMap = new Map<string, NormalizedRankingSession[]>();
    for (const s of sessions) {
      const arr = bySportMap.get(s.sportKey) ?? [];
      arr.push(s);
      bySportMap.set(s.sportKey, arr);
    }

    const sportScores: number[] = [];
    for (const [sportKey, sportList] of bySportMap.entries()) {
      const res = evaluateSportProgression(sportKey, sportList, anchorDate, weekStart);
      if (res.score > 0) {
        sportScores.push(res.score);
      }
    }
    sportScores.sort((a, b) => b - a);

    // Melhor modalidade contribui 100% + sinergia multi-esporte (50% da 2ª, 30% da 3ª)
    const primarySportProg = sportScores[0] ?? 0;
    const secondarySynergy =
      Math.round((sportScores[1] ?? 0) * 0.5) + Math.round((sportScores[2] ?? 0) * 0.3);

    // Evolução global de capacidade semanal de carga (baseline.service.ts)
    let globalLoadBonus = 0;
    if (sessionsByDay.size >= 4) {
      const fiftySixDaysAgo = new Date(anchorDate.getTime() - 56 * MS_PER_DAY);
      const recent8w = sessions.filter((s) => s.startedAt >= fiftySixDaysAgo);
      const globalWeekly = calculateWeeklySrpeLoad(recent8w as any, weekStart);
      if (globalWeekly.length >= 4) {
        const splitAt = Math.max(1, globalWeekly.length - 4);
        const base4 = calculateFourWeekBaseline(globalWeekly.slice(0, splitAt)) ?? 0;
        const curr4 = calculateFourWeekBaseline(globalWeekly.slice(splitAt)) ?? 0;
        if (base4 >= 200 && curr4 >= base4 * 0.95) {
          const pct = Math.max(0, Math.min(35, ((curr4 - base4) / base4) * 100));
          globalLoadBonus = Math.round(40 + pct * 1.5);
        }
      }
    }

    rawProgression = Math.min(500, primarySportProg + secondarySynergy + globalLoadBonus);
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
 * Motor determinístico puro de cálculo de Ranking Geral e por Esporte.
 * Exportado para testes unitários diretos e usado por `RankingService`.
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

  // Mapa de esportes ativos do usuário + esportes com sessões concluídas
  const sportMetaMap = new Map<string, string>();
  for (const us of input.userSports ?? []) {
    if (us.isActive !== false) {
      sportMetaMap.set(
        us.sportKey,
        us.displayName || SPORT_DISPLAY_NAMES[us.sportKey] || us.sportKey
      );
    }
  }
  for (const s of normalizedSessions) {
    if (!sportMetaMap.has(s.sportKey)) {
      sportMetaMap.set(s.sportKey, SPORT_DISPLAY_NAMES[s.sportKey] || s.sportKey);
    }
  }

  const bySport: SportRankingItemDTO[] = [];
  for (const [sportSlug, sportName] of sportMetaMap.entries()) {
    const sportSessions = normalizedSessions.filter((s) => s.sportKey === sportSlug);
    const sportScore = computeScopeScore(sportSessions, 'sport', {
      tz,
      weekStart,
      streakGraceDays,
      referenceDate,
      sportKey: sportSlug,
    });
    const sportTierInfo = resolveTierByPoints(sportScore.points);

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

  bySport.sort((a, b) => b.points - a.points || b.sessionsCount - a.sessionsCount || a.sportName.localeCompare(b.sportName));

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

    const [mainSessions, strengthSessions, userSports, userSettings] = await Promise.all([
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
        .lean(),
      UserSettingsModel.findOne(scopedFilter(userId))
        .select('timezone weekStart streakGraceDays')
        .lean(),
    ]);

    // Unifica SessionModel + eventuais sessões concluídas em ActiveStrengthSessionModel sem duplicar IDs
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
      userSports: userSports.map((us) => ({
        sportKey: us.sportKey,
        displayName: us.displayName,
        isActive: us.isActive,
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
