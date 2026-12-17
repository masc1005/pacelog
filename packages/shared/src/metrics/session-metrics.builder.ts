import {
  calculateAvgMinutesPerSong,
  calculateFitDanceIntensityIndex,
  calculateKcalPerMinute,
} from '../fitdance/fitdance.metrics.js';
import { RunningSplitsArraySchema } from '../running/running-splits.schemas.js';

export interface BuildSessionMetricsInput {
  sportKey: string;
  metrics: Record<string, any>;
  durationMinutes: number;
  durationSecondsOverride?: number;
  rpe: number;
}

export type BuildSessionMetricsResult =
  | { ok: true; metrics: Record<string, any> }
  | { ok: false; error: string };

const cleanPositiveNumber = (val: unknown): number | undefined => {
  if (val === '' || val === null || val === undefined) return undefined;
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/**
 * Retorna os valores iniciais padrão de métricas para cada modalidade.
 * Centralizado para evitar divergências e vazamento de campos ao trocar de esporte.
 */
export function getDefaultSessionMetrics(sportKey: string): Record<string, any> {
  switch (sportKey) {
    case 'running':
      return { distanceKm: 5, paceMin: 5, paceSec: 30 };
    case 'cycling':
      return { cyclingType: 'road', distanceKm: 25, elevationGainMeters: 150 };
    case 'boxing':
      return {
        roundsCount: 12,
        punchesThrownEstimate: 0,
        roundDurationSeconds: 180,
        restDurationSeconds: 60,
      };
    case 'jiujitsu':
      return {
        trainingType: 'technique',
        gi: true,
        roundsCount: 5,
        beltRank: 'white',
        beltDegree: 0,
      };
    case 'football':
      return { matchResult: 'win' };
    case 'futevolei':
      return { setsCount: 3, setsWon: 2, setsLost: 1 };
    case 'fitdance':
      return { classFormat: 'academy_class' };
    default:
      return {};
  }
}

/**
 * Normaliza e calcula métricas derivadas de uma sessão antes de persistir (POST ou PUT).
 * Garante formato idêntico entre criação e edição de sessões.
 */
export function buildSessionMetrics(
  input: BuildSessionMetricsInput
): BuildSessionMetricsResult {
  const { sportKey, durationMinutes, durationSecondsOverride, rpe } = input;
  const finalMetrics: Record<string, any> = { ...(input.metrics || {}) };

  const durMin = Number(durationMinutes || 0);
  finalMetrics.durationSeconds =
    durationSecondsOverride && durationSecondsOverride > 0
      ? Math.round(durationSecondsOverride)
      : Math.round(durMin * 60);

  if (sportKey === 'running') {
    const dist = cleanPositiveNumber(finalMetrics.distanceKm);
    if (dist !== undefined) {
      finalMetrics.distanceKm = dist;
      finalMetrics.distanceMeters = Math.round(dist * 1000);
    }
    if (finalMetrics.paceMin !== undefined || finalMetrics.paceSec !== undefined) {
      finalMetrics.paceSecondsPerKm =
        Number(finalMetrics.paceMin || 0) * 60 + Number(finalMetrics.paceSec || 0);
    }
    if (Array.isArray(finalMetrics.splits)) {
      if (finalMetrics.splits.length === 0) {
        finalMetrics.splits = [];
      } else {
        const parsedSplits = RunningSplitsArraySchema.safeParse(finalMetrics.splits);
        if (!parsedSplits.success) {
          const firstIssue = parsedSplits.error.issues[0];
          return {
            ok: false,
            error: firstIssue?.message || 'Parciais de corrida inválidas.',
          };
        }
        finalMetrics.splits = parsedSplits.data;
      }
    }
  }

  if (sportKey === 'cycling') {
    const dist = cleanPositiveNumber(finalMetrics.distanceKm);
    if (dist !== undefined) {
      finalMetrics.distanceKm = dist;
      finalMetrics.distanceMeters = Math.round(dist * 1000);
      if (durMin > 0) {
        finalMetrics.averageSpeedKmh = Number((dist / (durMin / 60)).toFixed(1));
        finalMetrics.paceSecondsPerKm = Math.round((durMin * 60) / dist);
      }
    }
  }

  if (finalMetrics.averageHeartRate !== undefined && finalMetrics.avgHeartRate === undefined) {
    finalMetrics.avgHeartRate = finalMetrics.averageHeartRate;
  } else if (finalMetrics.avgHeartRate !== undefined && finalMetrics.averageHeartRate === undefined) {
    finalMetrics.averageHeartRate = finalMetrics.avgHeartRate;
  }

  if (sportKey === 'jiujitsu') {
    finalMetrics.giType = finalMetrics.gi === false ? 'nogi' : 'gi';
    if (finalMetrics.trainingType) {
      finalMetrics.sessionType = finalMetrics.trainingType;
    }
  }

  if (sportKey === 'fitdance') {
    finalMetrics.classFormat = finalMetrics.classFormat || 'academy_class';

    const songs = cleanPositiveNumber(finalMetrics.songsCount);
    const kcal = cleanPositiveNumber(finalMetrics.caloriesBurned);
    const avgHr = cleanPositiveNumber(finalMetrics.avgHeartRate ?? finalMetrics.averageHeartRate);
    const maxHr = cleanPositiveNumber(finalMetrics.maxHeartRate);
    const steps = cleanPositiveNumber(finalMetrics.stepsCount);
    const mastery = cleanPositiveNumber(finalMetrics.choreographyMastery);

    if (avgHr !== undefined && maxHr !== undefined && maxHr < avgHr) {
      return {
        ok: false,
        error: 'A FC máxima não pode ser menor que a FC média.',
      };
    }

    delete finalMetrics.songsCount;
    delete finalMetrics.caloriesBurned;
    delete finalMetrics.avgHeartRate;
    delete finalMetrics.averageHeartRate;
    delete finalMetrics.maxHeartRate;
    delete finalMetrics.stepsCount;
    delete finalMetrics.choreographyMastery;
    delete finalMetrics.kcalPerMinute;
    delete finalMetrics.avgMinutesPerSong;
    delete finalMetrics.intensityIndex;

    if (songs !== undefined) finalMetrics.songsCount = Math.round(songs);
    if (kcal !== undefined) finalMetrics.caloriesBurned = Math.round(kcal);
    if (avgHr !== undefined) finalMetrics.avgHeartRate = Math.round(avgHr);
    if (maxHr !== undefined) finalMetrics.maxHeartRate = Math.round(maxHr);
    if (steps !== undefined) finalMetrics.stepsCount = Math.round(steps);
    if (mastery !== undefined) finalMetrics.choreographyMastery = Math.round(mastery);

    if (kcal !== undefined && durMin > 0) {
      finalMetrics.kcalPerMinute = calculateKcalPerMinute(kcal, durMin);
    }
    if (songs !== undefined && durMin > 0) {
      finalMetrics.avgMinutesPerSong = calculateAvgMinutesPerSong(durMin, songs);
    }
    const intensity = calculateFitDanceIntensityIndex(rpe, avgHr);
    if (intensity) {
      finalMetrics.intensityIndex = intensity;
    }
  }

  return { ok: true, metrics: finalMetrics };
}
