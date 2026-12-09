import { randomUUID } from 'crypto';
import type { GoogleGenAI } from '@google/genai';
import {
  AIBossGenerationResponseSchema,
  RANK_UNIVERSE_LABELS,
  SINGLE_SESSION_OVERLOAD_CAP,
  doesSportConflictWithSevereInjury,
  getSafeZeroSessionBaseline,
  pickDeterministicBossArchetype,
  resolveBossDifficultyProfile,
  type BossConditionDTO,
  type BossConditionMode,
  type BossConditionType,
  type BossDifficultyProfile,
  type RankingTier,
} from '@pacelog/shared';
import { env } from '../../config/env.js';
import { getSharedGeminiClient, generateGeminiWithFallback } from '../../config/gemini.js';
import { FALLBACK_GEMINI_MODEL, getValidGeminiModel } from '../insights/insight.service.js';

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
 *    - Peso reduzido (0.18x) para modalidades sorteadas no último Boss (anti-repetição)
 */
export function drawActiveSportsForBoss(params: {
  userSports: readonly ActiveSportCandidate[];
  injuries?: readonly BossInjuryContextItem[];
  lastDrawnSports?: readonly string[];
  count: number;
  rng?: () => number;
}): {
  drawn: ActiveSportCandidate[];
  hadSevereFallback: boolean;
} {
  const { userSports, injuries = [], lastDrawnSports = [], count, rng = Math.random } = params;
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
  const lastSet = new Set(lastDrawnSports);
  const selected: ActiveSportCandidate[] = [];

  while (selected.length < targetCount && pool.length > 0) {
    const weights = pool.map((item) => {
      // Se há alternativas inéditas disponíveis, reduz fortemente o peso da última modalidade sorteada
      const hasFreshAlternative = pool.some((p) => !lastSet.has(p.sportKey));
      return hasFreshAlternative && lastSet.has(item.sportKey) ? 0.15 : 1.0;
    });

    const totalWeight = weights.reduce((acc, w) => acc + w, 0);
    let pick = rng() * totalWeight;
    let chosenIdx = 0;

    for (let i = 0; i < pool.length; i++) {
      pick -= weights[i];
      if (pick <= 0) {
        chosenIdx = i;
        break;
      }
    }

    selected.push(pool[chosenIdx]);
    pool.splice(chosenIdx, 1);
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

export interface GeneratedBossSpec {
  id: string;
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
 * 3. Invoca o Guardião de Patamar combinando calibração determinística + criatividade da IA
 *    + Guardrail rígido pós-IA (clamp numérico e validação de esportes) + Fallback local instantâneo.
 */
export async function generateBossGateChallenge(params: {
  lockedTier: RankingTier;
  targetTier: RankingTier;
  maxLadderLevel?: number;
  userSports: readonly ActiveSportCandidate[];
  sessions: readonly BossCalibrationSessionItem[];
  injuries?: readonly BossInjuryContextItem[];
  lastDrawnSports?: readonly string[];
  rng?: () => number;
  aiClientOverride?: GoogleGenAI | null;
  allowAI?: boolean;
}): Promise<GeneratedBossSpec> {
  const {
    lockedTier,
    targetTier,
    maxLadderLevel = 25,
    userSports,
    sessions,
    injuries = [],
    lastDrawnSports = [],
    rng = Math.random,
    aiClientOverride,
    allowAI = env.NODE_ENV !== 'test',
  } = params;

  const profile = resolveBossDifficultyProfile(targetTier.level, maxLadderLevel);
  const { drawn, hadSevereFallback } = drawActiveSportsForBoss({
    userSports,
    injuries,
    lastDrawnSports,
    count: profile.sportsToDrawCount,
    rng,
  });

  const drawnSlugs = drawn.map((d) => d.sportKey);
  const drawnNames = drawn.map((d) => d.displayName);

  // Monta o cardápio fechado por esporte sorteado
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

  // Seleciona as condições determinísticas padrão (1 a 3 conforme Era / Virada de Era)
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

  const archetype = pickDeterministicBossArchetype(targetTier.universe, targetTier.level);
  const injuryNote = buildModerateInjuryTacticalNote(injuries, drawnNames);
  const fallbackTacticalTip =
    injuryNote ??
    (profile.windowDays
      ? `Distribua o esforço ao longo de ${profile.windowDays} dias em ${drawnNames.join(' e ')}, garantindo sono e hidratação entre as sessões fortes.`
      : `Entre aquecido, controle o ritmo na primeira metade e sustente RPE >= ${profile.minRpeGate} para quebrar a guarda do Boss.`);

  const deterministicSpec: GeneratedBossSpec = {
    id: `boss_lv${targetTier.level}_${randomUUID().slice(0, 8)}`,
    lockedLevel: lockedTier.level,
    targetLevel: targetTier.level,
    targetTierTitle: targetTier.title,
    universe: targetTier.universe,
    accentColor: targetTier.accentColor,
    era: profile.era,
    difficultyTier: profile.tier,
    difficultyBadge: profile.badge,
    isEraMilestone: profile.isEraMilestone,
    bossName: archetype.name,
    bossTitle: `Guardião do Patamar Nv. ${targetTier.level} • ${targetTier.title}`,
    drawnSports: drawnSlugs,
    drawnSportNames: drawnNames,
    lore: archetype.lore,
    tacticalTip: fallbackTacticalTip,
    gateMinPoints: targetTier.minPoints,
    windowDays: profile.windowDays,
    conditions: selectedOptions.map((opt) => optionToConditionDTO(opt)),
  };

  const aiClient = aiClientOverride !== undefined ? aiClientOverride : getSharedGeminiClient();
  if (!aiClient || (!allowAI && aiClientOverride === undefined)) {
    return deterministicSpec;
  }

  try {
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

    const prompt = `Você é o Mestre de Provas (Boss Designer) do app de telemetria esportiva PACELOG.
Crie um Guardião de Patamar épico inspirado no universo "${RANK_UNIVERSE_LABELS[targetTier.universe] ?? targetTier.universe}" para bloquear a promoção do Nv. ${lockedTier.level} para o Nv. ${targetTier.level} (${targetTier.title}).

REGRAS ESTRITAS:
- Atividades sorteadas obrigatórias: ${JSON.stringify(drawnSlugs)} (${drawnNames.join(', ')}). NUNCA use outra modalidade.
- Faixa de dificuldade: ${profile.badge}.
- Lesões/sensibilidades atuais do atleta: ${moderateInjuriesSummary || 'Nenhuma'}. Se houver sensibilidade moderada, adapte o tacticalTip para proteger a articulação.
- Use EXATAMENTE as condições abaixo mantendo seus "type", "sportSlug", "mode" e "unit", escolhendo "targetValue" estritamente dentro de [minAllowedTarget, maxAllowedTarget]:
${JSON.stringify(allowedMenuJson, null, 2)}

Retorne APENAS JSON válido no formato:
{
  "bossName": "Nome épico curto",
  "bossTitle": "Guardião do Patamar Nv. ${targetTier.level} • ${targetTier.title}",
  "difficultyBadge": "${profile.badge}",
  "drawnSports": ${JSON.stringify(drawnSlugs)},
  "lore": "1 a 2 frases épicas curtas em português",
  "tacticalTip": "Dica prática de execução e proteção articular em português",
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

    const { response } = await generateGeminiWithFallback(aiClient, {
      primaryModel: getValidGeminiModel(env.GEMINI_MODEL),
      fallbackModel: FALLBACK_GEMINI_MODEL,
      contents: prompt,
      config: { responseMimeType: 'application/json', temperature: 0.5 },
      timeoutMs: 12_000,
      traceLabel: 'BossGateGenerator',
    });

    const rawText = (response?.text ?? '').trim();
    const jsonMatch =
      rawText.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || rawText.match(/(\{[\s\S]*\})/);
    const parsedJson = JSON.parse(jsonMatch ? jsonMatch[1].trim() : rawText);
    const validated = AIBossGenerationResponseSchema.parse(parsedJson);

    // Guardrail pós-IA: garante que cada condição pertença a drawnSports e faz clamp em [minAllowedTarget, maxAllowedTarget]
    const drawnSet = new Set(drawnSlugs);
    const guardedConditions: BossConditionDTO[] = selectedOptions.map((opt) => {
      const aiMatch = validated.conditions.find(
        (c) => c.type === opt.type && c.sportSlug === opt.sportSlug && drawnSet.has(c.sportSlug)
      );
      if (!aiMatch) {
        return optionToConditionDTO(opt);
      }
      const clampedValue = clamp(aiMatch.targetValue, opt.minAllowedTarget, opt.maxAllowedTarget);
      // Se a IA escreveu um número fora do clamp no label, usa o label determinístico calibrado para não contradizer o número
      const labelToUse =
        Math.abs(aiMatch.targetValue - clampedValue) > 0.01
          ? opt.defaultLabel(clampedValue)
          : aiMatch.label;
      return optionToConditionDTO(opt, clampedValue, labelToUse);
    });

    return {
      ...deterministicSpec,
      bossName: validated.bossName,
      bossTitle: validated.bossTitle,
      lore: validated.lore,
      tacticalTip: validated.tacticalTip,
      conditions: guardedConditions,
    };
  } catch (err) {
    console.warn('[BossGateGenerator] AI generation failed or timed out; using deterministic boss:', err);
    return deterministicSpec;
  }
}
