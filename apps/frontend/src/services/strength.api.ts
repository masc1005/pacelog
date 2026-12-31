import { apiClient } from '../lib/api';
import { invalidateSwrByPrefix } from '../lib/swrCache';
import { emitBossDefeatedEvent } from '../features/ranking/components/BossDefeatedModal';
import { invalidateFrontendRankingCache } from '../features/ranking/hooks/useRankingSummary';
import type {
  ActiveStrengthSession,
  BossDefeatedEventDTO,
  CompletedStrengthSession,
  SessionBattleResultSummary,
  SessionBattleSnapshot,
  StartStrengthSessionInput,
  CreateStrengthRoutineInput,
  CreateRoutinePlanInput,
  UpdateRoutinePlanInput,
  LinkRoutineToScheduleInput,
  CreateStrengthTemplateInput,
  UpdateStrengthTemplateInput,
  RoutinePlansOverviewDTO,
  StrengthRoutinePlanDTO,
  StrengthTemplateDTO,
  GenerateStrengthWorkoutInput,
  GeneratedStrengthWorkoutDTO,
  ApplyWorkoutTemplateInput,
  StrengthRoutineDTO,
  AddExerciseInput,
  PatchExerciseInput,
  ReplaceExerciseInput,
  AddSetInput,
  CompleteSetInput,
  EditSetInput,
  UpdateCompletedExerciseSetsInput,
  FinishSessionInput,
  PatchSessionInput,
  ExerciseListResult,
  ExerciseSearchParams,
  ExerciseSubstituteCandidateDTO,
  CreateCustomExerciseInput,
  Exercise,
  AIInsightDTO,
} from '@pacelog/shared';

const BASE = '/api/strength';

// ==========================================
// SESSÕES & ROTINAS (TEMPLATES) & IA PERSONAL
// ==========================================

export const strengthApi = {
  // IA Personal Trainer — Gerador de Treino
  generateWorkoutWithAI: (input: GenerateStrengthWorkoutInput) =>
    apiClient<GeneratedStrengthWorkoutDTO>(`${BASE}/ai-builder`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  applyWorkoutTemplate: (sessionId: string, input: ApplyWorkoutTemplateInput) =>
    apiClient<ActiveStrengthSession>(`${BASE}/sessions/${sessionId}/apply-template`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  /** Gera desafios táticos de série (Boss Strikes) via IA em 1 chamada idempotente por sessão */
  generateBossStrikes: (sessionId: string) =>
    apiClient<SessionBattleSnapshot>(`${BASE}/sessions/${sessionId}/boss-strikes/generate`, {
      method: 'POST',
    }),

  // Rotinas / Fichas de Treino
  listRoutines: () =>
    apiClient<StrengthRoutineDTO[]>(`${BASE}/routines`),

  createRoutine: (input: CreateStrengthRoutineInput) =>
    apiClient<StrengthRoutineDTO>(`${BASE}/routines`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  deleteRoutine: (id: string) =>
    apiClient<{ deleted: boolean }>(`${BASE}/routines/${id}`, {
      method: 'DELETE',
    }),

  // Rotinas de Treino (Routine Plans) & Fichas (Templates)
  getRoutinePlansOverview: (includeArchived = false) =>
    apiClient<RoutinePlansOverviewDTO>(`${BASE}/routine-plans`, {
      params: includeArchived ? { includeArchived: true } : undefined,
    }),

  createRoutinePlan: (input: CreateRoutinePlanInput) =>
    apiClient<StrengthRoutinePlanDTO>(`${BASE}/routine-plans`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateRoutinePlan: (planId: string, input: UpdateRoutinePlanInput) =>
    apiClient<StrengthRoutinePlanDTO>(`${BASE}/routine-plans/${planId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  activateRoutinePlan: (planId: string) =>
    apiClient<StrengthRoutinePlanDTO>(`${BASE}/routine-plans/${planId}/activate`, {
      method: 'POST',
    }),

  deleteRoutinePlan: (planId: string, deleteTemplates = false) =>
    apiClient<{ deleted: true; deletedTemplatesCount: number; detachedTemplatesCount: number }>(
      `${BASE}/routine-plans/${planId}${deleteTemplates ? '?deleteTemplates=true' : ''}`,
      { method: 'DELETE' }
    ),

  linkRoutineToSchedule: (planId: string, input: LinkRoutineToScheduleInput) =>
    apiClient<{ updatedWeekdays: number[] }>(`${BASE}/routine-plans/${planId}/link-schedule`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  listTemplates: (params?: { routinePlanId?: string; standalone?: boolean }) =>
    apiClient<StrengthTemplateDTO[]>(`${BASE}/templates`, {
      params: params as Record<string, any>,
    }),

  getTemplateById: (templateId: string) =>
    apiClient<StrengthTemplateDTO>(`${BASE}/templates/${templateId}`),

  createTemplate: (input: CreateStrengthTemplateInput) =>
    apiClient<StrengthTemplateDTO>(`${BASE}/templates`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateTemplate: (templateId: string, input: UpdateStrengthTemplateInput) =>
    apiClient<StrengthTemplateDTO>(`${BASE}/templates/${templateId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  duplicateTemplate: (templateId: string) =>
    apiClient<StrengthTemplateDTO>(`${BASE}/templates/${templateId}/duplicate`, {
      method: 'POST',
    }),

  deleteTemplate: (templateId: string) =>
    apiClient<{ deleted: boolean }>(`${BASE}/templates/${templateId}`, {
      method: 'DELETE',
    }),

  startSessionFromTemplate: (
    templateId: string,
    input: Omit<StartStrengthSessionInput, 'routineId'> = {}
  ) =>
    apiClient<ActiveStrengthSession>(`${BASE}/sessions/from-template/${templateId}`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  startSession: (input: StartStrengthSessionInput) =>
    apiClient<ActiveStrengthSession>(`${BASE}/sessions`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  startRoutine: (routineId: string, input: Omit<StartStrengthSessionInput, 'routineId'> = {}) =>
    apiClient<ActiveStrengthSession>(`${BASE}/routines/${routineId}/start`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  getActiveSession: () =>
    apiClient<ActiveStrengthSession | null>(`${BASE}/sessions/active`),

  getSessionById: (id: string) =>
    apiClient<ActiveStrengthSession | CompletedStrengthSession>(
      `${BASE}/sessions/${id}`
    ),

  listSessions: (page = 1, limit = 20) =>
    apiClient<CompletedStrengthSession[]>(`${BASE}/sessions`, {
      params: { page, limit },
    }),

  patchSession: async (id: string, input: PatchSessionInput) => {
    const res = await apiClient<
      (ActiveStrengthSession | CompletedStrengthSession) & {
        bossDefeatedEvent?: BossDefeatedEventDTO;
      }
    >(`${BASE}/sessions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    invalidateFrontendRankingCache();
    if (res?.bossDefeatedEvent) {
      emitBossDefeatedEvent(res.bossDefeatedEvent);
    }
    return res;
  },

  pauseSession: (id: string) =>
    apiClient<ActiveStrengthSession>(`${BASE}/sessions/${id}/pause`, {
      method: 'POST',
    }),

  resumeSession: (id: string) =>
    apiClient<ActiveStrengthSession>(`${BASE}/sessions/${id}/resume`, {
      method: 'POST',
    }),

  finishSession: async (id: string, input: FinishSessionInput) => {
    const res = await apiClient<
      CompletedStrengthSession & {
        bossDefeatedEvent?: BossDefeatedEventDTO;
        battleResult?: SessionBattleResultSummary | null;
      }
    >(`${BASE}/sessions/${id}/finish`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    invalidateFrontendRankingCache();
    invalidateSwrByPrefix('strength:');
    invalidateSwrByPrefix('sessions:');
    invalidateSwrByPrefix('insights:');
    if (res?.bossDefeatedEvent) {
      emitBossDefeatedEvent(res.bossDefeatedEvent);
    }
    return res;
  },

  cancelSession: (id: string) =>
    apiClient<ActiveStrengthSession>(`${BASE}/sessions/${id}/cancel`, {
      method: 'POST',
    }),

  addExercise: (id: string, input: AddExerciseInput) =>
    apiClient<ActiveStrengthSession>(`${BASE}/sessions/${id}/exercises`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  patchExercise: (id: string, exerciseId: string, input: PatchExerciseInput) =>
    apiClient<ActiveStrengthSession | CompletedStrengthSession>(
      `${BASE}/sessions/${id}/exercises/${exerciseId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    ),

  replaceExercise: (id: string, exerciseId: string, input: ReplaceExerciseInput) =>
    apiClient<ActiveStrengthSession>(
      `${BASE}/sessions/${id}/exercises/${exerciseId}/replace`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    ),

  removeExercise: (id: string, exerciseId: string) =>
    apiClient<ActiveStrengthSession>(
      `${BASE}/sessions/${id}/exercises/${exerciseId}`,
      { method: 'DELETE' }
    ),

  addSet: (id: string, input: AddSetInput) =>
    apiClient<ActiveStrengthSession>(`${BASE}/sessions/${id}/sets`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  completeSet: (id: string, input: CompleteSetInput) =>
    apiClient<ActiveStrengthSession>(`${BASE}/sessions/${id}/sets/complete`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  editSet: (
    id: string,
    exerciseId: string,
    setId: string,
    input: EditSetInput
  ) =>
    apiClient<ActiveStrengthSession>(
      `${BASE}/sessions/${id}/exercises/${exerciseId}/sets/${setId}`,
      { method: 'PATCH', body: JSON.stringify(input) }
    ),

  updateCompletedExerciseSets: async (
    id: string,
    exerciseId: string,
    input: UpdateCompletedExerciseSetsInput
  ) => {
    const res = await apiClient<
      CompletedStrengthSession & { bossDefeatedEvent?: BossDefeatedEventDTO }
    >(`${BASE}/sessions/${id}/exercises/${exerciseId}/sets`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    invalidateFrontendRankingCache();
    if (res?.bossDefeatedEvent) {
      emitBossDefeatedEvent(res.bossDefeatedEvent);
    }
    return res;
  },

  removeSet: (id: string, exerciseId: string, setId: string) =>
    apiClient<ActiveStrengthSession>(
      `${BASE}/sessions/${id}/exercises/${exerciseId}/sets/${setId}`,
      { method: 'DELETE' }
    ),

  // ==========================================
  // BIBLIOTECA DE EXERCÍCIOS
  // ==========================================

  searchExercises: (params: ExerciseSearchParams) =>
    apiClient<ExerciseListResult>(`${BASE}/exercises`, {
      params: params as Record<string, any>,
    }),

  getExerciseByKey: (key: string) =>
    apiClient<Exercise>(`${BASE}/exercises/${encodeURIComponent(key)}`),

  getExerciseSubstitutes: (
    key: string,
    params?: {
      excludeKeys?: string[];
      avoidEquipment?: string;
      equipment?: string;
      primaryMuscleGroup?: string;
      sourceName?: string;
      strictAvoidEquipment?: boolean;
      limit?: number;
    }
  ) => {
    const queryParams: Record<string, any> = {};
    if (params?.excludeKeys?.length) {
      queryParams.excludeKeys = params.excludeKeys.join(',');
    }
    if (params?.avoidEquipment) queryParams.avoidEquipment = params.avoidEquipment;
    if (params?.equipment) queryParams.equipment = params.equipment;
    if (params?.primaryMuscleGroup) queryParams.primaryMuscleGroup = params.primaryMuscleGroup;
    if (params?.sourceName) queryParams.sourceName = params.sourceName;
    if (params?.strictAvoidEquipment !== undefined) {
      queryParams.strictAvoidEquipment = params.strictAvoidEquipment;
    }
    if (params?.limit !== undefined) queryParams.limit = params.limit;

    return apiClient<{ sourceKey: string; items: ExerciseSubstituteCandidateDTO[] }>(
      `${BASE}/exercises/${encodeURIComponent(key)}/substitutes`,
      { params: queryParams }
    );
  },

  createCustomExercise: (input: CreateCustomExerciseInput) =>
    apiClient<Exercise>(`${BASE}/exercises/custom`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  // ==========================================
  // INSIGHTS DE IA
  // ==========================================

  /** Retorna insight já gerado para a sessão, ou null (404) se ainda não existe. */
  getInsight: (sessionId: string) =>
    apiClient<AIInsightDTO>(`${BASE}/sessions/${sessionId}/insight`),

  /** Gera (ou regenera com force=true) o insight de uma sessão finalizada. */
  generateInsight: (sessionId: string, force = false) =>
    apiClient<AIInsightDTO>(
      `${BASE}/sessions/${sessionId}/insight/generate${force ? '?force=true' : ''}`,
      { method: 'POST' }
    ),
};
