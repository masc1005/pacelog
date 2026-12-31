import type { Request, Response, NextFunction } from 'express';
import { strengthSessionService } from './strength-session.service.js';
import { strengthRoutineService } from './strength-routine.service.js';
import { rankingService } from '../ranking/ranking.service.js';
import { strengthAIService } from './strength-ai.service.js';
import { insightService } from '../insights/insight.service.js';
import type {
  StartStrengthSessionInput,
  CreateStrengthRoutineInput,
  CreateRoutinePlanInput,
  UpdateRoutinePlanInput,
  LinkRoutineToScheduleInput,
  CreateStrengthTemplateInput,
  UpdateStrengthTemplateInput,
  GenerateStrengthWorkoutInput,
  ApplyWorkoutTemplateInput,
  AddExerciseInput,
  PatchExerciseInput,
  ReplaceExerciseInput,
  AddSetInput,
  CompleteSetInput,
  EditSetInput,
  UpdateCompletedExerciseSetsInput,
  FinishSessionInput,
  PatchSessionInput,
} from '@pacelog/shared';
import type { ListStrengthSessionsQuery } from './strength-session.schemas.js';

// Helper para extrair parâmetro de rota como string
const p = (val: string | string[]) => String(Array.isArray(val) ? val[0] : val);

// ==========================================
// ROTINAS / FICHAS DE TREINO & IA PERSONAL
// ==========================================

export async function generateWorkoutWithAIController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const input = req.body as GenerateStrengthWorkoutInput;
    const generated = await strengthAIService.generateWorkout(userId, input);
    res.status(200).json({
      success: true,
      data: generated,
    });
  } catch (error) {
    next(error);
  }
}

export async function applyWorkoutTemplateController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const id = p(req.params.id);
    const input = req.body as ApplyWorkoutTemplateInput;
    const session = await strengthSessionService.applyWorkoutTemplateToActiveSession(
      userId,
      id,
      input.exercises,
      input.notes
    );
    res.status(200).json({
      success: true,
      data: session.toJSON(),
    });
  } catch (error) {
    next(error);
  }
}

export async function listRoutinesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const routines = await strengthSessionService.listRoutines(userId);
    res.status(200).json({
      success: true,
      data: routines.map((r) => r.toJSON()),
    });
  } catch (error) {
    next(error);
  }
}

export async function createRoutineController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const input = req.body as CreateStrengthRoutineInput;
    const routine = await strengthSessionService.createRoutine(userId, input);
    res.status(201).json({
      success: true,
      data: routine.toJSON(),
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteRoutineController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const id = p(req.params.id);
    await strengthSessionService.deleteRoutine(userId, id);
    res.status(200).json({ success: true, data: { deleted: true } });
  } catch (error) {
    next(error);
  }
}

export async function startRoutineController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const session = await strengthSessionService.startSession(req.userId!, {
      ...(req.body ?? {}),
      routineId: p(req.params.id),
    });
    res.status(201).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

// ==========================================
// ROTINAS DE TREINO (ROUTINE PLANS) & FICHAS (TEMPLATES)
// ==========================================

export async function getRoutinePlansOverviewController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const includeArchived = req.query.includeArchived === 'true';
    const overview = await strengthRoutineService.getOverview(req.userId!, includeArchived);
    res.status(200).json({ success: true, data: overview });
  } catch (error) {
    next(error);
  }
}

export async function createRoutinePlanController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const plan = await strengthRoutineService.createRoutinePlan(
      req.userId!,
      req.body as CreateRoutinePlanInput
    );
    res.status(201).json({ success: true, data: plan });
  } catch (error) {
    next(error);
  }
}

export async function updateRoutinePlanController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const plan = await strengthRoutineService.updateRoutinePlan(
      req.userId!,
      p(req.params.planId),
      req.body as UpdateRoutinePlanInput
    );
    res.status(200).json({ success: true, data: plan });
  } catch (error) {
    next(error);
  }
}

export async function activateRoutinePlanController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const plan = await strengthRoutineService.activateRoutinePlan(
      req.userId!,
      p(req.params.planId)
    );
    res.status(200).json({ success: true, data: plan });
  } catch (error) {
    next(error);
  }
}

export async function deleteRoutinePlanController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const deleteTemplates = req.query.deleteTemplates === 'true';
    const result = await strengthRoutineService.deleteRoutinePlan(
      req.userId!,
      p(req.params.planId),
      deleteTemplates
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function linkRoutineToScheduleController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await strengthRoutineService.linkRoutineToSchedule(
      req.userId!,
      p(req.params.planId),
      req.body as LinkRoutineToScheduleInput
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function listTemplatesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const routinePlanId =
      typeof req.query.routinePlanId === 'string' ? req.query.routinePlanId : undefined;
    const standalone = req.query.standalone === 'true';
    const templates = await strengthRoutineService.listTemplates(req.userId!, {
      routinePlanId,
      standalone,
    });
    res.status(200).json({ success: true, data: templates });
  } catch (error) {
    next(error);
  }
}

export async function getTemplateByIdController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const template = await strengthRoutineService.getTemplateById(
      req.userId!,
      p(req.params.templateId)
    );
    res.status(200).json({ success: true, data: template });
  } catch (error) {
    next(error);
  }
}

export async function createTemplateController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const template = await strengthRoutineService.createTemplate(
      req.userId!,
      req.body as CreateStrengthTemplateInput
    );
    res.status(201).json({ success: true, data: template });
  } catch (error) {
    next(error);
  }
}

export async function updateTemplateController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const template = await strengthRoutineService.updateTemplate(
      req.userId!,
      p(req.params.templateId),
      req.body as UpdateStrengthTemplateInput
    );
    res.status(200).json({ success: true, data: template });
  } catch (error) {
    next(error);
  }
}

export async function duplicateTemplateController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const template = await strengthRoutineService.duplicateTemplate(
      req.userId!,
      p(req.params.templateId)
    );
    res.status(201).json({ success: true, data: template });
  } catch (error) {
    next(error);
  }
}

export async function deleteTemplateController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await strengthRoutineService.deleteTemplate(req.userId!, p(req.params.templateId));
    res.status(200).json({ success: true, data: { deleted: true } });
  } catch (error) {
    next(error);
  }
}

export async function startSessionFromTemplateController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const session = await strengthSessionService.startSession(req.userId!, {
      ...(req.body ?? {}),
      routineId: p(req.params.templateId),
    });
    res.status(201).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

// ==========================================
// SESSÃO
// ==========================================

export async function startSessionController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const input = req.body as StartStrengthSessionInput;
    const session = await strengthSessionService.startSession(userId, input);
    res.status(201).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

export async function getActiveSessionController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const session = await strengthSessionService.getActiveSession(userId);
    if (!session) {
      res.status(200).json({ success: true, data: null });
      return;
    }
    res.status(200).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

export async function getSessionByIdController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const id = p(req.params.id);
    const session = await strengthSessionService.getSessionById(userId, id);
    res.status(200).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

export async function listSessionsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const query = req.query as unknown as ListStrengthSessionsQuery;
    const result = await strengthSessionService.listCompletedSessions(userId, query);
    console.log('List sessions result for user:', userId, 'count:', result.items.length);
    res.status(200).json({
      success: true,
      data: {
        items: result.items.map((s) => s.toJSON()),
        pagination: result.pagination,
      }
    });
  } catch (error) {
    next(error);
  }
}

export async function patchSessionController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const id = p(req.params.id);
    const input = req.body as PatchSessionInput;
    const session = await strengthSessionService.patchSession(userId, id, input);
    const bossDefeatedEvent =
      session.status === 'completed'
        ? await rankingService.evaluateBossAfterWorkout(userId).catch(() => null)
        : null;
    res.status(200).json({
      success: true,
      data: {
        ...session.toJSON(),
        ...(bossDefeatedEvent ? { bossDefeatedEvent } : {}),
      },
      ...(bossDefeatedEvent ? { bossDefeatedEvent } : {}),
    });
  } catch (error) {
    next(error);
  }
}

export async function pauseSessionController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const session = await strengthSessionService.pauseSession(
      req.userId!,
      p(req.params.id)
    );
    res.status(200).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

export async function resumeSessionController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const session = await strengthSessionService.resumeSession(
      req.userId!,
      p(req.params.id)
    );
    res.status(200).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

export async function finishSessionController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const session = await strengthSessionService.finishSession(
      userId,
      p(req.params.id),
      req.body as FinishSessionInput
    );
    const strikeDefeatedEvent = (session as any)._bossDefeatedEvent ?? null;
    const bossDefeatedEvent =
      strikeDefeatedEvent ??
      (await rankingService.evaluateBossAfterWorkout(userId).catch(() => null));
    const jsonSession = session.toJSON();
    res.status(200).json({
      success: true,
      data: {
        ...jsonSession,
        ...(jsonSession.battleResult ? { battleResult: jsonSession.battleResult } : {}),
        ...(bossDefeatedEvent ? { bossDefeatedEvent } : {}),
      },
      ...(jsonSession.battleResult ? { battleResult: jsonSession.battleResult } : {}),
      ...(bossDefeatedEvent ? { bossDefeatedEvent } : {}),
    });
  } catch (error) {
    next(error);
  }
}

export async function generateBossStrikesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const sessionId = p(req.params.sessionId ?? req.params.id);
    const { generateBossStrikesForSession } = await import('./boss-strikes.generator.js');
    const snapshot = await generateBossStrikesForSession(userId, sessionId, {
      ensureBattleSnapshot: (uid, sid) =>
        strengthSessionService.ensureSessionBattleSnapshot(uid, sid),
    });
    res.status(200).json({
      success: true,
      data: snapshot,
    });
  } catch (error) {
    next(error);
  }
}

export async function cancelSessionController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const session = await strengthSessionService.cancelSession(
      req.userId!,
      p(req.params.id)
    );
    res.status(200).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

// ==========================================
// EXERCÍCIOS
// ==========================================

export async function addExerciseController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const session = await strengthSessionService.addExercise(
      req.userId!,
      p(req.params.id),
      req.body as AddExerciseInput
    );
    res.status(200).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

export async function patchExerciseController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const session = await strengthSessionService.patchExercise(
      req.userId!,
      p(req.params.id),
      p(req.params.exerciseId),
      req.body as PatchExerciseInput
    );
    res.status(200).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

export async function replaceExerciseController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const session = await strengthSessionService.replaceExercise(
      req.userId!,
      p(req.params.id),
      p(req.params.exerciseId),
      req.body as ReplaceExerciseInput
    );
    res.status(200).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

export async function removeExerciseController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const session = await strengthSessionService.removeExercise(
      req.userId!,
      p(req.params.id),
      p(req.params.exerciseId)
    );
    res.status(200).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

export async function reorderExercisesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const session = await strengthSessionService.reorderExercises(
      req.userId!,
      p(req.params.id),
      (req.body as { orderedIds: string[] }).orderedIds
    );
    res.status(200).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

// ==========================================
// SÉRIES
// ==========================================

export async function addSetController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const session = await strengthSessionService.addSet(
      req.userId!,
      p(req.params.id),
      req.body as AddSetInput
    );
    res.status(200).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

export async function completeSetController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const session = await strengthSessionService.completeSet(
      req.userId!,
      p(req.params.id),
      req.body as CompleteSetInput
    );
    res.status(200).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

export async function editSetController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const session = await strengthSessionService.editSet(
      req.userId!,
      p(req.params.id),
      p(req.params.exerciseId),
      p(req.params.setId),
      req.body as EditSetInput
    );
    res.status(200).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

export async function updateCompletedExerciseSetsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const session = await strengthSessionService.updateCompletedExerciseSets(
      userId,
      p(req.params.id),
      p(req.params.exerciseId),
      req.body as UpdateCompletedExerciseSetsInput
    );
    const bossDefeatedEvent = await rankingService
      .evaluateBossAfterWorkout(userId)
      .catch(() => null);
    res.status(200).json({
      success: true,
      data: {
        ...session.toJSON(),
        ...(bossDefeatedEvent ? { bossDefeatedEvent } : {}),
      },
      ...(bossDefeatedEvent ? { bossDefeatedEvent } : {}),
    });
  } catch (error) {
    next(error);
  }
}

export async function removeSetController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const session = await strengthSessionService.removeSet(
      req.userId!,
      p(req.params.id),
      p(req.params.exerciseId),
      p(req.params.setId)
    );
    res.status(200).json({ success: true, data: session.toJSON() });
  } catch (error) {
    next(error);
  }
}

// ==========================================
// INSIGHTS DE IA
// ==========================================

export async function getStrengthInsightController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const id = p(req.params.id);
    const insight = await insightService.getStrengthSessionInsight(userId, id);
    if (!insight) {
      res.status(404).json({ success: false, message: 'Insight ainda não foi gerado para esta sessão.' });
      return;
    }
    res.status(200).json({ success: true, data: insight });
  } catch (error) {
    next(error);
  }
}

export async function generateStrengthInsightController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const id = p(req.params.id);
    const force = req.query.force === 'true';
    const insight = await insightService.generateStrengthSessionInsight(userId, id, force);
    res.status(200).json({ success: true, data: insight });
  } catch (error) {
    next(error);
  }
}
