import { z } from 'zod';
import {
  ROUTINE_GOALS,
  ROUTINE_SPLIT_TYPES,
  type PlannedMuscleVolumeItem,
} from './routine.types.js';
import { routineExerciseTemplateSchema } from './strength.schemas.js';
import { isStimulusExercise } from './strength.metrics.js';

// ==========================================
// SCHEMAS ZOD — ROTINAS (ROUTINE PLANS)
// ==========================================

export const initialTemplateStubSchema = z.object({
  code: z.string().trim().min(1).max(4).optional(),
  name: z.string().trim().min(2).max(60),
  preferredWeekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
});
export type InitialTemplateStubInput = z.infer<typeof initialTemplateStubSchema>;

export const createRoutinePlanSchema = z.object({
  name: z.string().trim().min(2, 'O nome da rotina deve ter no mínimo 2 caracteres').max(60),
  description: z.string().trim().max(200).optional(),
  splitType: z.enum(ROUTINE_SPLIT_TYPES).default('custom'),
  goal: z.enum(ROUTINE_GOALS).optional(),
  isActive: z.boolean().optional().default(true),
  initialTemplates: z.array(initialTemplateStubSchema).max(12).optional(),
});
export type CreateRoutinePlanInput = z.infer<typeof createRoutinePlanSchema>;

export const updateRoutinePlanSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(200).nullable().optional(),
  splitType: z.enum(ROUTINE_SPLIT_TYPES).optional(),
  goal: z.enum(ROUTINE_GOALS).nullable().optional(),
  templateOrder: z.array(z.string().min(1)).max(20).optional(),
  archived: z.boolean().optional(),
});
export type UpdateRoutinePlanInput = z.infer<typeof updateRoutinePlanSchema>;

export const linkRoutineToScheduleSchema = z.object({
  mapping: z
    .array(
      z.object({
        weekday: z.number().int().min(0).max(6),
        templateId: z.string().min(1),
      })
    )
    .min(1)
    .max(14),
});
export type LinkRoutineToScheduleInput = z.infer<typeof linkRoutineToScheduleSchema>;

// ==========================================
// SCHEMAS ZOD — FICHAS (TEMPLATES)
// ==========================================

export const createStrengthTemplateSchema = z.object({
  name: z.string().trim().min(2, 'O nome da ficha deve ter no mínimo 2 caracteres').max(60),
  code: z.string().trim().min(1).max(4).optional(),
  description: z.string().trim().max(300).optional(),
  routinePlanId: z.string().min(1).nullable().optional(),
  estimatedMinutes: z.number().int().min(5).max(300).optional(),
  preferredWeekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  sessionId: z.string().optional(),
  includeStimulus: z.boolean().optional(),
  exercises: z.array(routineExerciseTemplateSchema).max(20).optional(),
});
export type CreateStrengthTemplateInput = z.infer<typeof createStrengthTemplateSchema>;

export const updateStrengthTemplateSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  code: z.string().trim().min(1).max(4).nullable().optional(),
  description: z.string().trim().max(300).nullable().optional(),
  routinePlanId: z.string().min(1).nullable().optional(),
  estimatedMinutes: z.number().int().min(5).max(300).optional(),
  preferredWeekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  exercises: z.array(routineExerciseTemplateSchema).max(20).optional(),
});
export type UpdateStrengthTemplateInput = z.infer<typeof updateStrengthTemplateSchema>;

// ==========================================
// HELPERS DE DOMÍNIO (FILA, VOLUME E DIFF)
// ==========================================

/**
 * Calcula a próxima ficha sugerida da rotina com wrap-around limpo:
 * - Se `lastCompletedTemplateId` for a última da lista (ex: Treino C num ABC), volta para índice 0 (Treino A).
 * - Se for null ou não existir em `templateOrder`, retorna a primeira ficha.
 */
export function computeNextSuggestedTemplateId(
  templateOrder: string[],
  lastCompletedTemplateId?: string | null
): string | null {
  if (!templateOrder || templateOrder.length === 0) return null;
  if (!lastCompletedTemplateId) return templateOrder[0];
  const idx = templateOrder.indexOf(lastCompletedTemplateId);
  if (idx === -1) return templateOrder[0];
  return templateOrder[(idx + 1) % templateOrder.length];
}

/**
 * Calcula o tempo estimado de uma ficha em minutos a partir da soma de séries e tempos de descanso.
 */
export function estimateTemplateMinutes(
  exercises: Array<{
    defaultRestSeconds?: number;
    sets?: Array<{ restSeconds?: number }>;
  }>
): number {
  if (!exercises || exercises.length === 0) return 0;
  let totalSeconds = 0;
  for (const ex of exercises) {
    const sets = ex.sets ?? [];
    const defaultRest = ex.defaultRestSeconds ?? 90;
    for (const s of sets) {
      // ~40s de execução + descanso planejado
      totalSeconds += 40 + (s.restSeconds ?? defaultRest);
    }
    // ~90s de transição entre exercícios
    totalSeconds += 90;
  }
  return Math.max(5, Math.round(totalSeconds / 60));
}

/**
 * Calcula a contagem de séries válidas planejadas (excluindo AQ e PR) por grupo muscular.
 */
export function calcTemplatePlannedVolumeByMuscle(
  exercises: Array<{
    primaryMuscleGroup?: string;
    role?: 'primary' | 'stimulus';
    sets?: Array<{ type?: string }>;
  }>
): PlannedMuscleVolumeItem[] {
  const map = new Map<
    string,
    { label: string; primaryValidSets: number; stimulusValidSets: number }
  >();

  for (const ex of exercises || []) {
    const rawGroup = ex.primaryMuscleGroup?.trim() || 'geral';
    const key = rawGroup.toLowerCase();
    const validSets = (ex.sets ?? []).filter(
      (s) => s.type !== 'warmup' && s.type !== 'prep'
    ).length;
    if (validSets === 0) continue;

    const current = map.get(key) ?? {
      label: rawGroup,
      primaryValidSets: 0,
      stimulusValidSets: 0,
    };
    if (isStimulusExercise(ex)) {
      current.stimulusValidSets += validSets;
    } else {
      current.primaryValidSets += validSets;
    }
    map.set(key, current);
  }

  return Array.from(map.values())
    .map((item) => ({
      muscleGroup: item.label,
      totalValidSets: item.primaryValidSets + item.stimulusValidSets,
      primaryValidSets: item.primaryValidSets,
      stimulusValidSets: item.stimulusValidSets,
    }))
    .sort((a, b) => b.totalValidSets - a.totalValidSets);
}

/**
 * Detecta se a sessão concluída sofreu alterações estruturais em relação à ficha original
 * (exercícios adicionados/removidos, mudança de papel primary <-> stimulus, ou quantidade de séries).
 */
export function detectTemplateSessionDiff(
  templateExercises: Array<{
    exerciseKey: string;
    role?: 'primary' | 'stimulus';
    sets?: Array<{ type?: string }>;
  }>,
  sessionExercises: Array<{
    exerciseKey: string;
    role?: 'primary' | 'stimulus';
    sets?: Array<{ status?: string; type?: string }>;
  }>
): { hasDiff: boolean; addedStimulusOnly: boolean } {
  const norm = (list: typeof templateExercises) =>
    list.map((ex) => ({
      key: ex.exerciseKey,
      role: ex.role === 'stimulus' ? 'stimulus' : 'primary',
      setsCount: (ex.sets ?? []).length,
    }));

  const tplNorm = norm(templateExercises);
  const sesNorm = sessionExercises.map((ex) => {
    const completed = (ex.sets ?? []).filter((s) => s.status === 'completed');
    const source = completed.length > 0 ? completed : ex.sets ?? [];
    return {
      key: ex.exerciseKey,
      role: ex.role === 'stimulus' ? 'stimulus' : 'primary',
      setsCount: source.length,
    };
  });

  if (JSON.stringify(tplNorm) === JSON.stringify(sesNorm)) {
    return { hasDiff: false, addedStimulusOnly: false };
  }

  // Verifica se a única diferença foi adicionar exercícios extras de estímulo
  const tplPrimary = tplNorm.filter((e) => e.role === 'primary');
  const sesPrimary = sesNorm.filter((e) => e.role === 'primary');
  const sesStimulus = sesNorm.filter((e) => e.role === 'stimulus');
  const tplStimulus = tplNorm.filter((e) => e.role === 'stimulus');
  const addedStimulusOnly =
    JSON.stringify(tplPrimary) === JSON.stringify(sesPrimary) &&
    sesStimulus.length > tplStimulus.length;

  return { hasDiff: true, addedStimulusOnly };
}
