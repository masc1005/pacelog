import { z } from 'zod';
import {
  LOAD_UNITS,
  SET_STATUSES,
  STRENGTH_SET_TYPES,
  STRENGTH_SESSION_STATUSES,
  EXERCISE_ENTRY_ROLES,
  STIMULUS_GOALS,
  STRENGTH_RPE_SOURCES,
  EXERCISE_SUBSTITUTION_REASONS,
} from './strength.enums.js';

const setRpeSchema = z
  .number()
  .min(1)
  .max(10)
  .refine((val) => Math.round(val * 2) === val * 2, {
    message: 'RPE da série deve estar em incrementos de 0,5 (1 a 10).',
  });

const sessionRpeSchema = z
  .number()
  .min(1)
  .max(10)
  .transform((val) => Math.round(val * 10) / 10);

// ==========================================
// SÉRIE
// ==========================================

export const strengthSetSchema = z.object({
  id: z.string().uuid(),
  setNumber: z.number().int().positive(),
  status: z.enum(SET_STATUSES),
  type: z.enum(STRENGTH_SET_TYPES).default('working'),

  reps: z.number().int().positive().optional(),
  load: z.number().nonnegative().optional(),
  loadUnit: z.enum(LOAD_UNITS).default('kg'),

  durationSeconds: z.number().positive().optional(),
  restSeconds: z.number().nonnegative().optional(),
  rir: z.number().int().min(0).max(20).optional(),
  rpe: z.number().min(1).max(10).optional(),

  notes: z.string().max(500).optional(),
  completedAt: z.string().datetime().optional(),
});

// ==========================================
// EXERCÍCIO DENTRO DA SESSÃO
// ==========================================

export const exerciseSubstitutionMetaSchema = z.object({
  exerciseKey: z.string().min(1),
  exerciseNameSnapshot: z.string().min(1).max(200),
  reason: z.enum(EXERCISE_SUBSTITUTION_REASONS).optional(),
});

export const strengthExerciseEntrySchema = z.object({
  id: z.string().uuid(),
  exerciseKey: z.string().min(1),
  exerciseNameSnapshot: z.string().min(1).max(200),
  primaryMuscleGroup: z.string().max(100).optional(),
  equipment: z.string().max(100).optional(),
  order: z.number().int().nonnegative(),
  role: z.enum(EXERCISE_ENTRY_ROLES).default('primary'),
  stimulusGoal: z.enum(STIMULUS_GOALS).optional(),
  substitutedFrom: exerciseSubstitutionMetaSchema.optional(),
  notes: z.string().max(500).optional(),
  sets: z.array(strengthSetSchema).default([]),
});

// ==========================================
// SESSÃO ATIVA
// ==========================================

export const activeStrengthSessionSchema = z.object({
  id: z.string(),
  userId: z.string(),
  sportKey: z.literal('strength'),
  // Usa STRENGTH_SESSION_STATUSES (não ACTIVE_SESSION_STATUSES) para cobrir
  // também sessões já finalizadas (completed, cancelled, abandoned) ao serializar
  // respostas de /sessions/:id e do histórico.
  status: z.enum(STRENGTH_SESSION_STATUSES),

  startedAt: z.string().datetime(),
  pausedAt: z.string().datetime().optional(),
  totalPausedSeconds: z.number().int().nonnegative().default(0),
  lastActivityAt: z.string().datetime(),

  exercises: z.array(strengthExerciseEntrySchema).default([]),
  notes: z.string().max(1000).optional(),

  clientVersion: z.number().int().nonnegative().default(0),
  rpe: z.number().min(1).max(10).optional(),
  rpeSource: z.enum(STRENGTH_RPE_SOURCES).optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

// ==========================================
// INPUTS DE API (mutações)
// ==========================================

export const routineExerciseTemplateSchema = z.object({
  exerciseKey: z.string().min(1),
  exerciseNameSnapshot: z.string().min(1).max(200),
  primaryMuscleGroup: z.string().max(100).optional(),
  equipment: z.string().max(100).optional(),
  order: z.number().int().nonnegative(),
  role: z.enum(EXERCISE_ENTRY_ROLES).optional(),
  stimulusGoal: z.enum(STIMULUS_GOALS).optional(),
  defaultRestSeconds: z.number().int().min(15).max(600).optional(),
  notes: z.string().max(500).optional(),
  sets: z.array(
    z.object({
      setNumber: z.number().int().positive(),
      type: z.enum(STRENGTH_SET_TYPES).default('working'),
      reps: z.number().int().positive().optional(),
      targetRepsMin: z.number().int().positive().optional(),
      targetRepsMax: z.number().int().positive().optional(),
      load: z.number().nonnegative().optional(),
      loadUnit: z.enum(LOAD_UNITS).default('kg'),
      targetRpe: z.number().min(1).max(10).nullable().optional(),
      restSeconds: z.number().nonnegative().optional(),
    })
  ),
});

export const startStrengthSessionSchema = z.object({
  operationId: z.string().uuid().optional(),
  notes: z.string().max(1000).optional(),
  startedAt: z.string().datetime().optional(),
  routineId: z.string().optional(),
  exercises: z.array(routineExerciseTemplateSchema).optional(),
});
export type StartStrengthSessionInput = z.infer<typeof startStrengthSessionSchema>;

export const createStrengthRoutineSchema = z.object({
  name: z.string().min(2, 'O nome da ficha deve ter no mínimo 2 caracteres').max(80),
  code: z.string().trim().min(1).max(4).optional(),
  description: z.string().max(300).optional(),
  routinePlanId: z.string().min(1).nullable().optional(),
  estimatedMinutes: z.number().int().min(5).max(300).optional(),
  preferredWeekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  sessionId: z.string().optional(),
  includeStimulus: z.boolean().optional(),
  exercises: z.array(routineExerciseTemplateSchema).optional(),
});
export type CreateStrengthRoutineInput = z.infer<typeof createStrengthRoutineSchema>;
export const updateStrengthRoutineSchema = createStrengthRoutineSchema.partial().extend({
  exercises: z.array(routineExerciseTemplateSchema).optional(),
});
export type UpdateStrengthRoutineInput = z.infer<typeof updateStrengthRoutineSchema>;

export const generateStrengthWorkoutInputSchema = z.object({
  prompt: z.string().max(500).optional(),
  muscleGroups: z.array(z.string().max(50)).optional(),
  stimulusMuscleGroups: z.array(z.string().max(50)).max(6).optional(),
  durationMinutes: z.number().int().min(15).max(180).optional().default(45),
  equipment: z.array(z.string().max(50)).optional(),
  goal: z.enum(['hypertrophy', 'strength', 'endurance', 'full_body']).optional().default('hypertrophy'),
  readinessScore: z.number().min(0).max(100).optional(),
  muscleRecovery: z.number().int().min(1).max(5).optional(),
  soreRegions: z.array(z.string().min(1).max(40)).max(20).optional(),
});
export type GenerateStrengthWorkoutInput = z.infer<typeof generateStrengthWorkoutInputSchema>;

export const applyWorkoutTemplateInputSchema = z.object({
  exercises: z.array(routineExerciseTemplateSchema).min(1),
  notes: z.string().max(1000).optional(),
});
export type ApplyWorkoutTemplateInput = z.infer<typeof applyWorkoutTemplateInputSchema>;

export const addExerciseInputSchema = z.object({
  id: z.string().uuid().optional(),
  operationId: z.string().uuid(),
  exerciseKey: z.string().min(1),
  exerciseNameSnapshot: z.string().min(1).max(200),
  primaryMuscleGroup: z.string().max(100).optional(),
  equipment: z.string().max(100).optional(),
  order: z.number().int().nonnegative().optional(),
  role: z.enum(EXERCISE_ENTRY_ROLES).optional(),
  stimulusGoal: z.enum(STIMULUS_GOALS).optional(),
});
export type AddExerciseInput = z.infer<typeof addExerciseInputSchema>;

export const patchExerciseInputSchema = z.object({
  role: z.enum(EXERCISE_ENTRY_ROLES).optional(),
  stimulusGoal: z.enum(STIMULUS_GOALS).nullable().optional(),
  notes: z.string().max(500).optional(),
});
export type PatchExerciseInput = z.infer<typeof patchExerciseInputSchema>;

export const replaceExerciseInputSchema = z.object({
  operationId: z.string().uuid(),
  newExerciseKey: z.string().min(1),
  newExerciseNameSnapshot: z.string().min(1).max(200),
  primaryMuscleGroup: z.string().max(100).optional(),
  equipment: z.string().max(100).optional(),
  reason: z.enum(EXERCISE_SUBSTITUTION_REASONS).optional(),
});
export type ReplaceExerciseInput = z.infer<typeof replaceExerciseInputSchema>;

export const addSetInputSchema = z.object({
  id: z.string().uuid().optional(),
  operationId: z.string().uuid(),
  exerciseId: z.string().uuid(),
  type: z.enum(STRENGTH_SET_TYPES).default('working'),
  reps: z.number().int().positive().optional(),
  load: z.number().nonnegative().optional(),
  loadUnit: z.enum(LOAD_UNITS).default('kg'),
  restSeconds: z.number().nonnegative().optional(),
  rir: z.number().int().min(0).max(20).optional(),
  rpe: setRpeSchema.nullable().optional(),
  notes: z.string().max(500).optional(),
});
export type AddSetInput = z.infer<typeof addSetInputSchema>;

export const completeSetInputSchema = z.object({
  operationId: z.string().uuid(),
  exerciseId: z.string().uuid(),
  setId: z.string().uuid(),
  reps: z.number().int().positive().optional(),
  load: z.number().nonnegative().optional(),
  loadUnit: z.enum(LOAD_UNITS).optional(),
  rpe: setRpeSchema.nullable().optional(),
  rir: z.number().int().min(0).max(20).optional(),
  notes: z.string().max(500).optional(),
});
export type CompleteSetInput = z.infer<typeof completeSetInputSchema>;

export const editSetInputSchema = z.object({
  status: z.enum(SET_STATUSES).optional(),
  reps: z.number().int().positive().optional(),
  load: z.number().nonnegative().optional(),
  loadUnit: z.enum(LOAD_UNITS).optional(),
  type: z.enum(STRENGTH_SET_TYPES).optional(),
  rpe: setRpeSchema.nullable().optional(),
  rir: z.number().int().min(0).max(20).optional(),
  restSeconds: z.number().nonnegative().optional(),
  notes: z.string().max(500).optional(),
});
export type EditSetInput = z.infer<typeof editSetInputSchema>;

export const completedExerciseSetItemSchema = z.object({
  id: z.string().uuid().optional(),
  type: z.enum(STRENGTH_SET_TYPES).default('working'),
  reps: z.number().int().min(1).max(200),
  load: z.number().min(0).max(1000),
  loadUnit: z.enum(LOAD_UNITS).default('kg'),
  rpe: setRpeSchema.nullable().optional(),
  notes: z.string().max(500).optional(),
  completed: z.boolean().optional().default(true),
});
export type CompletedExerciseSetItemInput = z.infer<typeof completedExerciseSetItemSchema>;

export const updateCompletedExerciseSetsSchema = z.object({
  sets: z.array(completedExerciseSetItemSchema).min(1).max(30),
  role: z.enum(EXERCISE_ENTRY_ROLES).optional(),
  stimulusGoal: z.enum(STIMULUS_GOALS).nullable().optional(),
});
export type UpdateCompletedExerciseSetsInput = z.infer<typeof updateCompletedExerciseSetsSchema>;

export const finishSessionInputSchema = z.object({
  operationId: z.string().uuid().optional(),
  rpe: sessionRpeSchema.nullable().optional(),
  rpeSource: z.enum(STRENGTH_RPE_SOURCES).optional(),
  notes: z.string().max(1000).optional(),
  finishedAt: z.string().datetime().optional(),
  durationMinutes: z.number().positive().max(1440).optional(),
  durationSeconds: z.number().positive().max(86400).optional(),
});
export type FinishSessionInput = z.infer<typeof finishSessionInputSchema>;

/**
 * ATENÇÃO: se `clientVersion` for enviado e diferir da versão atual no servidor,
 * o endpoint lança `STRENGTH_SESSION_VERSION_CONFLICT` (409).
 * Use para detectar edições concorrentes entre dispositivos.
 * Omita se não quiser verificação de versão.
 */
export const patchSessionInputSchema = z.object({
  notes: z.string().max(1000).optional(),
  clientVersion: z.number().int().nonnegative().optional(),
  startedAt: z.string().datetime().optional(),
  finishedAt: z.string().datetime().optional(),
  rpe: sessionRpeSchema.nullable().optional(),
  rpeSource: z.enum(STRENGTH_RPE_SOURCES).optional(),
  durationMinutes: z.number().positive().max(1440).optional(),
  durationSeconds: z.number().positive().max(86400).optional(),
});
export type PatchSessionInput = z.infer<typeof patchSessionInputSchema>;
