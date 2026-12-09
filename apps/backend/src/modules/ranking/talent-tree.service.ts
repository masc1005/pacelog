import {
  CORE_TALENT_NODES,
  SPORT_KEYS,
  SPORT_TALENT_BRANCHES_CATALOG,
  SPORT_TALENT_META,
  TALENT_MAX_LEVEL,
  TalentTreeSchema,
  resolveAthleteBuild,
  resolveSynergyCatalogForSports,
  type SportKey,
  type TalentNodeCatalogItem,
  type TalentNodeProgressDTO,
  type TalentSportBranchDTO,
  type TalentTreeDTO,
  type UnifiedAthleteClass,
  type WeekStart,
} from '@pacelog/shared';
import { formatDateInTimeZone, resolveValidTimeZone } from '../progress/streak.service.js';
import { buildSessionLoad } from '../progress/load/load.service.js';
import type { RankingSessionRecord, RankingUserSportInput } from './ranking.service.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface ComputeTalentTreeInput {
  sessions: RankingSessionRecord[];
  userSports?: RankingUserSportInput[];
  timezone?: string;
  weekStart?: WeekStart;
  readinessCount?: number;
  physiqueAssessmentsCount?: number;
  progressionBreakthroughsBySport?: Record<string, number>;
  /** Classe/Build unificada calculada pelo motor principal de Ranking */
  unifiedClass?: UnifiedAthleteClass;
}

export interface EvaluatedTalentMilestone {
  id: string;
  title: string;
  subtitle: string;
  sportSlug?: string;
  xpReward: number;
  reachedAtIso: string;
}

export interface TalentTreeComputationResult {
  tree: TalentTreeDTO;
  /** XP bruto de todos os nós conquistados (incluindo ramos/sinergias arquivadas para nunca rebaixar o Rank Geral) */
  allTimeRawTalentXp: number;
  milestones: EvaluatedTalentMilestone[];
}

interface NormalizedTalentSession {
  id: string;
  sportKey: SportKey;
  startedAt: Date;
  dayKey: string;
  weekIdx: number;
  durationSeconds: number;
  rpe: number;
  srpe: number;
  metrics: Record<string, any>;
}

function parseDayKeyUtcMs(dayKey: string): number {
  const [y, m, d] = dayKey.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function getCalendarWeekIndex(dayKey: string, weekStart: WeekStart): number {
  const utcMs = parseDayKeyUtcMs(dayKey);
  const dayOfWeek = new Date(utcMs).getUTCDay();
  const diffToStart =
    weekStart === 'monday' ? (dayOfWeek === 0 ? 6 : dayOfWeek - 1) : dayOfWeek;
  const weekStartMs = utcMs - diffToStart * MS_PER_DAY;
  return Math.round(weekStartMs / (7 * MS_PER_DAY));
}

function isKnownSportKey(key: string): key is SportKey {
  return (SPORT_KEYS as readonly string[]).includes(key);
}

function evaluateCatalogNode(
  item: TalentNodeCatalogItem,
  rawValue: number
): TalentNodeProgressDTO {
  const safeVal = Math.max(0, Math.round(rawValue * 10) / 10);
  let unlockedLevel = 0;
  let earnedXp = 0;

  for (const threshold of item.levels) {
    if (safeVal >= threshold.targetValue) {
      unlockedLevel = threshold.level;
      earnedXp += threshold.xpReward;
    } else {
      break;
    }
  }

  const nextThreshold =
    unlockedLevel < TALENT_MAX_LEVEL ? item.levels[unlockedLevel] : null;
  const prevTarget = unlockedLevel > 0 ? item.levels[unlockedLevel - 1].targetValue : 0;

  let progressPercent = 100;
  if (nextThreshold) {
    const span = Math.max(1, nextThreshold.targetValue - prevTarget);
    const progressed = Math.max(0, safeVal - prevTarget);
    progressPercent = Math.min(99, Math.max(0, Math.round((progressed / span) * 100)));
  }

  const formattedCurrent = Number.isInteger(safeVal)
    ? safeVal.toLocaleString('pt-BR')
    : safeVal.toFixed(1).replace('.', ',');

  const progressLabel = nextThreshold
    ? `${formattedCurrent} / ${nextThreshold.targetValue.toLocaleString('pt-BR')} ${item.metricUnit}`
    : `${formattedCurrent} ${item.metricUnit} · Maestria máxima`;

  return {
    id: item.id,
    layer: item.layer,
    ...(item.sportKey ? { sportKey: item.sportKey } : {}),
    ...(item.connectedSports ? { connectedSports: item.connectedSports } : {}),
    slot: item.slot,
    title: item.title,
    subtitle: item.subtitle,
    description: item.description,
    metricUnit: item.metricUnit,
    accentColor: item.accentColor,
    level: unlockedLevel,
    maxLevel: TALENT_MAX_LEVEL,
    currentValue: safeVal,
    nextTargetValue: nextThreshold ? nextThreshold.targetValue : null,
    progressPercent,
    progressLabel,
    earnedXp,
    nextLevelXp: nextThreshold ? nextThreshold.xpReward : null,
    levels: item.levels,
  };
}

export function buildUserTalentTreeCacheKey(userId: string): string {
  return `user:${userId}:ranking:tree`;
}

export function computeTalentTreeWithAudit(
  input: ComputeTalentTreeInput
): TalentTreeComputationResult {
  const tz = resolveValidTimeZone(input.timezone);
  const weekStart: WeekStart = input.weekStart === 'sunday' ? 'sunday' : 'monday';
  const readinessCount = Math.max(0, Math.floor(input.readinessCount ?? 0));
  const physiqueCount = Math.max(0, Math.floor(input.physiqueAssessmentsCount ?? 0));
  const breakthroughsBySport = input.progressionBreakthroughsBySport ?? {};

  // Normaliza apenas sessões válidas (>= 15 min = 900s) em ordem cronológica
  const validSessions: NormalizedTalentSession[] = [];
  for (const raw of input.sessions) {
    if (!isKnownSportKey(raw.sportKey)) continue;
    if (!raw.durationSeconds || raw.durationSeconds < 900) continue;
    const startedAt = raw.startedAt instanceof Date ? raw.startedAt : new Date(raw.startedAt);
    if (Number.isNaN(startedAt.getTime())) continue;
    const dayKey = formatDateInTimeZone(startedAt, tz);
    const weekIdx = getCalendarWeekIndex(dayKey, weekStart);
    const rpe = Math.min(10, Math.max(1, Number(raw.rpe ?? 6)));
    const srpe =
      typeof raw.load?.srpe === 'number' && raw.load.srpe > 0
        ? raw.load.srpe
        : typeof raw.sessionalLoad === 'number' && raw.sessionalLoad > 0
          ? raw.sessionalLoad
          : buildSessionLoad(rpe, raw.durationSeconds, 'completed').sessionalLoad ?? 0;

    validSessions.push({
      id: raw.id,
      sportKey: raw.sportKey,
      startedAt,
      dayKey,
      weekIdx,
      durationSeconds: raw.durationSeconds,
      rpe,
      srpe,
      metrics: raw.metrics ?? {},
    });
  }

  validSessions.sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());

  // Anti-farming: limita a no máximo 2 sessões contabilizadas por dia calendário (alinhado ao motor de Ranking)
  const sessionsPerDayCount = new Map<string, number>();
  const countedSessions: NormalizedTalentSession[] = [];
  for (const s of validSessions) {
    const cnt = sessionsPerDayCount.get(s.dayKey) ?? 0;
    if (cnt < 2) {
      sessionsPerDayCount.set(s.dayKey, cnt + 1);
      countedSessions.push(s);
    }
  }

  // Agrupamentos semanais para Core e Sinergias
  const weekMap = new Map<
    number,
    {
      days: Set<string>;
      sports: Map<SportKey, number>;
      totalSrpe: number;
      controlledEffortSessions: number;
      lastSessionIso: string;
    }
  >();

  for (const s of countedSessions) {
    let wk = weekMap.get(s.weekIdx);
    if (!wk) {
      wk = {
        days: new Set<string>(),
        sports: new Map<SportKey, number>(),
        totalSrpe: 0,
        controlledEffortSessions: 0,
        lastSessionIso: s.startedAt.toISOString(),
      };
      weekMap.set(s.weekIdx, wk);
    }
    wk.days.add(s.dayKey);
    wk.sports.set(s.sportKey, (wk.sports.get(s.sportKey) ?? 0) + 1);
    wk.totalSrpe += s.srpe;
    if (s.rpe <= 8) wk.controlledEffortSessions += 1;
    wk.lastSessionIso = s.startedAt.toISOString();
  }

  const sortedWeekIndices = Array.from(weekMap.keys()).sort((a, b) => a - b);
  let longestStreakWeeks = 0;
  let currentStreak = 0;
  let prevActiveWeekIdx: number | null = null;
  let productiveLoadWeeks = 0;
  let controlledWeeks = 0;

  for (const wIdx of sortedWeekIndices) {
    const wk = weekMap.get(wIdx)!;
    if (wk.days.size >= 2) {
      if (prevActiveWeekIdx !== null && wIdx === prevActiveWeekIdx + 1) {
        currentStreak += 1;
      } else {
        currentStreak = 1;
      }
      prevActiveWeekIdx = wIdx;
      if (currentStreak > longestStreakWeeks) longestStreakWeeks = currentStreak;
    }
    if (wk.totalSrpe >= 600 && wk.days.size >= 2) {
      productiveLoadWeeks += 1;
    }
    if (wk.days.size >= 2 && wk.controlledEffortSessions >= 2) {
      controlledWeeks += 1;
    }
  }

  // Métricas por esporte
  const sessionsBySport = new Map<SportKey, NormalizedTalentSession[]>();
  for (const k of SPORT_KEYS) sessionsBySport.set(k, []);
  for (const s of countedSessions) {
    sessionsBySport.get(s.sportKey)!.push(s);
  }

  function computeSportMetric(sportKey: SportKey, metricKey: string): number {
    const list = sessionsBySport.get(sportKey) ?? [];
    if (list.length === 0 && metricKey !== 'strength_sculpture_score') return 0;

    const distinctDays = new Set(list.map((s) => s.dayKey)).size;
    // Sessões intensas contadas no máximo 1 por dia para evitar spam no mesmo dia
    const intenseDays = new Set(list.filter((s) => s.rpe >= 7).map((s) => s.dayKey)).size;
    const breakthroughs = breakthroughsBySport[sportKey] ?? 0;

    switch (metricKey) {
      case 'sport_valid_days':
        return distinctDays;
      case 'sport_intense_sessions':
        return intenseDays + breakthroughs * 2;
      case 'sport_duration_minutes':
        return Math.round(list.reduce((acc, s) => acc + s.durationSeconds / 60, 0));

      // Strength
      case 'strength_power_score':
        return intenseDays + breakthroughs * 3;
      case 'strength_total_sets':
        return list.reduce((acc, s) => {
          const sets = Number(s.metrics.completedSets ?? s.metrics.totalSets ?? 0);
          return acc + (sets > 0 ? Math.min(40, sets) : 10);
        }, 0);
      case 'strength_sculpture_score': {
        let denseWeeks = 0;
        for (const wk of weekMap.values()) {
          if ((wk.sports.get('strength') ?? 0) >= 3) denseWeeks += 1;
        }
        return denseWeeks + physiqueCount * 2;
      }

      // Running
      case 'running_speed_score':
        return intenseDays + breakthroughs * 3;
      case 'running_distance_km':
        return list.reduce((acc, s) => {
          const km =
            typeof s.metrics.distanceKm === 'number' && s.metrics.distanceKm > 0
              ? s.metrics.distanceKm
              : typeof s.metrics.distanceMeters === 'number' && s.metrics.distanceMeters > 0
                ? s.metrics.distanceMeters / 1000
                : (s.durationSeconds / 3600) * 8;
          return acc + Math.min(60, km);
        }, 0);
      case 'running_aerobic_sessions':
        return new Set(list.filter((s) => s.durationSeconds >= 2400).map((s) => s.dayKey)).size;

      // Boxing
      case 'boxing_rounds_total':
        return list.reduce((acc, s) => {
          const rounds = Number(s.metrics.roundsCount ?? s.metrics.rounds ?? 0);
          return acc + (rounds > 0 ? Math.min(24, rounds) : Math.max(3, Math.round(s.durationSeconds / 300)));
        }, 0);
      case 'boxing_ring_craft':
        return new Set(
          list
            .filter(
              (s) =>
                Boolean(s.metrics.sparring) ||
                s.metrics.focusArea === 'sparring' ||
                s.metrics.focusArea === 'technique' ||
                (Array.isArray(s.metrics.techniquesFocus) && s.metrics.techniquesFocus.length > 0)
            )
            .map((s) => s.dayKey)
        ).size;

      // Jiu-Jitsu
      case 'jiujitsu_rolls_total':
        return list.reduce((acc, s) => {
          const rolls = Number(s.metrics.rollsCount ?? s.metrics.rounds ?? 0);
          return acc + (rolls > 0 ? Math.min(20, rolls) : Math.max(2, Math.round(s.durationSeconds / 600)));
        }, 0);
      case 'jiujitsu_tech_sessions':
        return new Set(
          list
            .filter(
              (s) =>
                (Array.isArray(s.metrics.techniquesPracticed) && s.metrics.techniquesPracticed.length > 0) ||
                (Array.isArray(s.metrics.techniquesFocus) && s.metrics.techniquesFocus.length > 0) ||
                Number(s.metrics.submissionsFor ?? 0) > 0 ||
                s.durationSeconds >= 3600
            )
            .map((s) => s.dayKey)
        ).size;

      // Cycling
      case 'cycling_distance_km':
        return list.reduce((acc, s) => {
          const km =
            typeof s.metrics.distanceKm === 'number' && s.metrics.distanceKm > 0
              ? s.metrics.distanceKm
              : typeof s.metrics.distanceMeters === 'number' && s.metrics.distanceMeters > 0
                ? s.metrics.distanceMeters / 1000
                : (s.durationSeconds / 3600) * 22;
          return acc + Math.min(200, km);
        }, 0);
      case 'cycling_long_sessions':
        return new Set(list.filter((s) => s.durationSeconds >= 3600).map((s) => s.dayKey)).size;

      // Swimming
      case 'swimming_distance_m':
        return list.reduce((acc, s) => {
          const m = Number(s.metrics.totalDistanceMeters ?? s.metrics.distanceMeters ?? 0);
          return acc + (m > 0 ? Math.min(10000, m) : Math.round((s.durationSeconds / 60) * 35));
        }, 0);
      case 'swimming_efficiency_sessions':
        return new Set(
          list
            .filter((s) => s.durationSeconds >= 2400 || Number(s.metrics.swolfAvg ?? 0) > 0)
            .map((s) => s.dayKey)
        ).size;

      // Football
      case 'football_competitive_sessions':
        return new Set(
          list
            .filter(
              (s) =>
                s.durationSeconds >= 3600 ||
                Number(s.metrics.goals ?? 0) > 0 ||
                Number(s.metrics.assists ?? 0) > 0
            )
            .map((s) => s.dayKey)
        ).size;

      // Futevolei
      case 'futevolei_sets_total':
        return list.reduce((acc, s) => {
          const sets = Number(s.metrics.setsCount ?? 0);
          return acc + (sets > 0 ? Math.min(20, sets) : Math.max(2, Math.round(s.durationSeconds / 900)));
        }, 0);
      case 'futevolei_mastery_sessions':
        return new Set(
          list
            .filter(
              (s) =>
                Number(s.metrics.setsWon ?? 0) > 0 ||
                (Array.isArray(s.metrics.techniquesFocus) && s.metrics.techniquesFocus.length > 0) ||
                s.durationSeconds >= 3600
            )
            .map((s) => s.dayKey)
        ).size;

      // FitDance
      case 'fitdance_burn_sessions':
        return new Set(
          list
            .filter((s) => {
              const kcal = Number(s.metrics.caloriesBurned ?? 0);
              const mins = Math.max(1, s.durationSeconds / 60);
              return s.rpe >= 7 || kcal / mins >= 7;
            })
            .map((s) => s.dayKey)
        ).size;
      case 'fitdance_songs_total':
        return list.reduce((acc, s) => {
          const songs = Number(s.metrics.songsCount ?? 0);
          return acc + (songs > 0 ? Math.min(35, songs) : Math.max(4, Math.round(s.durationSeconds / 210)));
        }, 0);
      case 'fitdance_mastery_sessions':
        return new Set(
          list
            .filter((s) => Number(s.metrics.choreographyMastery ?? 0) >= 4)
            .map((s) => s.dayKey)
        ).size;

      default:
        return distinctDays;
    }
  }

  function computeSynergyMetric(metricKey: string, activeSet: Set<SportKey>): number {
    if (metricKey === 'solo_strength_dense_weeks') {
      let count = 0;
      for (const wk of weekMap.values()) {
        if ((wk.sports.get('strength') ?? 0) >= 3) count += 1;
      }
      return count;
    }
    if (metricKey === 'solo_strength_symmetry_weeks') {
      let denseWeeks = 0;
      for (const wk of weekMap.values()) {
        if ((wk.sports.get('strength') ?? 0) >= 3) denseWeeks += 1;
      }
      return Math.floor(denseWeeks / 2) + physiqueCount;
    }
    if (metricKey.startsWith('pair_weeks:')) {
      const [, sportA, sportB] = metricKey.split(':') as [string, SportKey, SportKey];
      let count = 0;
      for (const wk of weekMap.values()) {
        if ((wk.sports.get(sportA) ?? 0) >= 1 && (wk.sports.get(sportB) ?? 0) >= 1) {
          count += 1;
        }
      }
      return count;
    }
    if (metricKey === 'capstone_multi_sport_weeks') {
      const requiredCount = Math.min(3, Math.max(2, activeSet.size));
      let count = 0;
      for (const wk of weekMap.values()) {
        let practicedActiveInWeek = 0;
        for (const sk of activeSet) {
          if ((wk.sports.get(sk) ?? 0) >= 1) practicedActiveInWeek += 1;
        }
        if (practicedActiveInWeek >= requiredCount) count += 1;
      }
      return count;
    }
    return 0;
  }

  // Determina esportes ativos do usuário
  let activeSportKeys: SportKey[];
  if (input.userSports !== undefined) {
    activeSportKeys = input.userSports
      .filter((u) => u.isActive && isKnownSportKey(u.sportKey))
      .map((u) => u.sportKey as SportKey);
  } else {
    // Fallback quando chamado em testes unitários puros sem userSports: esportes que têm sessões
    activeSportKeys = SPORT_KEYS.filter((k) => (sessionsBySport.get(k)?.length ?? 0) > 0);
  }
  const activeSportSet = new Set<SportKey>(activeSportKeys);

  // 1. Camada A — Core Nodes
  const coreMetricValues: Record<string, number> = {
    core_streak_weeks: longestStreakWeeks,
    core_recovery_actions: readinessCount + controlledWeeks,
    core_load: productiveLoadWeeks,
    core_productive_load_weeks: productiveLoadWeeks,
  };

  const coreNodes = CORE_TALENT_NODES.map((node) =>
    evaluateCatalogNode(node, coreMetricValues[node.metricKey] ?? 0)
  );

  // 2. Camada B — Todos os 9 ramos (ativos na árvore + arquivados preservando XP!)
  const activeBranches: TalentSportBranchDTO[] = [];
  let archivedBranchesCount = 0;
  let archivedTalentXp = 0;
  const allEvaluatedSportNodes: TalentNodeProgressDTO[] = [];

  for (const sportKey of SPORT_KEYS) {
    const meta = SPORT_TALENT_META[sportKey];
    const customName = input.userSports?.find((u) => u.sportKey === sportKey)?.displayName;
    const nodes = SPORT_TALENT_BRANCHES_CATALOG[sportKey].map((item) =>
      evaluateCatalogNode(item, computeSportMetric(sportKey, item.metricKey))
    );
    const unlockedLevels = nodes.reduce((acc, n) => acc + n.level, 0);
    const earnedXp = nodes.reduce((acc, n) => acc + n.earnedXp, 0);
    allEvaluatedSportNodes.push(...nodes);

    if (activeSportSet.has(sportKey)) {
      activeBranches.push({
        sportKey,
        sportName: customName || meta.name,
        accentColor: meta.accentColor,
        domain: meta.domain,
        isActive: true,
        unlockedLevels,
        maxLevels: nodes.length * TALENT_MAX_LEVEL,
        earnedXp,
        nodes,
      });
    } else if (unlockedLevels > 0 || (sessionsBySport.get(sportKey)?.length ?? 0) > 0) {
      archivedBranchesCount += 1;
      archivedTalentXp += earnedXp;
    }
  }

  // Mantém a ordem escolhida pelo atleta em activeSports
  activeBranches.sort(
    (a, b) => activeSportKeys.indexOf(a.sportKey) - activeSportKeys.indexOf(b.sportKey)
  );

  // 3. Camada C — Sinergias Ativas + Sinergias Históricas Arquivadas
  const baseBuild = resolveAthleteBuild(activeSportKeys);
  const build = input.unifiedClass
    ? {
        ...baseBuild,
        id: input.unifiedClass.id,
        name: input.unifiedClass.name,
        tagline: input.unifiedClass.tagline,
        accentColor: input.unifiedClass.accentColor,
      }
    : baseBuild;
  const { synergies: activeSynergySpecs, capstone: capstoneSpec } =
    resolveSynergyCatalogForSports(activeSportKeys);

  const synergyNodes = activeSynergySpecs.map((spec) =>
    evaluateCatalogNode(spec, computeSynergyMetric(spec.metricKey, activeSportSet))
  );

  const capstoneNode = capstoneSpec
    ? evaluateCatalogNode(capstoneSpec, computeSynergyMetric(capstoneSpec.metricKey, activeSportSet))
    : null;

  // Garante que pares já treinados no passado mantenham seu XP mesmo se 1 esporte for arquivado
  const allPracticedSports = SPORT_KEYS.filter(
    (k) => activeSportSet.has(k) || (sessionsBySport.get(k)?.length ?? 0) > 0
  );
  const allPracticedSet = new Set<SportKey>(allPracticedSports);
  const { synergies: allTimeSynergySpecs, capstone: allTimeCapstoneSpec } =
    resolveSynergyCatalogForSports(allPracticedSports);

  const activeSynergyIds = new Set(synergyNodes.map((n) => n.id));
  for (const spec of allTimeSynergySpecs) {
    if (activeSynergyIds.has(spec.id)) continue;
    const evaluated = evaluateCatalogNode(
      spec,
      computeSynergyMetric(spec.metricKey, allPracticedSet)
    );
    if (evaluated.earnedXp > 0) {
      archivedTalentXp += evaluated.earnedXp;
    }
  }
  if (allTimeCapstoneSpec && !capstoneNode) {
    const evaluatedCap = evaluateCatalogNode(
      allTimeCapstoneSpec,
      computeSynergyMetric(allTimeCapstoneSpec.metricKey, allPracticedSet)
    );
    if (evaluatedCap.earnedXp > 0) {
      archivedTalentXp += evaluatedCap.earnedXp;
    }
  }

  const coreLevels = coreNodes.reduce((acc, n) => acc + n.level, 0);
  const activeSportLevels = activeBranches.reduce((acc, b) => acc + b.unlockedLevels, 0);
  const synergyLevels = synergyNodes.reduce((acc, n) => acc + n.level, 0);
  const capstoneLevels = capstoneNode ? capstoneNode.level : 0;

  const totalTalentLevels = coreLevels + activeSportLevels + synergyLevels + capstoneLevels;
  const maxActiveTalentLevels =
    coreNodes.length * TALENT_MAX_LEVEL +
    activeBranches.length * 4 * TALENT_MAX_LEVEL +
    synergyNodes.length * TALENT_MAX_LEVEL +
    (capstoneNode ? TALENT_MAX_LEVEL : 0);

  const coreXp = coreNodes.reduce((acc, n) => acc + n.earnedXp, 0);
  const activeSportXp = activeBranches.reduce((acc, b) => acc + b.earnedXp, 0);
  const activeSynergyXp =
    synergyNodes.reduce((acc, n) => acc + n.earnedXp, 0) +
    (capstoneNode ? capstoneNode.earnedXp : 0);

  const allTimeRawTalentXp = coreXp + activeSportXp + activeSynergyXp + archivedTalentXp;

  // Gera eventos resumidos para a auditoria (RankDetailsPage)
  const latestSessionIso =
    countedSessions.length > 0
      ? countedSessions[countedSessions.length - 1].startedAt.toISOString()
      : new Date().toISOString();

  const milestones: EvaluatedTalentMilestone[] = [];
  const allRelevantNodes: TalentNodeProgressDTO[] = [
    ...coreNodes,
    ...allEvaluatedSportNodes,
    ...synergyNodes,
    ...(capstoneNode ? [capstoneNode] : []),
  ];

  for (const node of allRelevantNodes) {
    if (node.level <= 0 || node.earnedXp <= 0) continue;
    const sportSessions = node.sportKey ? sessionsBySport.get(node.sportKey) : undefined;
    const nodeIso =
      sportSessions && sportSessions.length > 0
        ? sportSessions[sportSessions.length - 1].startedAt.toISOString()
        : latestSessionIso;

    milestones.push({
      id: `talent-${node.id}-lv${node.level}`,
      title: `Talento Nv. ${node.level} • ${node.title}`,
      subtitle: `${node.subtitle} (${node.progressLabel})`,
      ...(node.sportKey ? { sportSlug: node.sportKey } : {}),
      xpReward: node.earnedXp,
      reachedAtIso: nodeIso,
    });
  }

  const coreMaxLevels = coreNodes.length * TALENT_MAX_LEVEL;
  const sportMaxLevels = activeBranches.length * 4 * TALENT_MAX_LEVEL;
  const synergyMaxLevels =
    synergyNodes.length * TALENT_MAX_LEVEL + (capstoneNode ? TALENT_MAX_LEVEL : 0);

  const tree: TalentTreeDTO = {
    build,
    totalTalentLevels,
    maxActiveTalentLevels,
    pointsBreakdown: {
      coreLevels,
      coreMaxLevels,
      sportLevels: activeSportLevels,
      sportMaxLevels,
      synergyLevels: synergyLevels + capstoneLevels,
      synergyMaxLevels,
    },
    totalTalentXp: allTimeRawTalentXp,
    archivedTalentXp,
    archivedBranchesCount,
    coreNodes,
    activeBranches,
    synergyNodes,
    capstoneNode,
  };

  return {
    tree: TalentTreeSchema.parse(tree),
    allTimeRawTalentXp,
    milestones,
  };
}

export function computeTalentTreeFromData(input: ComputeTalentTreeInput): TalentTreeDTO {
  return computeTalentTreeWithAudit(input).tree;
}
