import { randomUUID } from 'crypto';
import type { GoogleGenAI } from '@google/genai';
import {
  AIBossDefeatNarrativeResponseSchema,
  AIBossGenerationResponseSchema,
  BASE_RANKING_MAX_LEVEL,
  RANK_UNIVERSE_LABELS,
  SINGLE_SESSION_OVERLOAD_CAP,
  doesSportConflictWithSevereInjury,
  formatAiModelLabel,
  getSafeZeroSessionBaseline,
  resolveBossDifficultyProfile,
  type BossConditionDTO,
  type BossConditionMode,
  type BossConditionType,
  type BossDifficultyProfile,
  type DefeatedBossConditionSnapshot,
  type RankUniverse,
  type RankingTier,
} from '@pacelog/shared';
import { env } from '../../config/env.js';
import { getSharedGeminiClient, generateGeminiWithFallback } from '../../config/gemini.js';
import { getValidGeminiModel } from '../insights/insight.service.js';

export interface ActiveSportCandidate {
  sportKey: string;
  displayName: string;
  isActive: boolean;
}

export interface BossInjuryContextItem {
  region: string;
  side?: string;
  severity: number;
  status: string;
}

export interface BossCalibrationSessionItem {
  id: string;
  sportKey: string;
  startedAt: Date;
  durationSeconds: number;
  rpe: number;
  sessionalLoad?: number;
  load?: { srpe?: number };
  metrics?: Record<string, any>;
}

export interface CalibratedConditionOption {
  id: string;
  type: BossConditionType;
  sportSlug: string;
  sportName: string;
  mode: BossConditionMode;
  unit: string;
  baselineValue: number;
  minAllowedTarget: number;
  maxAllowedTarget: number;
  recommendedTarget: number;
  minRpe?: number;
  minDistanceKm?: number;
  defaultLabel: (target: number) => string;
}

/**
 * 1. Sorteio Aleatório Estrito nas Atividades Ativas com:
 *    - Exclusão de esportes inativos
 *    - Filtro pré-sorteio contra lesões graves (severidade >= 7/10)
 *    - Cooldown rígido de 2 bosses (rotatividade): uma modalidade sorteada não pode
 *      voltar nem no próximo boss nem no próximo do próximo quando houver 3+ modalidades elegíveis;
 *      com 2 modalidades elegíveis, evita repetir a imediatamente anterior (alternância limpa).
 */
export function drawActiveSportsForBoss(params: {
  userSports: readonly ActiveSportCandidate[];
  injuries?: readonly BossInjuryContextItem[];
  lastDrawnSports?: readonly string[];
  recentBossSportsHistory?: readonly (readonly string[])[];
  count: number;
  rng?: () => number;
}): {
  drawn: ActiveSportCandidate[];
  hadSevereFallback: boolean;
} {
  const {
    userSports,
    injuries = [],
    lastDrawnSports = [],
    recentBossSportsHistory,
    count,
    rng = Math.random,
  } = params;
  const activeOnly = userSports.filter((s) => s.isActive);

  if (activeOnly.length === 0) {
    return {
      drawn: [{ sportKey: 'running', displayName: 'Corrida', isActive: true }],
      hadSevereFallback: false,
    };
  }

  const severeRegions = injuries
    .filter((inj) => (inj.status === 'active' || inj.status === 'recovering') && inj.severity >= 7)
    .map((inj) => inj.region);

  const safeCandidates = activeOnly.filter(
    (s) => !doesSportConflictWithSevereInjury(s.sportKey, severeRegions)
  );

  // Se todas as atividades ativas tiverem conflito severo, mantém as ativas mas sinaliza fallback seguro
  const hadSevereFallback = safeCandidates.length === 0 && severeRegions.length > 0;
  const pool = [...(safeCandidates.length > 0 ? safeCandidates : activeOnly)];

  const targetCount = Math.max(1, Math.min(count, pool.length));
  const normalizedHistory: readonly (readonly string[])[] =
    recentBossSportsHistory && recentBossSportsHistory.length > 0
      ? recentBossSportsHistory
      : lastDrawnSports.length > 0
        ? [lastDrawnSports]
        : [];

  const lastBossSet = new Set(normalizedHistory[0] ?? []);
  const penultimateBossSet = new Set(normalizedHistory[1] ?? []);
  const lastTwoBossesSet = new Set([...lastBossSet, ...penultimateBossSet]);
  const selected: ActiveSportCandidate[] = [];

  while (selected.length < targetCount && pool.length > 0) {
    // 1. Prioridade máxima: modalidades fora dos últimos 2 bosses (cooldown de 2 níveis)
    const outsideLastTwo = pool.filter((item) => !lastTwoBossesSet.has(item.sportKey));
    // 2. Fallback suave (ex.: usuário com apenas 2 esportes ativos): fora pelo menos do último boss
    const outsideLastOne = pool.filter((item) => !lastBossSet.has(item.sportKey));

    const eligibleTier =
      outsideLastTwo.length > 0
        ? outsideLastTwo
        : outsideLastOne.length > 0
          ? outsideLastOne
          : pool;

    const pickedIdx = Math.min(
      eligibleTier.length - 1,
      Math.max(0, Math.floor(rng() * eligibleTier.length))
    );
    const chosen = eligibleTier[pickedIdx];
    selected.push(chosen);

    const poolIdx = pool.findIndex((p) => p.sportKey === chosen.sportKey);
    if (poolIdx !== -1) {
      pool.splice(poolIdx, 1);
    }
  }

  return { drawn: selected, hadSevereFallback };
}

function extractSessionSrpe(s: BossCalibrationSessionItem): number {
  const fromLoad = Number(s.load?.srpe ?? s.sessionalLoad ?? 0);
  if (fromLoad > 0) return fromLoad;
  return Math.round((Math.max(60, s.durationSeconds) / 60) * (s.rpe || 6));
}

function avgPositive(values: number[]): number | null {
  const valid = values.filter((v) => Number.isFinite(v) && v > 0);
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

function computeOverloadBounds(params: {
  baseline: number;
  profile: BossDifficultyProfile;
  mode: BossConditionMode;
  sessionsFactor?: number;
  roundStep?: number;
  minFloor?: number;
}): { minAllowedTarget: number; maxAllowedTarget: number; recommendedTarget: number } {
  const {
    baseline,
    profile,
    mode,
    sessionsFactor = 1,
    roundStep = 1,
    minFloor = 1,
  } = params;

  // Trava fisiológica obrigatória: sessão única NUNCA excede +20% sobre a baseline
  const minMult =
    mode === 'single_session'
      ? Math.min(profile.overloadMinMultiplier, SINGLE_SESSION_OVERLOAD_CAP)
      : profile.overloadMinMultiplier;
  const maxMult =
    mode === 'single_session'
      ? Math.min(profile.overloadMaxMultiplier, SINGLE_SESSION_OVERLOAD_CAP)
      : profile.overloadMaxMultiplier;

  const snap = (val: number) => {
    const snapped = Math.round(val / roundStep) * roundStep;
    return Number(Math.max(minFloor, snapped).toFixed(roundStep < 1 ? 1 : 0));
  };

  const rawMin = baseline * sessionsFactor * minMult;
  const rawMax = baseline * sessionsFactor * maxMult;
  const minAllowedTarget = snap(rawMin);
  const maxAllowedTarget = Math.max(minAllowedTarget, snap(rawMax));
  const recommendedTarget = snap((minAllowedTarget + maxAllowedTarget) / 2);

  return { minAllowedTarget, maxAllowedTarget, recommendedTarget };
}

/**
 * 2. Monta o Cardápio Fechado de Condições Verificáveis para uma modalidade sorteada,
 *    calibrado sobre a baseline dos últimos 30 dias (ou baseline segura se 0 sessões).
 */
export function buildSportConditionOptions(params: {
  sport: ActiveSportCandidate;
  sessions: readonly BossCalibrationSessionItem[];
  profile: BossDifficultyProfile;
  hadSevereFallback?: boolean;
  referenceDate?: Date;
}): CalibratedConditionOption[] {
  const {
    sport,
    sessions,
    profile,
    hadSevereFallback = false,
    referenceDate = new Date(),
  } = params;

  const thirtyDaysAgoMs = referenceDate.getTime() - 30 * 24 * 60 * 60 * 1000;
  const recentSportSessions = sessions.filter(
    (s) => s.sportKey === sport.sportKey && s.startedAt.getTime() >= thirtyDaysAgoMs
  );
  const fallbackSportSessions =
    recentSportSessions.length > 0
      ? recentSportSessions
      : sessions.filter((s) => s.sportKey === sport.sportKey).slice(-8);

  const zeroBase = getSafeZeroSessionBaseline(profile.era);
  const useAccumulatedPrimary = profile.era >= 3 && profile.windowDays !== null;
  const accumSessionsCount = profile.era >= 5 ? 3 : 2;
  const effectiveMinRpe = hadSevereFallback ? Math.min(profile.minRpeGate, 7) : profile.minRpeGate;
  const windowLabel = profile.windowDays ? `em até ${profile.windowDays} dias` : '';
  const options: CalibratedConditionOption[] = [];

  if (hadSevereFallback) {
    // Modo seguro anti-lesão: apenas duração controlada sem pico de intensidade
    const baseDur =
      avgPositive(fallbackSportSessions.map((s) => s.durationSeconds / 60)) ??
      zeroBase.durationMinutes;
    const bounds = computeOverloadBounds({
      baseline: baseDur,
      profile: { ...profile, overloadMinMultiplier: 1.0, overloadMaxMultiplier: 1.08 },
      mode: 'single_session',
      roundStep: 5,
      minFloor: 25,
    });
    options.push({
      id: `cond_${sport.sportKey}_safe_dur`,
      type: 'ANY_SPORT_DURATION_RPE',
      sportSlug: sport.sportKey,
      sportName: sport.displayName,
      mode: 'single_session',
      unit: 'min',
      baselineValue: baseDur,
      ...bounds,
      minRpe: 6,
      defaultLabel: (t) =>
        `Concluir 1 sessão controlada de ${sport.displayName} com >= ${t} min (execução protegida, RPE >= 6)`,
    });
    return options;
  }

  switch (sport.sportKey) {
    case 'strength': {
      const baseVol =
        avgPositive(fallbackSportSessions.map((s) => Number(s.metrics?.totalVolumeKg ?? 0))) ??
        zeroBase.strengthVolumeKg;
      const baseDensity =
        avgPositive(
          fallbackSportSessions.map((s) => {
            const vol = Number(s.metrics?.totalVolumeKg ?? 0);
            const mins = Math.max(10, s.durationSeconds / 60);
            return vol > 0 ? vol / mins : 0;
          })
        ) ?? zeroBase.strengthDensityKgMin;
      const baseSets =
        avgPositive(
          fallbackSportSessions.map((s) =>
            Number(s.metrics?.completedSets ?? s.metrics?.totalSets ?? 0)
          )
        ) ?? zeroBase.strengthValidSets;

      if (useAccumulatedPrimary) {
        const accBounds = computeOverloadBounds({
          baseline: baseVol,
          profile,
          mode: 'accumulated',
          sessionsFactor: accumSessionsCount,
          roundStep: 50,
          minFloor: 1500,
        });
        options.push({
          id: `cond_strength_acc_vol`,
          type: 'STRENGTH_ACCUMULATED_VOLUME_KG',
          sportSlug: 'strength',
          sportName: sport.displayName,
          mode: 'accumulated',
          unit: 'kg',
          baselineValue: baseVol,
          ...accBounds,
          minRpe: effectiveMinRpe,
          defaultLabel: (t) =>
            `Acumular >= ${t.toLocaleString('pt-BR')} kg em ${sport.displayName} ${windowLabel} (sessões com RPE >= ${effectiveMinRpe})`,
        });
      } else {
        const singleBounds = computeOverloadBounds({
          baseline: baseVol,
          profile,
          mode: 'single_session',
          roundStep: 50,
          minFloor: 1000,
        });
        options.push({
          id: `cond_strength_vol`,
          type: 'STRENGTH_SESSION_VOLUME_KG',
          sportSlug: 'strength',
          sportName: sport.displayName,
          mode: 'single_session',
          unit: 'kg',
          baselineValue: baseVol,
          ...singleBounds,
          minRpe: effectiveMinRpe,
          defaultLabel: (t) =>
            `Concluir 1 sessão de ${sport.displayName} com volume >= ${t.toLocaleString('pt-BR')} kg e RPE >= ${effectiveMinRpe}`,
        });
      }

      const densityBounds = computeOverloadBounds({
        baseline: baseDensity,
        profile,
        mode: 'single_session',
        roundStep: 1,
        minFloor: 30,
      });
      options.push({
        id: `cond_strength_density`,
        type: 'STRENGTH_DENSITY_KG_MIN',
        sportSlug: 'strength',
        sportName: sport.displayName,
        mode: 'single_session',
        unit: 'kg/min',
        baselineValue: baseDensity,
        ...densityBounds,
        minRpe: effectiveMinRpe,
        defaultLabel: (t) =>
          `Atingir densidade >= ${t} kg/min em 1 sessão de ${sport.displayName} (RPE >= ${effectiveMinRpe})`,
      });

      const setsBounds = computeOverloadBounds({
        baseline: baseSets,
        profile,
        mode: useAccumulatedPrimary ? 'accumulated' : 'single_session',
        sessionsFactor: useAccumulatedPrimary ? accumSessionsCount : 1,
        roundStep: 1,
        minFloor: 10,
      });
      options.push({
        id: `cond_strength_sets`,
        type: 'STRENGTH_VALID_SETS_COUNT',
        sportSlug: 'strength',
        sportName: sport.displayName,
        mode: useAccumulatedPrimary ? 'accumulated' : 'single_session',
        unit: 'séries',
        baselineValue: baseSets,
        ...setsBounds,
        minRpe: effectiveMinRpe,
        defaultLabel: (t) =>
          useAccumulatedPrimary
            ? `Fechar >= ${t} séries válidas em ${sport.displayName} ${windowLabel}`
            : `Fechar >= ${t} séries válidas em 1 sessão de ${sport.displayName}`,
      });
      break;
    }

    case 'boxing': {
      const baseRounds =
        avgPositive(
          fallbackSportSessions.map((s) =>
            Number(s.metrics?.roundsCount ?? s.metrics?.rounds ?? 0)
          )
        ) ?? zeroBase.boxingRounds;

      if (useAccumulatedPrimary) {
        const accBounds = computeOverloadBounds({
          baseline: baseRounds,
          profile,
          mode: 'accumulated',
          sessionsFactor: accumSessionsCount,
          roundStep: 1,
          minFloor: 16,
        });
        options.push({
          id: `cond_boxing_acc_rounds`,
          type: 'BOXING_ROUNDS_ACCUMULATED',
          sportSlug: 'boxing',
          sportName: sport.displayName,
          mode: 'accumulated',
          unit: 'rounds',
          baselineValue: baseRounds,
          ...accBounds,
          minRpe: effectiveMinRpe,
          defaultLabel: (t) =>
            `Acumular >= ${t} rounds de ${sport.displayName} ${windowLabel} mantendo RPE >= ${effectiveMinRpe}`,
        });
      } else {
        const singleBounds = computeOverloadBounds({
          baseline: baseRounds,
          profile,
          mode: 'single_session',
          roundStep: 1,
          minFloor: 8,
        });
        options.push({
          id: `cond_boxing_rounds`,
          type: 'BOXING_ROUNDS_SINGLE_SESSION',
          sportSlug: 'boxing',
          sportName: sport.displayName,
          mode: 'single_session',
          unit: 'rounds',
          baselineValue: baseRounds,
          ...singleBounds,
          minRpe: effectiveMinRpe,
          defaultLabel: (t) =>
            `Fechar 1 sessão de ${sport.displayName} com >= ${t} rounds e RPE >= ${effectiveMinRpe}`,
        });
      }
      break;
    }

    case 'jiujitsu': {
      const baseDur =
        avgPositive(fallbackSportSessions.map((s) => s.durationSeconds / 60)) ??
        zeroBase.jiujitsuDurationMin;
      const bounds = computeOverloadBounds({
        baseline: baseDur,
        profile,
        mode: useAccumulatedPrimary ? 'accumulated' : 'single_session',
        sessionsFactor: useAccumulatedPrimary ? accumSessionsCount : 1,
        roundStep: 5,
        minFloor: 45,
      });
      options.push({
        id: `cond_bjj_dur`,
        type: 'JIUJITSU_ROLLS_OR_DURATION',
        sportSlug: 'jiujitsu',
        sportName: sport.displayName,
        mode: useAccumulatedPrimary ? 'accumulated' : 'single_session',
        unit: 'min',
        baselineValue: baseDur,
        ...bounds,
        minRpe: effectiveMinRpe,
        defaultLabel: (t) =>
          useAccumulatedPrimary
            ? `Acumular >= ${t} min de ${sport.displayName} ${windowLabel} com RPE >= ${effectiveMinRpe}`
            : `Concluir 1 sessão de ${sport.displayName} com >= ${t} min e RPE >= ${effectiveMinRpe}`,
      });
      break;
    }

    case 'running': {
      const baseKm =
        avgPositive(
          fallbackSportSessions.map((s) => {
            const km = Number(s.metrics?.distanceKm ?? 0);
            if (km > 0) return km;
            const m = Number(s.metrics?.distanceMeters ?? 0);
            return m > 0 ? m / 1000 : 0;
          })
        ) ?? zeroBase.runningDistanceKm;

      const distBounds = computeOverloadBounds({
        baseline: baseKm,
        profile,
        mode: useAccumulatedPrimary ? 'accumulated' : 'single_session',
        sessionsFactor: useAccumulatedPrimary ? accumSessionsCount : 1,
        roundStep: 0.5,
        minFloor: 3,
      });
      options.push({
        id: `cond_run_dist`,
        type: 'RUNNING_DISTANCE_KM',
        sportSlug: 'running',
        sportName: sport.displayName,
        mode: useAccumulatedPrimary ? 'accumulated' : 'single_session',
        unit: 'km',
        baselineValue: baseKm,
        ...distBounds,
        minRpe: effectiveMinRpe,
        defaultLabel: (t) =>
          useAccumulatedPrimary
            ? `Acumular >= ${t} km de ${sport.displayName} ${windowLabel} (RPE >= ${effectiveMinRpe})`
            : `Concluir 1 sessão de ${sport.displayName} com >= ${t} km e RPE >= ${effectiveMinRpe}`,
      });

      const basePace =
        avgPositive(fallbackSportSessions.map((s) => Number(s.metrics?.paceSecondsPerKm ?? 0))) ??
        zeroBase.runningPaceSecPerKm;
      const targetPaceMax = Math.max(180, Math.round(basePace * 0.97));
      const targetPaceMin = Math.max(175, Math.round(basePace * 0.93));
      const recPace = Math.round((targetPaceMin + targetPaceMax) / 2);
      const minDist = Number(Math.max(3, baseKm * 0.85).toFixed(1));
      const fmtPace = (sec: number) =>
        `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}/km`;

      options.push({
        id: `cond_run_pace`,
        type: 'RUNNING_PACE_UNDER',
        sportSlug: 'running',
        sportName: sport.displayName,
        mode: 'pace_under',
        unit: 's/km',
        baselineValue: basePace,
        minAllowedTarget: targetPaceMin,
        maxAllowedTarget: Math.max(targetPaceMin, targetPaceMax),
        recommendedTarget: recPace,
        minDistanceKm: minDist,
        defaultLabel: (t) =>
          `Sustentar pace médio <= ${fmtPace(t)} em corrida de pelo menos ${minDist} km`,
      });
      break;
    }

    case 'cycling': {
      const baseKm =
        avgPositive(
          fallbackSportSessions.map((s) => {
            const km = Number(s.metrics?.distanceKm ?? 0);
            if (km > 0) return km;
            const m = Number(s.metrics?.distanceMeters ?? 0);
            return m > 0 ? m / 1000 : 0;
          })
        ) ?? zeroBase.cyclingDistanceKm;

      const bounds = computeOverloadBounds({
        baseline: baseKm,
        profile,
        mode: useAccumulatedPrimary ? 'accumulated' : 'single_session',
        sessionsFactor: useAccumulatedPrimary ? accumSessionsCount : 1,
        roundStep: 1,
        minFloor: 12,
      });
      options.push({
        id: `cond_cyc_dist`,
        type: 'CYCLING_DISTANCE_OR_DURATION',
        sportSlug: 'cycling',
        sportName: sport.displayName,
        mode: useAccumulatedPrimary ? 'accumulated' : 'single_session',
        unit: 'km',
        baselineValue: baseKm,
        ...bounds,
        minRpe: effectiveMinRpe,
        defaultLabel: (t) =>
          useAccumulatedPrimary
            ? `Acumular >= ${t} km de ${sport.displayName} ${windowLabel} (RPE >= ${effectiveMinRpe})`
            : `Concluir 1 pedal de ${sport.displayName} com >= ${t} km e RPE >= ${effectiveMinRpe}`,
      });
      break;
    }

    case 'swimming': {
      const baseMeters =
        avgPositive(
          fallbackSportSessions.map((s) =>
            Number(s.metrics?.totalDistanceMeters ?? s.metrics?.distanceMeters ?? 0)
          )
        ) ?? zeroBase.swimmingDistanceM;

      const bounds = computeOverloadBounds({
        baseline: baseMeters,
        profile,
        mode: useAccumulatedPrimary ? 'accumulated' : 'single_session',
        sessionsFactor: useAccumulatedPrimary ? accumSessionsCount : 1,
        roundStep: 50,
        minFloor: 600,
      });
      options.push({
        id: `cond_swim_dist`,
        type: 'SWIMMING_DISTANCE_M',
        sportSlug: 'swimming',
        sportName: sport.displayName,
        mode: useAccumulatedPrimary ? 'accumulated' : 'single_session',
        unit: 'm',
        baselineValue: baseMeters,
        ...bounds,
        minRpe: effectiveMinRpe,
        defaultLabel: (t) =>
          useAccumulatedPrimary
            ? `Nadar >= ${t.toLocaleString('pt-BR')} m acumulados ${windowLabel} (RPE >= ${effectiveMinRpe})`
            : `Concluir 1 sessão de ${sport.displayName} com >= ${t.toLocaleString('pt-BR')} m e RPE >= ${effectiveMinRpe}`,
      });
      break;
    }

    case 'fitdance': {
      const baseDur =
        avgPositive(fallbackSportSessions.map((s) => s.durationSeconds / 60)) ??
        zeroBase.fitdanceDurationMin;
      const bounds = computeOverloadBounds({
        baseline: baseDur,
        profile,
        mode: useAccumulatedPrimary ? 'accumulated' : 'single_session',
        sessionsFactor: useAccumulatedPrimary ? accumSessionsCount : 1,
        roundStep: 5,
        minFloor: 40,
      });
      options.push({
        id: `cond_fitdance_dur`,
        type: 'FITDANCE_DURATION_OR_SONGS',
        sportSlug: 'fitdance',
        sportName: sport.displayName,
        mode: useAccumulatedPrimary ? 'accumulated' : 'single_session',
        unit: 'min',
        baselineValue: baseDur,
        ...bounds,
        minRpe: effectiveMinRpe,
        defaultLabel: (t) =>
          useAccumulatedPrimary
            ? `Acumular >= ${t} min de ${sport.displayName} ${windowLabel} com RPE >= ${effectiveMinRpe}`
            : `Concluir 1 aula de ${sport.displayName} com >= ${t} min e RPE >= ${effectiveMinRpe}`,
      });
      break;
    }

    default:
      break;
  }

  // Condições universais sempre disponíveis (cobre Futebol, Futevôlei, esportes customizados e fases secundárias)
  const baseSrpe =
    avgPositive(fallbackSportSessions.map(extractSessionSrpe)) ?? zeroBase.srpeLoadAu;
  const srpeBounds = computeOverloadBounds({
    baseline: baseSrpe,
    profile,
    mode: useAccumulatedPrimary ? 'accumulated' : 'single_session',
    sessionsFactor: useAccumulatedPrimary ? accumSessionsCount : 1,
    roundStep: 10,
    minFloor: 240,
  });
  options.push({
    id: `cond_${sport.sportKey}_srpe`,
    type: 'ANY_SPORT_SRPE_LOAD_AU',
    sportSlug: sport.sportKey,
    sportName: sport.displayName,
    mode: useAccumulatedPrimary ? 'accumulated' : 'single_session',
    unit: 'AU',
    baselineValue: baseSrpe,
    ...srpeBounds,
    minRpe: effectiveMinRpe,
    defaultLabel: (t) =>
      useAccumulatedPrimary
        ? `Acumular carga >= ${t} AU em ${sport.displayName} ${windowLabel} (RPE >= ${effectiveMinRpe})`
        : `Atingir carga >= ${t} AU em 1 sessão de ${sport.displayName} (RPE >= ${effectiveMinRpe})`,
  });

  if (options.length === 1) {
    const baseDur =
      avgPositive(fallbackSportSessions.map((s) => s.durationSeconds / 60)) ??
      zeroBase.durationMinutes;
    const durBounds = computeOverloadBounds({
      baseline: baseDur,
      profile,
      mode: 'single_session',
      roundStep: 5,
      minFloor: 35,
    });
    options.push({
      id: `cond_${sport.sportKey}_dur_rpe`,
      type: 'ANY_SPORT_DURATION_RPE',
      sportSlug: sport.sportKey,
      sportName: sport.displayName,
      mode: 'single_session',
      unit: 'min',
      baselineValue: baseDur,
      ...durBounds,
      minRpe: effectiveMinRpe,
      defaultLabel: (t) =>
        `Concluir 1 sessão de ${sport.displayName} com >= ${t} min e RPE >= ${effectiveMinRpe}`,
    });
  }

  if (profile.windowDays !== null) {
    const reqSessions = profile.era >= 5 ? 3 : 2;
    options.push({
      id: `cond_${sport.sportKey}_freq`,
      type: 'SPORT_SESSIONS_IN_WINDOW',
      sportSlug: sport.sportKey,
      sportName: sport.displayName,
      mode: 'sessions_count',
      unit: 'sessões',
      baselineValue: reqSessions,
      minAllowedTarget: reqSessions,
      maxAllowedTarget: reqSessions,
      recommendedTarget: reqSessions,
      minRpe: effectiveMinRpe,
      defaultLabel: (t) =>
        `Fechar ${t} sessões válidas de ${sport.displayName} ${windowLabel} (RPE >= ${effectiveMinRpe})`,
    });
  }

  return options;
}

export function buildModerateInjuryTacticalNote(
  injuries: readonly BossInjuryContextItem[],
  drawnSportNames: readonly string[]
): string | null {
  const moderate = injuries.filter(
    (inj) =>
      (inj.status === 'active' || inj.status === 'recovering') &&
      inj.severity >= 3 &&
      inj.severity <= 6
  );
  if (moderate.length === 0) return null;
  const top = moderate[0];
  return `Com desconforto ativo em ${top.region} (${top.severity}/10), aqueça bem a articulação e priorize execução técnica limpa em ${drawnSportNames.join(' e ')} sem forçar amplitude dolorosa.`;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function optionToConditionDTO(
  opt: CalibratedConditionOption,
  overrideTarget?: number,
  overrideLabel?: string
): BossConditionDTO {
  const clampedTarget =
    overrideTarget !== undefined
      ? clamp(overrideTarget, opt.minAllowedTarget, opt.maxAllowedTarget)
      : opt.recommendedTarget;

  return {
    id: opt.id,
    type: opt.type,
    sportSlug: opt.sportSlug,
    sportName: opt.sportName,
    label: overrideLabel?.trim() || opt.defaultLabel(clampedTarget),
    targetValue: clampedTarget,
    currentValue: 0,
    progressPercent: 0,
    completed: false,
    ...(opt.minRpe !== undefined ? { minRpe: opt.minRpe } : {}),
    ...(opt.minDistanceKm !== undefined ? { minDistanceKm: opt.minDistanceKm } : {}),
    unit: opt.unit,
    mode: opt.mode,
    minAllowedTarget: opt.minAllowedTarget,
    maxAllowedTarget: opt.maxAllowedTarget,
  };
}

export class BossAISpawnUnavailableError extends Error {
  public readonly reason: string;

  constructor(reason: string, message?: string) {
    super(message || 'Guardião aguardando invocação pela IA.');
    this.name = 'BossAISpawnUnavailableError';
    this.reason = reason;
  }
}

export interface BossRankingContextInput {
  athleteClassName?: string | null;
  athleteClassTagline?: string | null;
  pillarsSummary?: {
    consistencyPoints: number;
    volumePoints: number;
    progressionPoints: number;
    talentPoints?: number;
  };
  sportSubRanks?: readonly {
    sportSlug: string;
    sportName: string;
    level: number;
    title: string;
    sessionsCount: number;
  }[];
}

export interface GeneratedBossSpec {
  id: string;
  sourceTierLevel: number;
  sourceTierTitle: string;
  sourceUniverse: RankingTier['universe'];
  lockedLevel: number;
  targetLevel: number;
  targetTierTitle: string;
  universe: RankingTier['universe'];
  accentColor: string;
  era: 1 | 2 | 3 | 4 | 5;
  difficultyTier: BossDifficultyProfile['tier'];
  difficultyBadge: string;
  isEraMilestone: boolean;
  bossName: string;
  bossTitle: string;
  drawnSports: string[];
  drawnSportNames: string[];
  lore: string;
  tacticalTip: string;
  gateMinPoints: number;
  windowDays: number | null;
  conditions: BossConditionDTO[];
}

/**
 * 3. Invoca o Guardião de Patamar 100% pela IA (Gemini), personalizado pelo patamar ATUAL (`lockedTier`),
 *    com guardrail rígido pós-IA, 1 retry corretivo automático em falha de JSON/Zod
 *    e ZERO fallback determinístico (lança `BossAISpawnUnavailableError` para estado `PENDING_SPAWN`).
 */
export async function generateBossGateChallenge(params: {
  lockedTier: RankingTier;
  targetTier: RankingTier;
  maxLadderLevel?: number;
  userSports: readonly ActiveSportCandidate[];
  sessions: readonly BossCalibrationSessionItem[];
  injuries?: readonly BossInjuryContextItem[];
  lastDrawnSports?: readonly string[];
  recentBossSportsHistory?: readonly (readonly string[])[];
  rankingContext?: BossRankingContextInput;
  rng?: () => number;
  aiClientOverride?: GoogleGenAI | null;
  allowAI?: boolean;
}): Promise<GeneratedBossSpec> {
  const {
    lockedTier,
    targetTier,
    maxLadderLevel = BASE_RANKING_MAX_LEVEL,
    userSports,
    sessions,
    injuries = [],
    lastDrawnSports = [],
    recentBossSportsHistory,
    rankingContext,
    rng = Math.random,
    aiClientOverride,
    allowAI = env.NODE_ENV !== 'test',
  } = params;

  const profile = resolveBossDifficultyProfile(lockedTier.level, maxLadderLevel);
  const { drawn, hadSevereFallback } = drawActiveSportsForBoss({
    userSports,
    injuries,
    lastDrawnSports,
    recentBossSportsHistory,
    count: profile.sportsToDrawCount,
    rng,
  });

  const drawnSlugs = drawn.map((d) => d.sportKey);
  const drawnNames = drawn.map((d) => d.displayName);

  // Monta o cardápio fechado de condições verificáveis por esporte sorteado
  const optionsBySport = new Map<string, CalibratedConditionOption[]>();
  for (const sp of drawn) {
    optionsBySport.set(
      sp.sportKey,
      buildSportConditionOptions({
        sport: sp,
        sessions,
        profile,
        hadSevereFallback,
      })
    );
  }

  // Seleciona 1 a 3 condições calibradas conforme a Era atual / Virada de Era
  const selectedOptions: CalibratedConditionOption[] = [];
  for (const sp of drawn) {
    const opts = optionsBySport.get(sp.sportKey) ?? [];
    if (opts[0]) selectedOptions.push(opts[0]);
  }
  if (selectedOptions.length < profile.conditionsCount) {
    for (const sp of drawn) {
      const opts = optionsBySport.get(sp.sportKey) ?? [];
      for (let i = 1; i < opts.length && selectedOptions.length < profile.conditionsCount; i++) {
        if (!selectedOptions.some((o) => o.id === opts[i].id)) {
          selectedOptions.push(opts[i]);
        }
      }
    }
  }

  const aiClient = aiClientOverride !== undefined ? aiClientOverride : getSharedGeminiClient();
  if (!aiClient || (!allowAI && aiClientOverride === undefined)) {
    throw new BossAISpawnUnavailableError(
      'AI_UNAVAILABLE',
      'Guardião aguardando invocação pela IA.'
    );
  }

  const allowedMenuJson = selectedOptions.map((opt) => ({
    id: opt.id,
    type: opt.type,
    sportSlug: opt.sportSlug,
    sportName: opt.sportName,
    mode: opt.mode,
    unit: opt.unit,
    minAllowedTarget: opt.minAllowedTarget,
    maxAllowedTarget: opt.maxAllowedTarget,
    minRpe: opt.minRpe,
    minDistanceKm: opt.minDistanceKm,
  }));

  const moderateInjuriesSummary = injuries
    .filter((i) => i.status === 'active' || i.status === 'recovering')
    .map((i) => `${i.region} (${i.severity}/10)`)
    .join(', ');

  const drawnSubRanksSummary = (rankingContext?.sportSubRanks ?? [])
    .filter((sr) => drawnSlugs.includes(sr.sportSlug))
    .map((sr) => `${sr.sportName}: Nv. ${sr.level} (${sr.title}, ${sr.sessionsCount} sessões)`)
    .join('; ');

  const pillarsLine = rankingContext?.pillarsSummary
    ? `Consistência=${rankingContext.pillarsSummary.consistencyPoints}pts, Carga=${rankingContext.pillarsSummary.volumePoints}pts, Evolução=${rankingContext.pillarsSummary.progressionPoints}pts${
        rankingContext.pillarsSummary.talentPoints
          ? `, Talentos=${rankingContext.pillarsSummary.talentPoints}pts`
          : ''
      }`
    : 'Não informado';

  const currentUniverseLabel = RANK_UNIVERSE_LABELS[lockedTier.universe] ?? lockedTier.universe;
  const injuryNote = buildModerateInjuryTacticalNote(injuries, drawnNames);

  const isAscensionChallenge = targetTier.level > maxLadderLevel;
  const basePrompt = `Você é o Mestre de Provas (Boss Designer) do app de telemetria esportiva PACELOG.
Crie um Guardião de Patamar personalizado A PARTIR DO PATAMAR ATUAL do atleta para testar se ele merece avançar do Nv. ${lockedTier.level} (${lockedTier.title}) para o Nv. ${targetTier.level} (${targetTier.title})${isAscensionChallenge ? ' em ASCENSÃO INFINITA CÓSMICA' : ''}.

OS 4 SINAIS DO RANKING ATUAL DO ATLETA:
1. Patamar & Universo Atual: Nv. ${lockedTier.level} • "${lockedTier.title}" • Universo: "${currentUniverseLabel}" (código: "${lockedTier.universe}"). A identidade, nome, estética e narrativa do Guardião DEVEM nascer deste universo atual!
2. Era & Dificuldade Atual: Era ${profile.era} • ${profile.badge}${profile.isEraMilestone ? ' (Guardião de Virada de Era!)' : ''}.
3. Classe / Build Atual: ${rankingContext?.athleteClassName || 'Atleta Polivalente'}${rankingContext?.athleteClassTagline ? ` — ${rankingContext.athleteClassTagline}` : ''}.
4. Pilares & Sub-rank dos Esportes Sorteados: Pilares [${pillarsLine}] | Sub-rank [${drawnSubRanksSummary || 'Estreia na modalidade'}].

REGRAS ESTRITAS:
- Atividades sorteadas obrigatórias: ${JSON.stringify(drawnSlugs)} (${drawnNames.join(', ')}). NUNCA use outra modalidade.
- Lesões/sensibilidades atuais: ${moderateInjuriesSummary || 'Nenhuma'}.${injuryNote ? ` Diretriz obrigatória de proteção: ${injuryNote}` : ''}
- Use EXATAMENTE as condições abaixo mantendo "type", "sportSlug", "mode" e "unit", escolhendo "targetValue" estritamente dentro de [minAllowedTarget, maxAllowedTarget], e mencione explicitamente no campo "label" qualquer requisito de "minRpe" (ex.: "RPE >= 7") ou "minDistanceKm" (ex.: "mín. 5 km") presente no menu:
${JSON.stringify(allowedMenuJson, null, 2)}

Retorne APENAS JSON válido no formato:
{
  "sourceTierLevel": ${lockedTier.level},
  "sourceUniverse": "${lockedTier.universe}",
  "bossName": "Nome épico curto do Guardião no universo ${currentUniverseLabel}",
  "bossTitle": "Provação de ${lockedTier.title} • Rumo a Nv. ${targetTier.level}",
  "difficultyBadge": "${profile.badge}",
  "drawnSports": ${JSON.stringify(drawnSlugs)},
  "lore": "1 a 2 frases épicas curtas conectando o universo ${currentUniverseLabel} e a classe do atleta",
  "tacticalTip": "Dica prática de execução, ritmo e proteção articular em português",
  "conditions": [
    {
      "id": "id_da_condicao",
      "type": "TIPO_DO_MENU",
      "sportSlug": "esporte_do_menu",
      "label": "Descrição clara e direta da meta em português",
      "targetValue": 10,
      "minRpe": 7,
      "unit": "unidade",
      "mode": "single_session"
    }
  ]
}`;

  const drawnSet = new Set(drawnSlugs);
  let lastValidationError: string | null = null;

  const bossChallengeResponseSchema = {
    type: 'object',
    properties: {
      sourceTierLevel: { type: 'integer' },
      sourceUniverse: { type: 'string', enum: [lockedTier.universe] },
      bossName: { type: 'string' },
      bossTitle: { type: 'string' },
      difficultyBadge: { type: 'string' },
      drawnSports: { type: 'array', items: { type: 'string', enum: drawnSlugs } },
      lore: { type: 'string' },
      tacticalTip: { type: 'string' },
      conditions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            type: { type: 'string', enum: Array.from(new Set(selectedOptions.map((o) => o.type))) },
            sportSlug: { type: 'string', enum: drawnSlugs },
            label: { type: 'string' },
            targetValue: { type: 'number' },
            minRpe: { type: 'number' },
            unit: { type: 'string' },
            mode: { type: 'string' },
          },
          required: ['id', 'type', 'sportSlug', 'label', 'targetValue', 'unit', 'mode'],
        },
      },
    },
    required: [
      'sourceTierLevel',
      'sourceUniverse',
      'bossName',
      'bossTitle',
      'drawnSports',
      'lore',
      'tacticalTip',
      'conditions',
    ],
  };

  // Até 2 tentativas na própria IA: tentativa 1 + 1 retry corretivo automático em falha de JSON/Zod
  for (let attempt = 1; attempt <= 2; attempt++) {
    const promptToSend =
      attempt === 1
        ? basePrompt
        : `${basePrompt}\n\nATENÇÃO — RETRY CORRETIVO: sua resposta anterior falhou na validação estrita com o erro: "${lastValidationError}". Corrija o JSON mantendo EXATAMENTE sourceTierLevel=${lockedTier.level}, sourceUniverse="${lockedTier.universe}", drawnSports=${JSON.stringify(drawnSlugs)} e condições apenas dos esportes sorteados.`;

    try {
      const { response } = await generateGeminiWithFallback(aiClient, {
        primaryModel: getValidGeminiModel(env.GEMINI_MODEL),
        contents: promptToSend,
        config: {
          responseMimeType: 'application/json',
          responseJsonSchema: bossChallengeResponseSchema,
          temperature: attempt === 1 ? 0.5 : 0.25,
        },
        timeoutMs: 22_000,
        fallbackTimeoutMs: 18_000,
        traceLabel: `BossGateGenerator(attempt=${attempt})`,
      });

      const rawText = (response?.text ?? '').trim();
      if (!rawText) {
        lastValidationError = 'Resposta vazia da IA.';
        continue;
      }

      const jsonMatch =
        rawText.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || rawText.match(/(\{[\s\S]*\})/);
      const parsedJson = JSON.parse(jsonMatch ? jsonMatch[1].trim() : rawText);
      const validated = AIBossGenerationResponseSchema.parse(parsedJson);

      if (validated.sourceTierLevel !== lockedTier.level) {
        lastValidationError = `sourceTierLevel esperado ${lockedTier.level}, recebido ${validated.sourceTierLevel}`;
        continue;
      }
      if (validated.sourceUniverse !== lockedTier.universe) {
        lastValidationError = `sourceUniverse esperado ${lockedTier.universe}, recebido ${validated.sourceUniverse}`;
        continue;
      }

      const invalidSportCond = validated.conditions.find((c) => !drawnSet.has(c.sportSlug));
      if (invalidSportCond) {
        lastValidationError = `Condição retornou esporte não sorteado: ${invalidSportCond.sportSlug}`;
        continue;
      }

      // Guardrail pós-IA: garante mapeamento nas condições permitidas + clamp numérico estrito
      const guardedConditions: BossConditionDTO[] = selectedOptions.map((opt) => {
        const aiMatch = validated.conditions.find(
          (c) => c.type === opt.type && c.sportSlug === opt.sportSlug && drawnSet.has(c.sportSlug)
        );
        if (!aiMatch) {
          return optionToConditionDTO(opt);
        }
        const clampedValue = clamp(aiMatch.targetValue, opt.minAllowedTarget, opt.maxAllowedTarget);
        const labelToUse =
          Math.abs(aiMatch.targetValue - clampedValue) > 0.01
            ? opt.defaultLabel(clampedValue)
            : aiMatch.label;
        return optionToConditionDTO(opt, clampedValue, labelToUse);
      });

      return {
        id: `boss_lv${lockedTier.level}_to_${targetTier.level}_${randomUUID().slice(0, 8)}`,
        sourceTierLevel: lockedTier.level,
        sourceTierTitle: lockedTier.title,
        sourceUniverse: lockedTier.universe,
        lockedLevel: lockedTier.level,
        targetLevel: targetTier.level,
        targetTierTitle: targetTier.title,
        universe: lockedTier.universe,
        accentColor: lockedTier.accentColor,
        era: profile.era,
        difficultyTier: profile.tier,
        difficultyBadge: profile.badge,
        isEraMilestone: profile.isEraMilestone,
        bossName: validated.bossName,
        bossTitle: validated.bossTitle,
        drawnSports: drawnSlugs,
        drawnSportNames: drawnNames,
        lore: validated.lore,
        tacticalTip: validated.tacticalTip,
        gateMinPoints: targetTier.minPoints,
        windowDays: profile.windowDays,
        conditions: guardedConditions,
      };
    } catch (err) {
      lastValidationError = err instanceof Error ? err.message : String(err);
      console.warn(`[BossGateGenerator] Attempt ${attempt} failed:`, lastValidationError);
    }
  }

  throw new BossAISpawnUnavailableError(
    lastValidationError || 'AI_GENERATION_FAILED',
    'Guardião aguardando invocação pela IA. Tente novamente em instantes.'
  );
}

export interface BossDefeatNarrativeSessionContext {
  id: string;
  sportKey: string;
  startedAt: Date | string;
  durationSeconds?: number;
  rpe?: number;
  sessionalLoad?: number;
  metrics?: Record<string, any>;
}

export interface GenerateBossDefeatNarrativeParams {
  athleteName?: string | null;
  boss: {
    bossName: string;
    bossTitle: string;
    lockedLevel: number;
    targetLevel: number;
    sourceTierTitle: string;
    targetTierTitle: string;
    universe: RankUniverse;
    difficultyBadge: string;
    lore?: string;
    drawnSportNames: string[];
    completedConditions?: DefeatedBossConditionSnapshot[];
  };
  decisiveSessions: readonly BossDefeatNarrativeSessionContext[];
  promoted: boolean;
  unlockedBankedXp: number;
  allowAI?: boolean;
  aiClientOverride?: GoogleGenAI | null;
}

function describeEffortIntensity(rpe?: number | null): string | null {
  if (typeof rpe !== 'number' || !Number.isFinite(rpe)) return null;
  if (rpe >= 9.5) return 'no limite absoluto da exaustão';
  if (rpe >= 8.5) return 'em intensidade brutal, quase sem ar';
  if (rpe >= 7.5) return 'em ritmo sufocante e implacável';
  if (rpe >= 6) return 'com controle firme e cadência pesada';
  return 'com sangue-frio e domínio técnico';
}

function summarizeSessionForNarrative(s: BossDefeatNarrativeSessionContext): Record<string, unknown> {
  const m = s.metrics ?? {};
  const durationMinutes = s.durationSeconds ? Math.round(s.durationSeconds / 60) : null;
  const distanceKm =
    typeof m.distanceKm === 'number' && m.distanceKm > 0
      ? Math.round(m.distanceKm * 100) / 100
      : typeof m.distanceMeters === 'number' && m.distanceMeters > 0
        ? Math.round((m.distanceMeters / 1000) * 100) / 100
        : null;
  const totalVolumeKg =
    typeof m.totalVolumeKg === 'number' && m.totalVolumeKg > 0
      ? Math.round(m.totalVolumeKg)
      : null;
  const completedSets =
    typeof m.completedSets === 'number' && m.completedSets > 0
      ? m.completedSets
      : typeof m.totalSets === 'number' && m.totalSets > 0
        ? m.totalSets
        : null;
  const roundsCount =
    typeof m.roundsCount === 'number' && m.roundsCount > 0 ? m.roundsCount : null;
  const techniques = Array.isArray(m.techniquesFocus)
    ? m.techniquesFocus.filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 4)
    : [];
  const effortMood = describeEffortIntensity(s.rpe);

  return {
    sportKey: s.sportKey,
    date: new Date(s.startedAt).toISOString().slice(0, 10),
    ...(durationMinutes != null ? { durationMinutes } : {}),
    ...(effortMood ? { effortMood } : {}),
    ...(totalVolumeKg != null ? { totalVolumeKg } : {}),
    ...(completedSets != null ? { completedSets } : {}),
    ...(distanceKm != null ? { distanceKm } : {}),
    ...(roundsCount != null ? { roundsCount } : {}),
    ...(techniques.length > 0 ? { techniques } : {}),
    ...(typeof m.courtType === 'string' && m.courtType ? { courtType: m.courtType } : {}),
    ...(typeof m.partnerName === 'string' && m.partnerName.trim()
      ? { partnerName: m.partnerName.trim() }
      : {}),
    ...(m.sparring === true ? { hadSparring: true } : {}),
  };
}

function buildDeterministicDefeatNarrative(
  params: GenerateBossDefeatNarrativeParams
): string {
  const { athleteName, boss, decisiveSessions, promoted } = params;
  const hero = athleteName?.trim() || 'O desafiante';
  const sportsLabel = boss.drawnSportNames.join(' e ');
  const totalMinutes = decisiveSessions.reduce(
    (sum, s) => sum + Math.round((s.durationSeconds ?? 0) / 60),
    0
  );
  const totalKg = decisiveSessions.reduce(
    (sum, s) => sum + (typeof s.metrics?.totalVolumeKg === 'number' ? Math.round(s.metrics.totalVolumeKg) : 0),
    0
  );

  const featDetail =
    totalKg > 0 && totalMinutes > 0
      ? `movimentando ${totalKg.toLocaleString('pt-BR')} kg ao longo de ${totalMinutes} minutos sem recuar um centímetro`
      : totalMinutes > 0
        ? `sustentando ${totalMinutes} minutos de pressão implacável em ${sportsLabel}`
        : `impondo um ritmo impossível de acompanhar em ${sportsLabel}`;

  const ending = promoted
    ? `Quando a poeira baixou, ${boss.bossName} já não tinha resposta — e ${hero} cruzou os portões rumo ao título de ${boss.targetTierTitle}.`
    : `Quando a poeira baixou, ${boss.bossName} cedeu a passagem — deixando o portão de ${boss.targetTierTitle} escancarado à frente de ${hero}.`;

  return `${boss.bossName} assumiu sua posição na provação de ${boss.sourceTierTitle}, impondo o peso do seu estilo em combate. ${hero} respondeu à altura ${featDetail}. ${ending}`;
}

/**
 * Gera via Gemini (com fallback determinístico seguro) uma crônica lendária, bem-escrita
 * e cinematográfica narrando como o atleta derrotou o Guardião do nível — sem jargão seco
 * de telemetria e integrando de forma orgânica os feitos reais das sessões decisivas.
 */
export async function generateBossDefeatNarrative(
  params: GenerateBossDefeatNarrativeParams
): Promise<{ narrative: string; modelUsed: string }> {
  const {
    athleteName,
    boss,
    decisiveSessions,
    promoted,
    allowAI = true,
    aiClientOverride,
  } = params;

  const fallbackNarrative = buildDeterministicDefeatNarrative(params);
  const aiClient = aiClientOverride !== undefined ? aiClientOverride : getSharedGeminiClient();

  if (!aiClient || (!allowAI && aiClientOverride === undefined)) {
    return { narrative: fallbackNarrative, modelUsed: 'deterministic-fallback' };
  }

  const universeLabel = RANK_UNIVERSE_LABELS[boss.universe] ?? boss.universe;
  const sessionPayloads = decisiveSessions.slice(0, 6).map(summarizeSessionForNarrative);
  const heroFirstName = athleteName?.trim().split(/\s+/)[0] || null;

  const prompt = `Você é um escritor talentoso de crônicas lendárias, com alma de narrador de anime clássico + cronista medieval bem-humorado e dramático (pense em uma mistura épica e espirituosa entre narrador de Cavaleiros do Zodíaco/Demon Slayer/Vikings e um bardo exageradamente reverente contando a lenda de um amigo).

Escreva uma CRÔNICA DA VITÓRIA inesquecível, vívida e envolvente (1 parágrafo de 4 a 5 frases, entre 380 e 720 caracteres) narrando a cena de como ${heroFirstName ? heroFirstName : 'o atleta'} derrotou o Guardião abaixo.

DIRETRIZES DE ESTILO (OBRIGATÓRIAS):
1. CONTE UMA CENA DE VERDADE com começo, virada e desfecho memorável:
   - Comece retratando a essência, a personalidade e o estilo de combate próprios de "${boss.bossName}" no universo "${universeLabel}" (respeitando fielmente quem esse personagem realmente é — seja disciplinado, resiliente, honrado, silencioso, vaidoso ou feroz — sem forçar arrogância nem "subestimar o desafiante" se isso não combinar com ele).
   - Transforme o esporte real (${boss.drawnSportNames.join(', ')}) e os feitos concretos das sessões em uma batalha épica e divertida de imaginar — ex.: o Guardião usando sua técnica ou postura característica e sendo superado pelo ritmo, peso movido, tempo de batalha ou fundamentos reais do treino.
   - Feche com uma frase de impacto selando a queda do Guardião e a passagem para "${boss.targetTierTitle}".
2. ${heroFirstName ? `Narre em 3ª pessoa épica chamando o herói de "${heroFirstName}" (pode dar um toque lendário de cronista sem ficar cafona).` : 'Narre em 3ª pessoa épica ("o desafiante") ou 2ª pessoa envolvente.'}
3. USE DADOS REAIS DE FORMA ORGÂNICA E NUNCA INVENTE NÚMEROS:
   - Se houver carga (ex.: 6.290 kg), duração (ex.: 60 ou 85 minutos), distância, rounds, fundamentos praticados ou dupla, encaixe 1 ou 2 desses fatos naturalmente na narrativa (ex.: "mais de seis toneladas de ferro", "uma hora inteira de areia voando").
   - Se algum dado não existir no JSON abaixo, NÃO invente.
4. PALAVRAS E CLICHÊS ESTRITAMENTE PROIBIDOS (NUNCA escreva nada disso):
   - PROIBIDO citar siglas/jargão de app: "sRPE", "AU", "Au", "RPE", "HP", "XP", "telemetria", "zerou o HP", "ascendeu seu patamar", "Nv.", "nível".
   - PROIBIDO clichês robóticos: "desferiu o golpe definitivo", "pura intensidade", "pura precisão", "volume total de", "Sob o cosmo implacável de", "Você enfrentou a Provação de".
5. Português do Brasil fluente, criativo, gostoso de ler em voz alta e digno de virar print para mandar pros amigos.

FATOS DA BATALHA:
- Herói: ${heroFirstName ?? 'O Desafiante'}
- Guardião derrotado: ${boss.bossName} (${boss.bossTitle})
- Universo do Guardião: ${universeLabel}
- Lore do Guardião: ${boss.lore || 'Guardião da passagem de patamar'}
- Patamar superado → Novo título: ${boss.sourceTierTitle} → ${boss.targetTierTitle}
- Modalidade(s) da batalha: ${boss.drawnSportNames.join(', ')}
- Desfecho: ${promoted ? `Guardião derrotado e título "${boss.targetTierTitle}" conquistado` : `Guardião derrotado e portão rumo a "${boss.targetTierTitle}" escancarado`}
- Condições cumpridas: ${JSON.stringify(boss.completedConditions ?? [])}
- Detalhes reais das sessões decisivas: ${JSON.stringify(sessionPayloads)}

Retorne APENAS JSON válido no formato:
{
  "narrative": "Texto da crônica aqui"
}`;

  try {
    const { response, modelUsed } = await generateGeminiWithFallback(aiClient, {
      primaryModel: getValidGeminiModel(env.GEMINI_MODEL),
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: 'object',
          properties: { narrative: { type: 'string' } },
          required: ['narrative'],
        },
        temperature: 0.92,
      },
      timeoutMs: 22_000,
      fallbackTimeoutMs: 18_000,
      traceLabel: `BossDefeatNarrative(lv${boss.lockedLevel}_to_${boss.targetLevel})`,
    });

    const rawText = (response?.text ?? '').trim();
    if (rawText) {
      const jsonMatch =
        rawText.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || rawText.match(/(\{[\s\S]*\})/);
      const parsed = JSON.parse(jsonMatch ? jsonMatch[1].trim() : rawText);
      const validated = AIBossDefeatNarrativeResponseSchema.parse(parsed);
      return {
        narrative: validated.narrative,
        modelUsed: formatAiModelLabel(modelUsed),
      };
    }
  } catch (err) {
    console.warn(
      '[BossGateGenerator] Defeat narrative AI generation failed, using deterministic fallback:',
      err instanceof Error ? err.message : String(err)
    );
  }

  return { narrative: fallbackNarrative, modelUsed: 'deterministic-fallback' };
}
