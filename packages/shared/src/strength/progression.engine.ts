import type {
  BossStrike,
  BossStrikesEvaluation,
  EvaluatedBossStrikeItem,
  ExerciseProgressionGuide,
  SessionBattleSnapshot,
  ShadowDeltaEvaluation,
} from './boss-strikes.types.js';
import type { StrengthExerciseEntry, StrengthSet } from './strength.types.js';

const LB_TO_KG = 0.453592;

/**
 * Formato aceito para séries em funções puras (suporta tanto `StrengthSet` canônico
 * quanto formatos compactos usados em testes unitários).
 */
export interface ProgressionSetLike {
  status?: string;
  completed?: boolean;
  type?: string;
  reps?: number | null;
  load?: number | null;
  weightKg?: number | null;
  loadUnit?: string;
  rpe?: number | null;
}

export interface ProgressionExerciseLike {
  id: string;
  exerciseKey?: string;
  exerciseNameSnapshot?: string;
  role?: string;
  sets: readonly ProgressionSetLike[];
}

export interface ComputeExerciseProgressionTargetInput {
  exerciseId: string;
  exerciseKey?: string;
  exerciseName?: string;
  exerciseRole?: 'primary' | 'stimulus';
  referenceSessionDate?: string | null;
  primaryMuscleGroup?: string | null;
  equipment?: string | null;
  /** Séries válidas concluídas da última execução real deste exercício */
  lastValidSets: readonly ProgressionSetLike[];
  /** Faixa de repetições planejada na ficha (ou omitida em treino livre) */
  targetRepsMin?: number | null;
  targetRepsMax?: number | null;
  /** True quando há dor/região sensível ativa (severidade >= 4) no grupo muscular */
  hasActiveInjuryOnMuscle?: boolean;
  injuryReason?: string | null;
  /** Score de Prontidão do dia (0..100). Se < 50 sugere consolidação */
  readinessScore?: number | null;
}

function normalizeText(value?: string | null): string {
  return (value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function roundToHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function formatPtBrNumber(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(1).replace('.', ',');
}

/**
 * Normaliza uma série para verificação determinística de série válida (VL) concluída.
 * Ignora AQ (`warmup`), PR (`prep`) e séries não concluídas.
 */
export function isValidCompletedProgressionSet(set: ProgressionSetLike): boolean {
  const isCompleted = set.completed === true || set.status === 'completed';
  if (!isCompleted) return false;

  const rawType = (set.type ?? 'working').toString().toLowerCase();
  if (rawType === 'warmup' || rawType === 'prep' || rawType === 'aq' || rawType === 'pr') {
    return false;
  }
  return true;
}

/**
 * Extrai a carga efetiva em kg de uma série (retorna null para peso corporal/assistido/sem carga).
 */
export function extractSetWeightKg(set: ProgressionSetLike): number | null {
  if (set.loadUnit === 'bodyweight' || set.loadUnit === 'assisted' || set.loadUnit === 'none') {
    return null;
  }
  const rawWeight = set.weightKg != null ? Number(set.weightKg) : set.load != null ? Number(set.load) : null;
  if (rawWeight == null || !Number.isFinite(rawWeight) || rawWeight < 0) {
    return null;
  }
  if (set.loadUnit === 'lb') {
    return roundOneDecimal(rawWeight * LB_TO_KG);
  }
  return rawWeight;
}

/**
 * Determina o incremento seguro de carga (kg) conforme equipamento e padrão muscular:
 * - +5 kg: compostos pesados de membros inferiores (agachamento, leg press, levantamento terra, hack, stiff)
 * - +2 kg: halteres / kettlebell
 * - +2,5 kg: barra, polia/cabo, máquina padrão, smith e demais
 */
export function resolveSafeLoadIncrementKg(params: {
  equipment?: string | null;
  primaryMuscleGroup?: string | null;
  exerciseName?: string | null;
  exerciseKey?: string | null;
}): number {
  const equipment = normalizeText(params.equipment);
  const muscle = normalizeText(params.primaryMuscleGroup);
  const nameOrKey = `${normalizeText(params.exerciseName)} ${normalizeText(params.exerciseKey)}`;

  if (equipment.includes('halter') || equipment.includes('dumbbell') || equipment.includes('kettlebell')) {
    return 2;
  }

  const isHeavyLowerCompound =
    (muscle === 'quadriceps' || muscle === 'posteriores' || muscle === 'gluteos') &&
    /(agachamento|squat|leg.?press|terra|deadlift|hack|stiff|hip.?thrust|elevacao.?pelvica)/.test(nameOrKey);

  if (isHeavyLowerCompound) {
    return 5;
  }

  return 2.5;
}

/**
 * Motor determinístico de Sobrecarga Progressiva (Double Progression).
 * 100% puro, sem IA e sem linguagem médica.
 */
function calculateExerciseProgressionTarget(input: ComputeExerciseProgressionTargetInput): ExerciseProgressionGuide {
  const validSets = (input.lastValidSets ?? []).filter(isValidCompletedProgressionSet);

  if (validSets.length === 0) {
    return {
      exerciseId: input.exerciseId,
      ...(input.exerciseKey ? { exerciseKey: input.exerciseKey } : {}),
      action: 'establish_baseline',
      lastSummary: '1ª execução registrada',
      targetSummary: 'Defina sua linha de base hoje com execução limpa',
      lastBestWeightKg: null,
      lastAvgReps: null,
      lastAvgRpe: null,
      lastValidVolumeKg: 0,
      suggestedWeightKg: null,
      suggestedRepsMin: input.targetRepsMin ?? null,
      suggestedRepsMax: input.targetRepsMax ?? null,
      blockedByInjury: Boolean(input.hasActiveInjuryOnMuscle),
      injuryReason: input.hasActiveInjuryOnMuscle ? (input.injuryReason ?? 'Proteção de região sensível ativa') : null,
      safeMaxWeightKg: null,
      safeMaxReps: null,
      safeTargetVolumeKg: null,
    };
  }

  const numericWeights: number[] = [];
  const repsList: number[] = [];
  const rpeList: number[] = [];
  let lastValidVolumeKg = 0;

  for (const s of validSets) {
    const w = extractSetWeightKg(s);
    const r =
      s.reps != null && Number.isFinite(Number(s.reps)) && Number(s.reps) > 0 ? Math.round(Number(s.reps)) : null;
    if (w != null) numericWeights.push(w);
    if (r != null) repsList.push(r);
    if (w != null && r != null) {
      lastValidVolumeKg += w * r;
    }
    if (s.rpe != null && Number.isFinite(Number(s.rpe))) {
      rpeList.push(Number(s.rpe));
    }
  }

  lastValidVolumeKg = Math.round(lastValidVolumeKg);
  const lastBestWeightKg = numericWeights.length > 0 ? Math.max(...numericWeights) : null;
  const lastAvgReps =
    repsList.length > 0 ? roundOneDecimal(repsList.reduce((sum, r) => sum + r, 0) / repsList.length) : null;
  const lastAvgRpe =
    rpeList.length > 0 ? roundOneDecimal(rpeList.reduce((sum, r) => sum + r, 0) / rpeList.length) : null;

  // Inferência de faixa de reps quando treino livre ou ficha sem faixa explícita
  const inferredBaseReps = lastAvgReps != null ? Math.max(1, Math.round(lastAvgReps)) : 10;
  const repMin =
    input.targetRepsMin != null && input.targetRepsMin >= 1
      ? Math.round(input.targetRepsMin)
      : Math.max(4, inferredBaseReps - 2);
  const repMax =
    input.targetRepsMax != null && input.targetRepsMax >= repMin
      ? Math.round(input.targetRepsMax)
      : Math.max(repMin, inferredBaseReps);

  const safeIncrement = resolveSafeLoadIncrementKg({
    equipment: input.equipment,
    primaryMuscleGroup: input.primaryMuscleGroup,
    exerciseName: input.exerciseName,
    exerciseKey: input.exerciseKey,
  });

  // Monta resumo compacto da última execução: "Última: 4×10 • 24 kg (RPE 8,0)"
  const repsDisplay = lastAvgReps != null ? formatPtBrNumber(Math.round(lastAvgReps)) : '?';
  const weightDisplay = lastBestWeightKg != null ? ` • ${formatPtBrNumber(lastBestWeightKg)} kg` : '';
  const rpeDisplay = lastAvgRpe != null ? ` (RPE ${lastAvgRpe.toFixed(1).replace('.', ',')})` : '';
  const lastSummary = `Última: ${validSets.length}×${repsDisplay}${weightDisplay}${rpeDisplay}`;

  // Limites seguros de guardrail para Boss Strikes
  const safeMaxWeightKg = lastBestWeightKg != null ? roundToHalf(lastBestWeightKg + safeIncrement) : null;
  const maxPreviousReps = repsList.length > 0 ? Math.max(...repsList) : repMax;
  const safeMaxReps = Math.min(30, Math.max(repMax, maxPreviousReps + 2));
  const safeTargetVolumeKg = lastValidVolumeKg > 0 ? Math.round(lastValidVolumeKg * 1.08) : null;

  // 1. Proteção ativa por região sensível (severidade >= 4)
  if (input.hasActiveInjuryOnMuscle) {
    return {
      exerciseId: input.exerciseId,
      ...(input.exerciseKey ? { exerciseKey: input.exerciseKey } : {}),
      action: 'consolidate',
      lastSummary,
      targetSummary: 'Proteção ativa: consolidar carga moderada sem forçar salto',
      lastBestWeightKg,
      lastAvgReps,
      lastAvgRpe,
      lastValidVolumeKg,
      suggestedWeightKg: lastBestWeightKg,
      suggestedRepsMin: repMin,
      suggestedRepsMax: repMax,
      blockedByInjury: true,
      injuryReason: input.injuryReason ?? 'Proteção de região sensível ativa',
      safeMaxWeightKg: lastBestWeightKg,
      safeMaxReps: maxPreviousReps,
      safeTargetVolumeKg: lastValidVolumeKg > 0 ? lastValidVolumeKg : null,
    };
  }

  // 2. Consolidação por esforço máximo anterior (RPE >= 9.5) ou Prontidão baixa (< 50)
  const lowReadiness =
    input.readinessScore != null && Number.isFinite(input.readinessScore) && input.readinessScore < 50;
  const highPreviousRpe = lastAvgRpe != null && lastAvgRpe >= 9.5;

  if (highPreviousRpe || lowReadiness) {
    const reasonText = lowReadiness
      ? 'Escudo de Recuperação: consolidar carga e técnica controlada'
      : 'Alvo hoje: consolidar carga anterior com execução firme';
    const weightHint = lastBestWeightKg != null ? ` (${formatPtBrNumber(lastBestWeightKg)} kg)` : '';

    return {
      exerciseId: input.exerciseId,
      ...(input.exerciseKey ? { exerciseKey: input.exerciseKey } : {}),
      action: 'consolidate',
      lastSummary,
      targetSummary: `${reasonText}${weightHint}`,
      lastBestWeightKg,
      lastAvgReps,
      lastAvgRpe,
      lastValidVolumeKg,
      suggestedWeightKg: lastBestWeightKg,
      suggestedRepsMin: repMin,
      suggestedRepsMax: repMax,
      blockedByInjury: false,
      injuryReason: null,
      safeMaxWeightKg: lastBestWeightKg,
      safeMaxReps: Math.max(repMax, maxPreviousReps + 1),
      safeTargetVolumeKg: lastValidVolumeKg > 0 ? Math.round(lastValidVolumeKg * 1.03) : null,
    };
  }

  const allSetsHitCeiling = repsList.length === validSets.length && repsList.every((r) => r >= repMax);

  if (input.exerciseRole === 'stimulus' && allSetsHitCeiling) {
    return {
      exerciseId: input.exerciseId,
      ...(input.exerciseKey ? { exerciseKey: input.exerciseKey } : {}),
      action: 'consolidate',
      lastSummary,
      targetSummary:
        lastBestWeightKg == null
          ? 'Estímulo: consolide a faixa de repetições'
          : `Estímulo: mantenha ${formatPtBrNumber(lastBestWeightKg)} kg e consolide a faixa`,
      lastBestWeightKg,
      lastAvgReps,
      lastAvgRpe,
      lastValidVolumeKg,
      suggestedWeightKg: lastBestWeightKg,
      suggestedRepsMin: repMin,
      suggestedRepsMax: repMax,
      blockedByInjury: false,
      injuryReason: null,
      safeMaxWeightKg: lastBestWeightKg,
      safeMaxReps: maxPreviousReps,
      safeTargetVolumeKg: lastValidVolumeKg,
    };
  }

  // 3. Double Progression — Subir carga se todas as séries VL bateram >= targetRepsMax com RPE <= 8.5 (ou sem RPE)
  const rpeAllowsLoadIncrease = lastAvgRpe == null || lastAvgRpe <= 8.5;

  if (lastBestWeightKg != null && allSetsHitCeiling && rpeAllowsLoadIncrease) {
    const nextWeightKg = roundToHalf(lastBestWeightKg + safeIncrement);
    const repRangeText = repMin === repMax ? `${repMin} reps` : `${repMin}–${repMax} reps`;
    return {
      exerciseId: input.exerciseId,
      ...(input.exerciseKey ? { exerciseKey: input.exerciseKey } : {}),
      action: 'increase_load',
      lastSummary,
      targetSummary: `Alvo hoje: subir p/ ${formatPtBrNumber(nextWeightKg)} kg (${repRangeText})`,
      lastBestWeightKg,
      lastAvgReps,
      lastAvgRpe,
      lastValidVolumeKg,
      suggestedWeightKg: nextWeightKg,
      suggestedRepsMin: repMin,
      suggestedRepsMax: repMax,
      blockedByInjury: false,
      injuryReason: null,
      safeMaxWeightKg: nextWeightKg,
      safeMaxReps: safeMaxReps,
      safeTargetVolumeKg,
    };
  }

  // 4. Caso contrário: manter carga e buscar +1 a +2 reps nas séries finais
  const nextRepMin = Math.min(repMax + 2, Math.max(repMin, Math.round(lastAvgReps ?? repMin) + 1));
  const nextRepMax = Math.min(repMax + 2, nextRepMin + 1);
  const weightPrefix = lastBestWeightKg != null ? `manter ${formatPtBrNumber(lastBestWeightKg)} kg e ` : '';

  return {
    exerciseId: input.exerciseId,
    ...(input.exerciseKey ? { exerciseKey: input.exerciseKey } : {}),
    action: 'increase_reps',
    lastSummary,
    targetSummary: `Alvo hoje: ${weightPrefix}buscar +1 a +2 reps nas séries finais`,
    lastBestWeightKg,
    lastAvgReps,
    lastAvgRpe,
    lastValidVolumeKg,
    suggestedWeightKg: lastBestWeightKg,
    suggestedRepsMin: nextRepMin,
    suggestedRepsMax: nextRepMax,
    blockedByInjury: false,
    injuryReason: null,
    safeMaxWeightKg,
    safeMaxReps,
    safeTargetVolumeKg,
  };
}

/** Adiciona metadados de apresentação sem alterar os campos usados por clientes antigos. */
export function computeExerciseProgressionTarget(
  input: ComputeExerciseProgressionTargetInput
): ExerciseProgressionGuide {
  const guide = calculateExerciseProgressionTarget(input);
  const rationaleTag =
    guide.action === 'establish_baseline'
      ? 'historico_insuficiente'
      : guide.blockedByInjury
        ? 'protecao_ativa'
        : input.exerciseRole === 'stimulus' && guide.action === 'consolidate'
          ? 'estimulo_conservador'
          : guide.action === 'increase_load'
            ? 'repeticoes_no_teto'
            : guide.action === 'increase_reps'
              ? 'buscar_repeticoes'
              : 'consolidar';
  return {
    ...guide,
    referenceSessionDate: input.referenceSessionDate ?? null,
    lastPerformanceSummary: guide.lastSummary,
    targetLoadKg: guide.suggestedWeightKg,
    targetReps: guide.suggestedRepsMax,
    progressionAction: guide.action === 'establish_baseline' ? 'first_time' : guide.action,
    rationaleTag,
  };
}

/**
 * Calcula o delta em tempo real do Modo Sombra (Live Ghost Delta).
 * Soma `reps * weightKg` exclusivamente de séries VL concluídas (ignora AQ, PR e não concluídas).
 * Exercícios de estímulo continuam somando normalmente no volume válido total da sessão.
 */
export function computeShadowDelta(
  exercises: readonly (StrengthExerciseEntry | ProgressionExerciseLike)[],
  shadowReferenceVolumeKg: number
): ShadowDeltaEvaluation {
  const refVolume = Math.max(0, Math.round(Number(shadowReferenceVolumeKg) || 0));
  let currentValidVolumeKg = 0;

  for (const ex of exercises ?? []) {
    for (const set of ex.sets ?? []) {
      if (!isValidCompletedProgressionSet(set)) continue;
      const w = extractSetWeightKg(set);
      const r = set.reps != null && Number.isFinite(Number(set.reps)) && Number(set.reps) > 0 ? Number(set.reps) : null;
      if (w != null && r != null) {
        currentValidVolumeKg += w * r;
      }
    }
  }

  currentValidVolumeKg = Math.round(currentValidVolumeKg);
  const deltaKg = currentValidVolumeKg - refVolume;
  const progressPercent =
    refVolume > 0
      ? Math.min(100, Math.max(0, Math.round((currentValidVolumeKg / refVolume) * 100)))
      : currentValidVolumeKg > 0
        ? 100
        : 0;
  const surpassedShadow = refVolume > 0 ? currentValidVolumeKg > refVolume : false;

  return {
    currentValidVolumeKg,
    shadowReferenceVolumeKg: refVolume,
    deltaKg,
    progressPercent,
    surpassedShadow,
  };
}

function findMatchingExercise(
  exercises: readonly (StrengthExerciseEntry | ProgressionExerciseLike)[],
  strike: BossStrike
): (StrengthExerciseEntry | ProgressionExerciseLike) | undefined {
  return exercises.find(
    (ex) =>
      ex.id === strike.exerciseEntryId ||
      (strike.exerciseId != null && ex.id === strike.exerciseId) ||
      (strike.exerciseKey != null && ex.exerciseKey === strike.exerciseKey)
  );
}

function evaluateSingleStrike(
  strike: BossStrike,
  exercise: (StrengthExerciseEntry | ProgressionExerciseLike) | undefined
): EvaluatedBossStrikeItem {
  const validSets = (exercise?.sets ?? []).filter(isValidCompletedProgressionSet);

  if (strike.conditionType === 'EXERCISE_VOLUME_TARGET') {
    const targetVol = Math.max(1, Math.round(Number(strike.targetVolumeKg ?? 0)));
    let currentVol = 0;
    for (const s of validSets) {
      const w = extractSetWeightKg(s);
      const r = s.reps != null ? Number(s.reps) : 0;
      if (w != null && r > 0) {
        currentVol += w * r;
      }
    }
    currentVol = Math.round(currentVol);
    const completed = targetVol > 0 && currentVol >= targetVol;
    return {
      strike,
      completed,
      progressText: `${currentVol.toLocaleString('pt-BR')} / ${targetVol.toLocaleString('pt-BR')} kg`,
    };
  }

  const targetWeight = Number(strike.targetWeightKg ?? 0);
  const targetReps = Math.max(1, Math.round(Number(strike.targetReps ?? 1)));
  const maxRpe = strike.maxRpe != null ? Number(strike.maxRpe) : null;

  let bestWeight = 0;
  let bestRepsAtTargetWeight = 0;
  let completed = false;

  for (const s of validSets) {
    const w = extractSetWeightKg(s);
    const r = s.reps != null && Number.isFinite(Number(s.reps)) ? Number(s.reps) : 0;
    if (w == null || r <= 0) continue;

    if (w > bestWeight) bestWeight = w;
    if (w >= targetWeight && r > bestRepsAtTargetWeight) {
      bestRepsAtTargetWeight = r;
    }

    if (strike.conditionType === 'SET_CONTROLLED_RPE') {
      const setRpe = s.rpe != null && Number.isFinite(Number(s.rpe)) ? Number(s.rpe) : null;
      if (w >= targetWeight && r >= targetReps && setRpe !== null && maxRpe !== null && setRpe <= maxRpe) {
        completed = true;
      }
    } else {
      // SET_LOAD_AND_REPS e SET_REP_BREAKTHROUGH
      if (w >= targetWeight && r >= targetReps) {
        completed = true;
      }
    }
  }

  if (completed) {
    const rpeSuffix =
      strike.conditionType === 'SET_CONTROLLED_RPE' && maxRpe != null ? ` • RPE ≤ ${formatPtBrNumber(maxRpe)}` : '';
    return {
      strike,
      completed: true,
      progressText: `Alvo batido (${formatPtBrNumber(targetWeight)} kg × ${targetReps}${rpeSuffix})`,
    };
  }

  if (validSets.length === 0) {
    const rpeSuffix =
      strike.conditionType === 'SET_CONTROLLED_RPE' && maxRpe != null ? ` (RPE ≤ ${formatPtBrNumber(maxRpe)})` : '';
    return {
      strike,
      completed: false,
      progressText: `Meta: ${formatPtBrNumber(targetWeight)} kg × ${targetReps} reps${rpeSuffix}`,
    };
  }

  if (bestRepsAtTargetWeight > 0) {
    if (strike.conditionType === 'SET_CONTROLLED_RPE' && bestRepsAtTargetWeight >= targetReps) {
      return {
        strike,
        completed: false,
        progressText: `Falta registrar RPE ≤ ${formatPtBrNumber(maxRpe ?? 8.5)} na série VL`,
      };
    }
    return {
      strike,
      completed: false,
      progressText: `Melhor na carga: ${formatPtBrNumber(targetWeight)} kg × ${bestRepsAtTargetWeight}/${targetReps} reps`,
    };
  }

  return {
    strike,
    completed: false,
    progressText: `Melhor VL: ${formatPtBrNumber(bestWeight)} kg (alvo ${formatPtBrNumber(targetWeight)} kg × ${targetReps})`,
  };
}

/**
 * Avalia deterministicamente todos os Boss Strikes da sessão ativa ou concluída.
 * - Avalia apenas séries VL concluídas (ignora AQ, PR e séries pendentes).
 * - Aplica travas de teto de dano, trava de 1% HP no Modo Flanco e as 3 travas de justiça na regeneração:
 *   1. Boss precisa ter iniciado com < 100% HP (e cura nunca passa de 100%)
 *   2. Nocaute vence a cura (se dano zerou HP em direct, heal = 0)
 *   3. Escudo de Prontidão < 50% bloqueia regeneração (heal = 0)
 */
export function evaluateBossStrikes(
  exercises: readonly (StrengthExerciseEntry | ProgressionExerciseLike)[],
  battleSnapshot: SessionBattleSnapshot | null | undefined,
  options?: { includeMissedHeal?: boolean }
): BossStrikesEvaluation {
  if (!battleSnapshot) {
    return {
      strikes: [],
      hitsLanded: 0,
      missedStrikesCount: 0,
      totalStrikes: 0,
      effectiveDamagePct: 0,
      effectiveHealPct: 0,
      potentialMissedHealPct: 0,
      netHpDeltaPct: 0,
      projectedHpPct: 100,
      flankFloorClamped: false,
      isKnockout: false,
      healBlockedByReadinessShield: false,
      healBlockedByFullHp: false,
      effectiveBonusXp: 0,
    };
  }

  const includeMissedHeal = options?.includeMissedHeal === true;
  const initialHpPct = Math.max(0, Math.min(100, Number(battleSnapshot.initialHpPct ?? 100)));
  const mode = battleSnapshot.mode;
  const strikesList = battleSnapshot.strikes ?? [];

  // Garante que cada strike ID conta no máximo 1 vez
  const seenStrikeIds = new Set<string>();
  const evaluated: EvaluatedBossStrikeItem[] = [];
  let hitsLanded = 0;
  let rawDamageSum = 0;
  let rawXpSum = 0;

  for (const strike of strikesList) {
    if (seenStrikeIds.has(strike.id)) continue;
    seenStrikeIds.add(strike.id);

    const matchingExercise = findMatchingExercise(exercises ?? [], strike);
    const item = evaluateSingleStrike(strike, matchingExercise);
    evaluated.push(item);

    if (item.completed) {
      hitsLanded += 1;
      rawDamageSum += Math.max(0, Number(strike.damagePct ?? 0));
      rawXpSum += Math.max(0, Math.round(Number(strike.bonusXp ?? 0)));
    }
  }

  const totalStrikes = evaluated.length;
  const missedStrikesCount = Math.max(0, totalStrikes - hitsLanded);

  let effectiveDamagePct = 0;
  let hpAfterDamage = initialHpPct;
  let flankFloorClamped = false;
  let isKnockout = false;
  let effectiveBonusXp = 0;

  if (mode === 'direct') {
    const cap = battleSnapshot.maxSessionDamageCapPct ?? 25;
    const cappedDamage = Math.min(cap, rawDamageSum);
    hpAfterDamage = Math.max(0, initialHpPct - cappedDamage);
    effectiveDamagePct = Math.max(0, initialHpPct - hpAfterDamage);
    isKnockout = initialHpPct > 0 && hpAfterDamage === 0;
  } else if (mode === 'flank') {
    const cap = battleSnapshot.maxSessionDamageCapPct ?? 15;
    const minFloor = Math.max(1, battleSnapshot.minFloorHpPct ?? 1);
    const cappedDamage = Math.min(cap, rawDamageSum);
    const unclamped = initialHpPct - cappedDamage;
    if (initialHpPct >= minFloor && unclamped < minFloor) {
      hpAfterDamage = minFloor;
      flankFloorClamped = true;
    } else {
      hpAfterDamage = Math.max(0, unclamped);
    }
    effectiveDamagePct = Math.max(0, initialHpPct - hpAfterDamage);
    isKnockout = false;
  } else {
    // xp_shadow
    const maxXp = battleSnapshot.maxSessionBonusXp ?? 40;
    effectiveDamagePct = 0;
    hpAfterDamage = initialHpPct;
    effectiveBonusXp = Math.min(maxXp, rawXpSum);
    isKnockout = false;
  }

  // Travas de justiça para regeneração / contra-ataque por falha
  const healBlockedByFullHp = initialHpPct >= 100;
  const healBlockedByReadinessShield = Boolean(battleSnapshot.readinessShieldActive);
  const canHeal =
    mode !== 'xp_shadow' &&
    totalStrikes > 0 &&
    missedStrikesCount > 0 &&
    !healBlockedByFullHp &&
    !isKnockout &&
    !healBlockedByReadinessShield;

  const healPerMiss = Math.max(0, Number(battleSnapshot.healPerMissedStrikePct ?? 0));
  const maxHealCap = Math.max(0, Number(battleSnapshot.maxSessionHealCapPct ?? 0));
  const rawCappedHeal = canHeal ? Math.min(maxHealCap, missedStrikesCount * healPerMiss) : 0;
  const potentialProjectedWithHeal = Math.min(100, hpAfterDamage + rawCappedHeal);
  const potentialMissedHealPct = Math.max(0, potentialProjectedWithHeal - hpAfterDamage);

  const effectiveHealPct = includeMissedHeal ? potentialMissedHealPct : 0;
  const projectedHpPct = includeMissedHeal ? Math.min(100, hpAfterDamage + effectiveHealPct) : hpAfterDamage;
  const netHpDeltaPct = projectedHpPct - initialHpPct;

  return {
    strikes: evaluated,
    hitsLanded,
    missedStrikesCount,
    totalStrikes,
    effectiveDamagePct,
    effectiveHealPct,
    potentialMissedHealPct,
    netHpDeltaPct,
    projectedHpPct,
    flankFloorClamped,
    isKnockout,
    healBlockedByReadinessShield,
    healBlockedByFullHp,
    effectiveBonusXp,
  };
}
