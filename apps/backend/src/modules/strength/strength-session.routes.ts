import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { validate, validateQuery } from '../../middleware/validate.js';
import { createUserRateLimit } from '../../middleware/aiRateLimit.js';
import {
  generateWorkoutWithAIController,
  applyWorkoutTemplateController,
  listRoutinesController,
  createRoutineController,
  deleteRoutineController,
  startRoutineController,
  getRoutinePlansOverviewController,
  createRoutinePlanController,
  updateRoutinePlanController,
  activateRoutinePlanController,
  deleteRoutinePlanController,
  linkRoutineToScheduleController,
  listTemplatesController,
  getTemplateByIdController,
  createTemplateController,
  updateTemplateController,
  duplicateTemplateController,
  deleteTemplateController,
  startSessionFromTemplateController,
  startSessionController,
  getActiveSessionController,
  getSessionByIdController,
  listSessionsController,
  patchSessionController,
  pauseSessionController,
  resumeSessionController,
  finishSessionController,
  generateBossStrikesController,
  cancelSessionController,
  addExerciseController,
  patchExerciseController,
  replaceExerciseController,
  removeExerciseController,
  reorderExercisesController,
  addSetController,
  completeSetController,
  editSetController,
  updateCompletedExerciseSetsController,
  removeSetController,
  getStrengthInsightController,
  generateStrengthInsightController,
} from './strength-session.controller.js';
import {
  searchExercisesController,
  getExerciseByKeyController,
  getExerciseSubstitutesController,
  createCustomExerciseController,
} from './exercises.controller.js';
import {
  createRoutinePlanSchema,
  updateRoutinePlanSchema,
  linkRoutineToScheduleSchema,
  createStrengthTemplateSchema,
  updateStrengthTemplateSchema,
} from '@pacelog/shared';
import {
  startStrengthSessionSchema,
  createStrengthRoutineSchema,
  generateStrengthWorkoutInputSchema,
  applyWorkoutTemplateInputSchema,
  addExerciseInputSchema,
  patchExerciseInputSchema,
  replaceExerciseInputSchema,
  addSetInputSchema,
  completeSetInputSchema,
  editSetInputSchema,
  updateCompletedExerciseSetsSchema,
  finishSessionInputSchema,
  patchSessionInputSchema,
  listStrengthSessionsQuerySchema,
  exerciseSearchQuerySchema,
  exerciseSubstitutesQuerySchema,
  createCustomExerciseSchema,
  reorderExercisesInputSchema,
} from './strength-session.schemas.js';

export const strengthRoutes = Router();

// Todas as rotas requerem autenticação
strengthRoutes.use(requireAuth);

// ==========================================
// ROTINAS / FICHAS DE TREINO & IA PERSONAL
// ==========================================

const aiBuilderLimiter = createUserRateLimit({
  scope: 'ai:strength-builder',
  maxRequests: 15,
  windowSeconds: 60 * 60,
});

const strengthInsightLimiter = createUserRateLimit({
  scope: 'ai:strength-insight',
  maxRequests: 20,
  windowSeconds: 60 * 60,
});

const bossStrikesLimiter = createUserRateLimit({
  scope: 'ai:boss-strikes',
  maxRequests: 30,
  windowSeconds: 60 * 60,
});

strengthRoutes.post(
  '/ai-builder',
  aiBuilderLimiter,
  validate(generateStrengthWorkoutInputSchema),
  generateWorkoutWithAIController
);

strengthRoutes.get('/routines', listRoutinesController);
strengthRoutes.post(
  '/routines',
  validate(createStrengthRoutineSchema),
  createRoutineController
);
strengthRoutes.delete('/routines/:id', deleteRoutineController);
strengthRoutes.post('/routines/:id/start', startRoutineController);

// Rotinas de Treino (Routine Plans)
strengthRoutes.get('/routine-plans', getRoutinePlansOverviewController);
strengthRoutes.post(
  '/routine-plans',
  validate(createRoutinePlanSchema),
  createRoutinePlanController
);
strengthRoutes.patch(
  '/routine-plans/:planId',
  validate(updateRoutinePlanSchema),
  updateRoutinePlanController
);
strengthRoutes.post('/routine-plans/:planId/activate', activateRoutinePlanController);
strengthRoutes.delete('/routine-plans/:planId', deleteRoutinePlanController);
strengthRoutes.post(
  '/routine-plans/:planId/link-schedule',
  validate(linkRoutineToScheduleSchema),
  linkRoutineToScheduleController
);

// Fichas de Treino (Templates)
strengthRoutes.get('/templates', listTemplatesController);
strengthRoutes.get('/templates/:templateId', getTemplateByIdController);
strengthRoutes.post(
  '/templates',
  validate(createStrengthTemplateSchema),
  createTemplateController
);
strengthRoutes.patch(
  '/templates/:templateId',
  validate(updateStrengthTemplateSchema),
  updateTemplateController
);
strengthRoutes.post('/templates/:templateId/duplicate', duplicateTemplateController);
strengthRoutes.delete('/templates/:templateId', deleteTemplateController);

// ==========================================
// SESSÕES
// ==========================================

strengthRoutes.post(
  '/sessions/from-template/:templateId',
  startSessionFromTemplateController
);

strengthRoutes.post(
  '/sessions',
  validate(startStrengthSessionSchema),
  startSessionController
);

strengthRoutes.get(
  '/sessions',
  validateQuery(listStrengthSessionsQuerySchema),
  listSessionsController
);

// Rota de sessão ativa (deve preceder /:id)
strengthRoutes.get('/sessions/active', getActiveSessionController);

strengthRoutes.get('/sessions/:id', getSessionByIdController);

strengthRoutes.patch(
  '/sessions/:id',
  validate(patchSessionInputSchema),
  patchSessionController
);

strengthRoutes.post(
  '/sessions/:id/apply-template',
  validate(applyWorkoutTemplateInputSchema),
  applyWorkoutTemplateController
);

// Desafios Táticos de Série (Boss Strikes gerados pela IA em 1 chamada)
strengthRoutes.post(
  '/sessions/:sessionId/boss-strikes/generate',
  bossStrikesLimiter,
  generateBossStrikesController
);

// Ciclo de vida da sessão
strengthRoutes.post('/sessions/:id/pause', pauseSessionController);
strengthRoutes.post('/sessions/:id/resume', resumeSessionController);
strengthRoutes.post(
  '/sessions/:id/finish',
  validate(finishSessionInputSchema),
  finishSessionController
);
strengthRoutes.post(
  '/sessions/:id/complete',
  validate(finishSessionInputSchema),
  finishSessionController
);
strengthRoutes.post('/sessions/:id/cancel', cancelSessionController);

// ==========================================
// INSIGHTS DE IA
// ==========================================

// GET: retorna insight já gerado (404 se ainda não existe)
strengthRoutes.get('/sessions/:id/insight', getStrengthInsightController);
// POST: gera ou regenera o insight (?force=true para forçar regeração)
strengthRoutes.post(
  '/sessions/:id/insight/generate',
  strengthInsightLimiter,
  generateStrengthInsightController
);

// Exercícios dentro da sessão
strengthRoutes.post(
  '/sessions/:id/exercises',
  validate(addExerciseInputSchema),
  addExerciseController
);
strengthRoutes.patch(
  '/sessions/:id/exercises/:exerciseId',
  validate(patchExerciseInputSchema),
  patchExerciseController
);
strengthRoutes.post(
  '/sessions/:id/exercises/:exerciseId/replace',
  validate(replaceExerciseInputSchema),
  replaceExerciseController
);
strengthRoutes.delete(
  '/sessions/:id/exercises/:exerciseId',
  removeExerciseController
);
// Rota específica antes de /:exerciseId para evitar captura indevida
strengthRoutes.put(
  '/sessions/:id/exercises/order',
  validate(reorderExercisesInputSchema),
  reorderExercisesController
);

// Séries
strengthRoutes.post(
  '/sessions/:id/sets',
  validate(addSetInputSchema),
  addSetController
);
strengthRoutes.post(
  '/sessions/:id/sets/complete',
  validate(completeSetInputSchema),
  completeSetController
);
strengthRoutes.patch(
  '/sessions/:id/exercises/:exerciseId/sets',
  validate(updateCompletedExerciseSetsSchema),
  updateCompletedExerciseSetsController
);
strengthRoutes.patch(
  '/sessions/:id/exercises/:exerciseId/sets/:setId',
  validate(editSetInputSchema),
  editSetController
);
strengthRoutes.delete(
  '/sessions/:id/exercises/:exerciseId/sets/:setId',
  removeSetController
);

// ==========================================
// BIBLIOTECA DE EXERCÍCIOS
// ==========================================

strengthRoutes.get(
  '/exercises',
  validateQuery(exerciseSearchQuerySchema),
  searchExercisesController
);

// Rota POST específica registrada ANTES de GET /:key para evitar sombra
// caso um GET /exercises/custom seja adicionado no futuro.
strengthRoutes.post(
  '/exercises/custom',
  validate(createCustomExerciseSchema),
  createCustomExerciseController
);

strengthRoutes.get(
  '/exercises/:key/substitutes',
  validateQuery(exerciseSubstitutesQuerySchema),
  getExerciseSubstitutesController
);

strengthRoutes.get('/exercises/:key', getExerciseByKeyController);
