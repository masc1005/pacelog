import type { StrengthSet, StrengthExerciseEntry } from './strength.types.js';
import type { ExerciseEntryRole } from './strength.enums.js';

// ==========================================
// PAPEL DO EXERCÍCIO (PRINCIPAL vs ESTÍMULO)
// ==========================================

/**
 * Normaliza o papel de um exercício (sessões legadas sem `role` são tratadas como 'primary').
 */
export function getExerciseRole(
  exercise: Pick<StrengthExerciseEntry, 'role'>
): ExerciseEntryRole {
  return exercise.role === 'stimulus' ? 'stimulus' : 'primary';
}

export function isStimulusExercise(
  exercise: Pick<StrengthExerciseEntry, 'role'>
): boolean {
  return getExerciseRole(exercise) === 'stimulus';
}

/**
 * Indica se a série é uma série válida concluída (exclui aquecimento e preparação).
 */
export function isValidCompletedSet(
  set: Pick<StrengthSet, 'status' | 'type'>
): boolean {
  return set.status === 'completed' && set.type !== 'warmup' && set.type !== 'prep';
}

// ==========================================
// VOLUME
// ==========================================

/**
 * Calcula o volume de uma série.
 * Retorna null para séries sem carga numérica real (peso corporal, assistida, etc).
 */
export function calcSetVolume(set: StrengthSet): number | null {
  if (
    set.status !== 'completed' ||
    set.load == null ||
    set.loadUnit === 'bodyweight' ||
    set.loadUnit === 'assisted' ||
    set.loadUnit === 'none' ||
    !set.reps
  ) {
    return null;
  }

  let loadKg = set.load;
  if (set.loadUnit === 'lb') {
    loadKg = set.load * 0.453592;
  }

  return loadKg * set.reps;
}

/**
 * Calcula o volume total em kg de um exercício.
 * Ignora séries sem carga numérica real.
 */
export function calcExerciseVolume(exercise: StrengthExerciseEntry): number | null {
  let total = 0;
  let hasNumericLoad = false;

  for (const set of exercise.sets) {
    const vol = calcSetVolume(set);
    if (vol != null) {
      total += vol;
      hasNumericLoad = true;
    }
  }

  return hasNumericLoad ? total : null;
}

/**
 * Calcula o volume total em kg de todos os exercícios da sessão.
 * Retorna null se nenhuma série tiver carga numérica.
 */
export function calcSessionVolume(exercises: StrengthExerciseEntry[]): number | null {
  let total = 0;
  let hasNumericLoad = false;

  for (const exercise of exercises) {
    const vol = calcExerciseVolume(exercise);
    if (vol != null) {
      total += vol;
      hasNumericLoad = true;
    }
  }

  return hasNumericLoad ? total : null;
}

export interface SessionVolumeBreakdown {
  totalVolumeKg: number | null;
  primaryVolumeKg: number | null;
  stimulusVolumeKg: number | null;
}

/**
 * Calcula o volume total da sessão separado entre Foco Principal e Estímulo Complementar.
 * Garante primaryVolumeKg + stimulusVolumeKg === totalVolumeKg quando há carga numérica.
 */
export function calcSessionVolumeBreakdown(
  exercises: StrengthExerciseEntry[]
): SessionVolumeBreakdown {
  let primaryTotal = 0;
  let stimulusTotal = 0;
  let hasNumericLoad = false;

  for (const exercise of exercises) {
    const vol = calcExerciseVolume(exercise);
    if (vol != null) {
      hasNumericLoad = true;
      if (isStimulusExercise(exercise)) {
        stimulusTotal += vol;
      } else {
        primaryTotal += vol;
      }
    }
  }

  if (!hasNumericLoad) {
    return {
      totalVolumeKg: null,
      primaryVolumeKg: null,
      stimulusVolumeKg: null,
    };
  }

  return {
    totalVolumeKg: primaryTotal + stimulusTotal,
    primaryVolumeKg: primaryTotal,
    stimulusVolumeKg: stimulusTotal,
  };
}

export function calcPrimaryVolume(exercises: StrengthExerciseEntry[]): number | null {
  return calcSessionVolumeBreakdown(exercises).primaryVolumeKg;
}

export function calcStimulusVolume(exercises: StrengthExerciseEntry[]): number | null {
  return calcSessionVolumeBreakdown(exercises).stimulusVolumeKg;
}

// ==========================================
// REPETIÇÕES E SÉRIES
// ==========================================

export function calcTotalReps(exercises: StrengthExerciseEntry[]): number {
  return exercises.flatMap((e) => e.sets).reduce((acc, s) => {
    if (s.status === 'completed' && s.reps) {
      return acc + s.reps;
    }
    return acc;
  }, 0);
}

export function calcTotalSets(exercises: StrengthExerciseEntry[]): number {
  return exercises.reduce((acc, e) => acc + e.sets.length, 0);
}

export function calcCompletedSets(exercises: StrengthExerciseEntry[]): number {
  return exercises
    .flatMap((e) => e.sets)
    .filter((s) => s.status === 'completed').length;
}

export interface SessionValidSetsBreakdown {
  totalValidSets: number;
  primaryValidSets: number;
  stimulusValidSets: number;
}

/**
 * Conta séries válidas concluídas (excluindo AQ e PR) separadas em Principal vs Estímulo.
 */
export function calcValidSetsBreakdown(
  exercises: StrengthExerciseEntry[]
): SessionValidSetsBreakdown {
  let primaryValidSets = 0;
  let stimulusValidSets = 0;

  for (const exercise of exercises) {
    const validCount = (exercise.sets ?? []).filter(isValidCompletedSet).length;
    if (isStimulusExercise(exercise)) {
      stimulusValidSets += validCount;
    } else {
      primaryValidSets += validCount;
    }
  }

  return {
    totalValidSets: primaryValidSets + stimulusValidSets,
    primaryValidSets,
    stimulusValidSets,
  };
}

/**
 * Retorna os grupos musculares únicos do foco principal da sessão (ignora estímulos).
 * Fallback: se a sessão for 100% composta por estímulos, retorna os grupos presentes.
 */
export function getPrimaryMuscleGroups(
  exercises: Array<Pick<StrengthExerciseEntry, 'role' | 'primaryMuscleGroup'>>
): string[] {
  const primaryOnly = exercises.filter((e) => !isStimulusExercise(e));
  const source = primaryOnly.length > 0 ? primaryOnly : exercises;

  const seen = new Set<string>();
  const result: string[] = [];
  for (const ex of source) {
    const mg = ex.primaryMuscleGroup?.trim();
    if (!mg) continue;
    const key = mg.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(mg);
    }
  }
  return result;
}

/**
 * Retorna true quando a sessão possui exercícios e todos são marcados como estímulo.
 */
export function isStimulusOnlySession(
  exercises: Array<Pick<StrengthExerciseEntry, 'role'>>
): boolean {
  return exercises.length > 0 && exercises.every((e) => isStimulusExercise(e));
}

// ==========================================
// 1RM ESTIMADO (Epley)
// ==========================================

/**
 * Estima o 1RM usando a fórmula de Epley: load × (1 + reps / 30).
 * Retorna null se os dados não forem adequados para estimativa.
 *
 * Condições para estimativa válida:
 * - série concluída;
 * - carga numérica (não peso corporal ou assistida);
 * - 1 ≤ reps ≤ 12.
 */
export function estimateOneRepMax(set: StrengthSet): number | null {
  if (
    set.status !== 'completed' ||
    set.load == null ||
    set.loadUnit === 'bodyweight' ||
    set.loadUnit === 'assisted' ||
    set.loadUnit === 'none' ||
    !set.reps ||
    set.reps < 1 ||
    set.reps > 12
  ) {
    return null;
  }

  let loadKg = set.load;
  if (set.loadUnit === 'lb') {
    loadKg = set.load * 0.453592;
  }

  return Math.round(loadKg * (1 + set.reps / 30) * 100) / 100;
}

/**
 * Retorna o maior 1RM estimado de um exercício (entre todas as séries concluídas).
 */
export function calcBestEstimatedOneRepMax(
  exercise: StrengthExerciseEntry
): number | null {
  let best: number | null = null;

  for (const set of exercise.sets) {
    const orm = estimateOneRepMax(set);
    if (orm != null && (best == null || orm > best)) {
      best = orm;
    }
  }

  return best;
}

/**
 * Retorna o maior 1RM estimado de toda a sessão.
 */
export function calcSessionBestOneRepMax(
  exercises: StrengthExerciseEntry[]
): number | null {
  let best: number | null = null;

  for (const exercise of exercises) {
    const orm = calcBestEstimatedOneRepMax(exercise);
    if (orm != null && (best == null || orm > best)) {
      best = orm;
    }
  }

  return best;
}

// ==========================================
// DURAÇÃO DA SESSÃO (com suporte a pausas)
// ==========================================

/**
 * Calcula a duração líquida da sessão em segundos, descontando o tempo pausado.
 */
export function calcSessionDuration(
  startedAt: string,
  totalPausedSeconds: number,
  now: Date = new Date(),
  pausedAt?: string
): number {
  const start = new Date(startedAt).getTime();
  const nowMs = now.getTime();

  // Se atualmente pausada, o tempo parado é até agora
  const currentPauseSeconds = pausedAt
    ? (nowMs - new Date(pausedAt).getTime()) / 1000
    : 0;

  const elapsed = (nowMs - start) / 1000;
  const net = elapsed - totalPausedSeconds - currentPauseSeconds;

  return Math.max(0, Math.round(net));
}
