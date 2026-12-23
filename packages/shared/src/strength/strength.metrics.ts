import type { StrengthSet, StrengthExerciseEntry } from './strength.types.js';
import type { ExerciseEntryRole, StrengthRpeSource } from './strength.enums.js';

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

// ==========================================
// RPE AUTOMÁTICO DA SESSÃO (MÉDIA DAS SÉRIES VL) & sRPE
// ==========================================

export interface StrengthSessionRpeMetrics {
  /** Média com 1 casa decimal das séries válidas (VL) concluídas com RPE preenchido */
  avgValidSetRpe: number | null;
  /** RPE efetivo da sessão (precedência absoluta para avgValidSetRpe sobre fallback manual) */
  effectiveSessionRpe: number | null;
  /** Origem do RPE efetivo */
  rpeSource: StrengthRpeSource;
  /** Carga interna calculada: Math.round(effectiveSessionRpe * durationMinutes) */
  calculatedSrpe: number | null;
  /** Quantidade de séries VL concluídas que possuem RPE válido (1..10) */
  validSetsWithRpeCount: number;
  /** Quantidade total de séries VL concluídas na sessão */
  totalValidCompletedSetsCount: number;
  /** Quantidade de séries não válidas (AQ / PR / feeder) concluídas que tinham RPE e foram ignoradas */
  ignoredNonValidSetsWithRpeCount: number;
}

type RpeEligibleSetLike = {
  status?: string;
  completed?: boolean;
  type?: string;
  rpe?: number | null;
};

type RpeEligibleExerciseLike = {
  sets?: RpeEligibleSetLike[];
};

function isNonValidSetType(type?: string): boolean {
  return type === 'warmup' || type === 'prep' || type === 'feeder';
}

function isSetCompleted(set: RpeEligibleSetLike): boolean {
  if (set.status !== undefined) return set.status === 'completed';
  return set.completed === true;
}

function isValidRpeValue(rpe: unknown): rpe is number {
  return typeof rpe === 'number' && Number.isFinite(rpe) && rpe >= 1 && rpe <= 10;
}

/**
 * Regra determinística única para calcular o RPE da sessão de musculação e o sRPE (AU):
 * - Considera apenas séries válidas (working / VL) concluídas com RPE numérico válido (1..10).
 * - Ignora explicitamente séries AQ (warmup), PR (prep / feeder), séries não concluídas e RPE nulo.
 * - Quando validSetsWithRpeCount > 0, trava o RPE efetivo na média com 1 casa decimal (rpeSource: 'valid_sets_avg'),
 *   ignorando qualquer fallbackSessionRpe manual.
 * - Somente quando validSetsWithRpeCount === 0, usa fallbackSessionRpe se válido ('manual_fallback'), ou null ('none').
 * - sRPE (AU) = Math.round(effectiveSessionRpe * durationMinutes).
 */
export function computeStrengthSessionRpeMetrics(
  exercises: RpeEligibleExerciseLike[] | undefined | null,
  durationMinutes: number,
  fallbackSessionRpe?: number | null
): StrengthSessionRpeMetrics {
  let validRpeSum = 0;
  let validSetsWithRpeCount = 0;
  let totalValidCompletedSetsCount = 0;
  let ignoredNonValidSetsWithRpeCount = 0;

  for (const exercise of exercises ?? []) {
    for (const set of exercise.sets ?? []) {
      if (!isSetCompleted(set)) continue;

      if (isNonValidSetType(set.type)) {
        if (isValidRpeValue(set.rpe)) {
          ignoredNonValidSetsWithRpeCount += 1;
        }
        continue;
      }

      totalValidCompletedSetsCount += 1;
      if (isValidRpeValue(set.rpe)) {
        validRpeSum += set.rpe;
        validSetsWithRpeCount += 1;
      }
    }
  }

  let avgValidSetRpe: number | null = null;
  let effectiveSessionRpe: number | null = null;
  let rpeSource: StrengthRpeSource = 'none';

  if (validSetsWithRpeCount > 0) {
    avgValidSetRpe = Math.round((validRpeSum / validSetsWithRpeCount) * 10) / 10;
    effectiveSessionRpe = avgValidSetRpe;
    rpeSource = 'valid_sets_avg';
  } else if (isValidRpeValue(fallbackSessionRpe)) {
    effectiveSessionRpe = Math.round(fallbackSessionRpe * 10) / 10;
    rpeSource = 'manual_fallback';
  }

  const safeDuration =
    typeof durationMinutes === 'number' && Number.isFinite(durationMinutes) && durationMinutes > 0
      ? durationMinutes
      : 0;

  const calculatedSrpe =
    effectiveSessionRpe !== null && safeDuration > 0
      ? Math.round(effectiveSessionRpe * safeDuration)
      : null;

  return {
    avgValidSetRpe,
    effectiveSessionRpe,
    rpeSource,
    calculatedSrpe,
    validSetsWithRpeCount,
    totalValidCompletedSetsCount,
    ignoredNonValidSetsWithRpeCount,
  };
}

/**
 * Retorna rótulo descritivo de intensidade para um RPE (1..10).
 */
export function getStrengthRpeIntensityLabel(rpe: number): string {
  if (rpe <= 4) return 'Leve';
  if (rpe <= 5.5) return 'Moderado';
  if (rpe <= 6.5) return 'Firme';
  if (rpe <= 7.5) return 'Forte';
  if (rpe <= 8.5) return 'Pesado';
  if (rpe < 9.5) return 'Muito pesado';
  if (rpe < 10) return 'Quase falha';
  return 'Falha';
}

/**
 * Formata RPE em pt-BR (ex: 8.5 -> "8,5", 8 -> "8,0" quando fixedDecimal=true ou "8").
 */
export function formatRpePtBr(rpe: number, fixedDecimal = false): string {
  const rounded = Math.round(rpe * 10) / 10;
  if (fixedDecimal) {
    return rounded.toFixed(1).replace('.', ',');
  }
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
}
