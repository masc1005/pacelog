import type { FitDanceIntensityLabel } from './fitdance.types.js';

/**
 * Calcula a densidade metabólica da aula de FitDance (kcal por minuto).
 * Retorna 0 se os valores forem ausentes ou inválidos.
 */
export function calculateKcalPerMinute(
  caloriesBurned?: number | null,
  durationMinutes?: number | null
): number {
  if (
    caloriesBurned == null ||
    !Number.isFinite(caloriesBurned) ||
    caloriesBurned <= 0 ||
    durationMinutes == null ||
    !Number.isFinite(durationMinutes) ||
    durationMinutes <= 0
  ) {
    return 0;
  }
  return Math.round((caloriesBurned / durationMinutes) * 10) / 10;
}

/**
 * Calcula o tempo médio por música/coreografia em minutos (ritmo de pausas e transições).
 * Retorna 0 se os valores forem ausentes ou inválidos.
 */
export function calculateAvgMinutesPerSong(
  durationMinutes?: number | null,
  songsCount?: number | null
): number {
  if (
    durationMinutes == null ||
    !Number.isFinite(durationMinutes) ||
    durationMinutes <= 0 ||
    songsCount == null ||
    !Number.isFinite(songsCount) ||
    songsCount <= 0
  ) {
    return 0;
  }
  return Math.round((durationMinutes / songsCount) * 10) / 10;
}

/**
 * Classifica a intensidade da aula de FitDance cruzando FC média (opcional) e RPE (1–10).
 * Retorna 'Leve' | 'Moderada' | 'Intensa' ou null quando não há dados válidos.
 */
export function calculateFitDanceIntensityIndex(
  rpe?: number | null,
  avgHeartRate?: number | null
): FitDanceIntensityLabel | null {
  const hasValidRpe = typeof rpe === 'number' && Number.isFinite(rpe) && rpe > 0;
  const hasValidHr =
    typeof avgHeartRate === 'number' && Number.isFinite(avgHeartRate) && avgHeartRate > 0;

  if (!hasValidRpe && !hasValidHr) {
    return null;
  }

  const rpeScore = hasValidRpe ? Math.min(10, Math.max(1, rpe!)) : null;
  // Mapeia 95 bpm -> ~1 e 175 bpm -> ~10
  const hrScore = hasValidHr
    ? Math.min(10, Math.max(1, ((avgHeartRate! - 95) / 80) * 9 + 1))
    : null;

  const combinedScore =
    rpeScore !== null && hrScore !== null
      ? rpeScore * 0.55 + hrScore * 0.45
      : (rpeScore ?? hrScore ?? 0);

  if (combinedScore >= 7.5) return 'Intensa';
  if (combinedScore >= 4.5) return 'Moderada';
  return 'Leve';
}
