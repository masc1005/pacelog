import { randomUUID } from 'crypto';
import {
  computeNextSuggestedTemplateId,
  estimateTemplateMinutes,
  type CreateRoutinePlanInput,
  type CreateStrengthTemplateInput,
  type LinkRoutineToScheduleInput,
  type RoutinePlansOverviewDTO,
  type StrengthRoutineExerciseTemplate,
  type StrengthRoutinePlanDTO,
  type StrengthTemplateDTO,
  type UpdateRoutinePlanInput,
  type UpdateStrengthTemplateInput,
} from '@pacelog/shared';
import {
  StrengthRoutinePlanModel,
  type IStrengthRoutinePlanDocument,
} from './strength-routine-plan.model.js';
import {
  StrengthRoutineModel,
  type IStrengthRoutineDocument,
} from './strength-routine.model.js';
import { strengthSessionRepository } from './strength-session.repository.js';
import { WeeklyScheduleModel } from '../schedule/schedule.model.js';
import { HttpError } from '../../utils/httpError.js';
import { invalidateUserDomainCaches } from '../../utils/userDomainCache.js';
import { trustedFilter } from '../../utils/trustedFilter.js';

function mapTemplateDoc(doc: IStrengthRoutineDocument): StrengthTemplateDTO {
  const json = doc.toJSON() as any;
  return {
    id: json.id,
    userId: json.userId,
    routinePlanId: json.routinePlanId ?? null,
    code: json.code,
    name: json.name,
    description: json.description,
    estimatedMinutes:
      json.estimatedMinutes ??
      (json.exercises?.length ? estimateTemplateMinutes(json.exercises) : undefined),
    preferredWeekdays: json.preferredWeekdays ?? [],
    exercises: json.exercises ?? [],
    lastUsedAt: json.lastUsedAt ? new Date(json.lastUsedAt).toISOString() : undefined,
    lastExecutedAt: json.lastExecutedAt ? new Date(json.lastExecutedAt).toISOString() : null,
    timesCompleted: json.timesCompleted ?? 0,
    createdAt: new Date(json.createdAt).toISOString(),
    updatedAt: new Date(json.updatedAt).toISOString(),
  };
}

function hydratePlan(
  planDoc: IStrengthRoutinePlanDocument,
  templatesById: Map<string, StrengthTemplateDTO>
): StrengthRoutinePlanDTO {
  const json = planDoc.toJSON() as any;
  const planId = json.id as string;

  // Ordena pelas posições salvas em templateOrder e inclui eventuais fichas extras vinculadas
  const orderedIds: string[] = [];
  const seen = new Set<string>();
  for (const tid of json.templateOrder ?? []) {
    if (templatesById.has(tid) && !seen.has(tid)) {
      orderedIds.push(tid);
      seen.add(tid);
    }
  }
  for (const [tid, tpl] of templatesById.entries()) {
    if (tpl.routinePlanId === planId && !seen.has(tid)) {
      orderedIds.push(tid);
      seen.add(tid);
    }
  }

  const orderedTemplates = orderedIds
    .map((tid) => templatesById.get(tid)!)
    .filter(Boolean);

  const nextSuggestedTemplateId = computeNextSuggestedTemplateId(
    orderedIds,
    json.lastCompletedTemplateId ?? null
  );

  return {
    id: planId,
    userId: json.userId,
    name: json.name,
    description: json.description,
    splitType: json.splitType,
    goal: json.goal,
    isActive: Boolean(json.isActive),
    archived: Boolean(json.archived),
    templateOrder: orderedIds,
    lastCompletedTemplateId: json.lastCompletedTemplateId ?? null,
    nextSuggestedTemplateId,
    templates: orderedTemplates,
    createdAt: new Date(json.createdAt).toISOString(),
    updatedAt: new Date(json.updatedAt).toISOString(),
  };
}

export class StrengthRoutineService {
  // ==========================================
  // ROTINAS DE TREINO (ROUTINE PLANS)
  // ==========================================

  async getOverview(
    userId: string,
    includeArchived = false
  ): Promise<RoutinePlansOverviewDTO> {
    const planFilter: Record<string, unknown> = { userId };
    if (!includeArchived) {
      planFilter.archived = { $ne: true };
    }

    const [planDocs, templateDocs] = await Promise.all([
      StrengthRoutinePlanModel.find(trustedFilter(planFilter)).sort({
        isActive: -1,
        updatedAt: -1,
      }),
      StrengthRoutineModel.find({ userId }).sort({ lastUsedAt: -1, updatedAt: -1 }),
    ]);

    const templates = templateDocs.map(mapTemplateDoc);
    const templatesById = new Map(templates.map((t) => [t.id, t]));
    const plans = planDocs.map((p) => hydratePlan(p, templatesById));
    const activePlan = plans.find((p) => p.isActive && !p.archived) ?? null;

    const validPlanIds = new Set(planDocs.map((p) => p._id.toString()));
    const standaloneTemplates = templates.filter(
      (t) => !t.routinePlanId || (!includeArchived && !validPlanIds.has(t.routinePlanId))
    );

    return {
      activePlan,
      plans,
      standaloneTemplates,
    };
  }

  async createRoutinePlan(
    userId: string,
    input: CreateRoutinePlanInput
  ): Promise<StrengthRoutinePlanDTO> {
    const shouldActivate = input.isActive !== false;
    if (shouldActivate) {
      await StrengthRoutinePlanModel.updateMany(
        { userId, isActive: true },
        { $set: { isActive: false } }
      );
    }

    const plan = await StrengthRoutinePlanModel.create({
      userId,
      name: input.name.trim(),
      description: input.description?.trim(),
      splitType: input.splitType ?? 'custom',
      goal: input.goal,
      isActive: shouldActivate,
      archived: false,
      templateOrder: [],
      lastCompletedTemplateId: null,
    });

    const createdTemplates: StrengthTemplateDTO[] = [];
    if (input.initialTemplates && input.initialTemplates.length > 0) {
      const planId = plan._id.toString();
      for (const stub of input.initialTemplates) {
        const tpl = await StrengthRoutineModel.create({
          userId,
          routinePlanId: planId,
          code: stub.code?.trim().toUpperCase(),
          name: stub.name.trim(),
          preferredWeekdays: stub.preferredWeekdays ?? [],
          exercises: [],
          timesCompleted: 0,
        });
        createdTemplates.push(mapTemplateDoc(tpl));
      }
      plan.templateOrder = createdTemplates.map((t) => t.id);
      await plan.save();
    }

    await invalidateUserDomainCaches(userId).catch(() => {});

    const templatesById = new Map(createdTemplates.map((t) => [t.id, t]));
    return hydratePlan(plan, templatesById);
  }

  async updateRoutinePlan(
    userId: string,
    planId: string,
    input: UpdateRoutinePlanInput
  ): Promise<StrengthRoutinePlanDTO> {
    const plan = await StrengthRoutinePlanModel.findOne({ _id: planId, userId });
    if (!plan) {
      throw new HttpError(404, 'ROUTINE_PLAN_NOT_FOUND', {
        message: 'Rotina de treino não encontrada.',
      });
    }

    if (input.name !== undefined) plan.name = input.name.trim();
    if (input.description !== undefined) {
      plan.description = input.description ? input.description.trim() : undefined;
    }
    if (input.splitType !== undefined) plan.splitType = input.splitType;
    if (input.goal !== undefined) plan.goal = input.goal ?? undefined;
    if (input.templateOrder !== undefined) plan.templateOrder = input.templateOrder;
    if (input.archived !== undefined) {
      plan.archived = input.archived;
      if (input.archived) {
        plan.isActive = false;
      }
    }

    await plan.save();
    await invalidateUserDomainCaches(userId).catch(() => {});

    const templateDocs = await StrengthRoutineModel.find({ userId, routinePlanId: planId });
    const templatesById = new Map(templateDocs.map((d) => [d._id.toString(), mapTemplateDoc(d)]));
    return hydratePlan(plan, templatesById);
  }

  async activateRoutinePlan(
    userId: string,
    planId: string
  ): Promise<StrengthRoutinePlanDTO> {
    const plan = await StrengthRoutinePlanModel.findOne({ _id: planId, userId });
    if (!plan) {
      throw new HttpError(404, 'ROUTINE_PLAN_NOT_FOUND', {
        message: 'Rotina de treino não encontrada.',
      });
    }

    await StrengthRoutinePlanModel.updateMany(
      trustedFilter({ userId, _id: { $ne: plan._id }, isActive: true }),
      { $set: { isActive: false } }
    );

    plan.isActive = true;
    plan.archived = false;
    await plan.save();
    await invalidateUserDomainCaches(userId).catch(() => {});

    const templateDocs = await StrengthRoutineModel.find({ userId, routinePlanId: planId });
    const templatesById = new Map(templateDocs.map((d) => [d._id.toString(), mapTemplateDoc(d)]));
    return hydratePlan(plan, templatesById);
  }

  async deleteRoutinePlan(
    userId: string,
    planId: string,
    deleteTemplates = false
  ): Promise<{ deleted: true; deletedTemplatesCount: number; detachedTemplatesCount: number }> {
    const plan = await StrengthRoutinePlanModel.findOne({ _id: planId, userId });
    if (!plan) {
      throw new HttpError(404, 'ROUTINE_PLAN_NOT_FOUND', {
        message: 'Rotina de treino não encontrada.',
      });
    }

    let deletedTemplatesCount = 0;
    let detachedTemplatesCount = 0;

    if (deleteTemplates) {
      const res = await StrengthRoutineModel.deleteMany({ userId, routinePlanId: planId });
      deletedTemplatesCount = res.deletedCount ?? 0;
    } else {
      const res = await StrengthRoutineModel.updateMany(
        { userId, routinePlanId: planId },
        { $set: { routinePlanId: null } }
      );
      detachedTemplatesCount = res.modifiedCount ?? 0;
    }

    await plan.deleteOne();
    await invalidateUserDomainCaches(userId).catch(() => {});

    return {
      deleted: true,
      deletedTemplatesCount,
      detachedTemplatesCount,
    };
  }

  async linkRoutineToSchedule(
    userId: string,
    planId: string,
    input: LinkRoutineToScheduleInput
  ): Promise<{ updatedWeekdays: number[] }> {
    const plan = await StrengthRoutinePlanModel.findOne({ _id: planId, userId });
    if (!plan) {
      throw new HttpError(404, 'ROUTINE_PLAN_NOT_FOUND', {
        message: 'Rotina de treino não encontrada.',
      });
    }

    const templateIds = Array.from(new Set(input.mapping.map((m) => m.templateId)));
    const templates = await StrengthRoutineModel.find(trustedFilter({
      _id: { $in: templateIds },
      userId,
    }));
    const byId = new Map(templates.map((t) => [t._id.toString(), t]));

    for (const tid of templateIds) {
      if (!byId.has(tid)) {
        throw new HttpError(404, 'ROUTINE_NOT_FOUND', {
          message: 'Ficha de treino não encontrada.',
        });
      }
    }

    let schedule = await WeeklyScheduleModel.findOne({ userId });
    if (!schedule) {
      schedule = await WeeklyScheduleModel.create({
        userId,
        days: Array.from({ length: 7 }, (_, weekday) => ({
          weekday,
          isRestDay: false,
          workouts: [],
        })),
      });
    }

    const updatedWeekdays: number[] = [];
    for (const item of input.mapping) {
      const tpl = byId.get(item.templateId)!;
      let day = schedule.days.find((d) => d.weekday === item.weekday);
      if (!day) {
        day = { weekday: item.weekday, isRestDay: false, workouts: [] } as any;
        schedule.days.push(day as any);
      }
      day!.isRestDay = false;

      // Remove musculação vinculada anteriormente à mesma ficha ou substitui musculação sem ficha
      const existingIdx = day!.workouts.findIndex(
        (w) => w.sportKey === 'strength' && (w.routineId === item.templateId || !w.routineId)
      );
      const workoutPayload = {
        id: existingIdx >= 0 ? day!.workouts[existingIdx].id : randomUUID(),
        sportKey: 'strength' as const,
        title: tpl.name,
        routineId: tpl._id.toString(),
        routineName: tpl.name,
        targetDurationMinutes:
          tpl.estimatedMinutes ??
          (tpl.exercises?.length ? estimateTemplateMinutes(tpl.exercises) : 50),
      };

      if (existingIdx >= 0) {
        day!.workouts[existingIdx] = workoutPayload as any;
      } else {
        day!.workouts.push(workoutPayload as any);
      }
      updatedWeekdays.push(item.weekday);
    }

    schedule.markModified('days');
    await schedule.save();
    await invalidateUserDomainCaches(userId).catch(() => {});

    return { updatedWeekdays: Array.from(new Set(updatedWeekdays)) };
  }

  // ==========================================
  // FICHAS DE TREINO (TEMPLATES)
  // ==========================================

  async listTemplates(
    userId: string,
    filter?: { routinePlanId?: string; standalone?: boolean }
  ): Promise<StrengthTemplateDTO[]> {
    const query: Record<string, unknown> = { userId };
    if (filter?.standalone) {
      query.$or = [{ routinePlanId: null }, { routinePlanId: { $exists: false } }];
    } else if (filter?.routinePlanId) {
      query.routinePlanId = filter.routinePlanId;
    }

    const docs = await StrengthRoutineModel.find(trustedFilter(query)).sort({
      lastUsedAt: -1,
      updatedAt: -1,
    });
    return docs.map(mapTemplateDoc);
  }

  async getTemplateById(
    userId: string,
    templateId: string
  ): Promise<StrengthTemplateDTO> {
    const doc = await StrengthRoutineModel.findOne({ _id: templateId, userId });
    if (!doc) {
      throw new HttpError(404, 'ROUTINE_NOT_FOUND', {
        message: 'Ficha de treino não encontrada.',
      });
    }
    return mapTemplateDoc(doc);
  }

  async createTemplate(
    userId: string,
    input: CreateStrengthTemplateInput
  ): Promise<StrengthTemplateDTO> {
    let exercises: StrengthRoutineExerciseTemplate[] = input.exercises ?? [];

    if (input.sessionId && exercises.length === 0) {
      const sourceSession = await strengthSessionRepository.findByIdOrFail(
        userId,
        input.sessionId
      );
      const includeStimulus = input.includeStimulus !== false;
      const filtered = (sourceSession.exercises || []).filter(
        (ex) => includeStimulus || ex.role !== 'stimulus'
      );
      exercises = filtered.map((ex, idx) => {
        const validSets = (ex.sets || []).filter((s) => s.status === 'completed');
        const setsSource = validSets.length > 0 ? validSets : ex.sets || [];
        return {
          exerciseKey: ex.exerciseKey,
          exerciseNameSnapshot: ex.exerciseNameSnapshot,
          primaryMuscleGroup: ex.primaryMuscleGroup,
          equipment: ex.equipment,
          order: idx,
          role: ex.role ?? 'primary',
          stimulusGoal: ex.stimulusGoal,
          defaultRestSeconds: setsSource[0]?.restSeconds ?? 90,
          notes: ex.notes,
          sets: setsSource.map((s, sIdx) => ({
            setNumber: sIdx + 1,
            type: s.type ?? 'working',
            reps: s.reps,
            load: s.load,
            loadUnit: s.loadUnit ?? 'kg',
            restSeconds: s.restSeconds,
          })),
        };
      });
    }

    let targetPlan: IStrengthRoutinePlanDocument | null = null;
    if (input.routinePlanId) {
      targetPlan = await StrengthRoutinePlanModel.findOne({
        _id: input.routinePlanId,
        userId,
      });
      if (!targetPlan) {
        throw new HttpError(404, 'ROUTINE_PLAN_NOT_FOUND', {
          message: 'Rotina de treino não encontrada.',
        });
      }
    }

    const estimatedMinutes =
      input.estimatedMinutes ??
      (exercises.length > 0 ? estimateTemplateMinutes(exercises) : undefined);

    const doc = await StrengthRoutineModel.create({
      userId,
      routinePlanId: targetPlan ? targetPlan._id.toString() : null,
      code: input.code?.trim().toUpperCase(),
      name: input.name.trim(),
      description: input.description?.trim(),
      estimatedMinutes,
      preferredWeekdays: input.preferredWeekdays ?? [],
      exercises: exercises.map((ex, idx) => ({ ...ex, order: idx })),
      timesCompleted: 0,
    });

    if (targetPlan) {
      const tid = doc._id.toString();
      if (!targetPlan.templateOrder.includes(tid)) {
        targetPlan.templateOrder.push(tid);
        await targetPlan.save();
      }
    }

    await invalidateUserDomainCaches(userId).catch(() => {});
    return mapTemplateDoc(doc);
  }

  async updateTemplate(
    userId: string,
    templateId: string,
    input: UpdateStrengthTemplateInput
  ): Promise<StrengthTemplateDTO> {
    const doc = await StrengthRoutineModel.findOne({ _id: templateId, userId });
    if (!doc) {
      throw new HttpError(404, 'ROUTINE_NOT_FOUND', {
        message: 'Ficha de treino não encontrada.',
      });
    }

    const prevPlanId = doc.routinePlanId ?? null;

    if (input.name !== undefined) doc.name = input.name.trim();
    if (input.code !== undefined) {
      doc.code = input.code ? input.code.trim().toUpperCase() : undefined;
    }
    if (input.description !== undefined) {
      doc.description = input.description ? input.description.trim() : undefined;
    }
    if (input.preferredWeekdays !== undefined) {
      doc.preferredWeekdays = input.preferredWeekdays;
    }
    if (input.exercises !== undefined) {
      doc.exercises = input.exercises.map((ex, idx) => ({ ...ex, order: idx }));
      doc.markModified('exercises');
      doc.estimatedMinutes =
        input.estimatedMinutes ??
        (doc.exercises.length > 0 ? estimateTemplateMinutes(doc.exercises) : undefined);
    } else if (input.estimatedMinutes !== undefined) {
      doc.estimatedMinutes = input.estimatedMinutes;
    }

    // Movimentação entre rotinas (ou para Fichas Avulsas)
    if (input.routinePlanId !== undefined && input.routinePlanId !== prevPlanId) {
      const nextPlanId = input.routinePlanId ?? null;
      if (nextPlanId) {
        const nextPlan = await StrengthRoutinePlanModel.findOne({
          _id: nextPlanId,
          userId,
        });
        if (!nextPlan) {
          throw new HttpError(404, 'ROUTINE_PLAN_NOT_FOUND', {
            message: 'Rotina de destino não encontrada.',
          });
        }
        if (!nextPlan.templateOrder.includes(templateId)) {
          nextPlan.templateOrder.push(templateId);
          await nextPlan.save();
        }
      }

      if (prevPlanId) {
        const prevPlan = await StrengthRoutinePlanModel.findOne({
          _id: prevPlanId,
          userId,
        });
        if (prevPlan) {
          prevPlan.templateOrder = prevPlan.templateOrder.filter((id) => id !== templateId);
          if (prevPlan.lastCompletedTemplateId === templateId) {
            prevPlan.lastCompletedTemplateId = null;
          }
          await prevPlan.save();
        }
      }

      doc.routinePlanId = nextPlanId;
    }

    await doc.save();
    await invalidateUserDomainCaches(userId).catch(() => {});
    return mapTemplateDoc(doc);
  }

  async duplicateTemplate(
    userId: string,
    templateId: string
  ): Promise<StrengthTemplateDTO> {
    const source = await StrengthRoutineModel.findOne({ _id: templateId, userId });
    if (!source) {
      throw new HttpError(404, 'ROUTINE_NOT_FOUND', {
        message: 'Ficha de treino não encontrada.',
      });
    }

    const baseName = source.name.slice(0, 50);
    const cloned = await StrengthRoutineModel.create({
      userId,
      routinePlanId: source.routinePlanId ?? null,
      code: source.code,
      name: `${baseName} (Cópia)`.slice(0, 60),
      description: source.description,
      estimatedMinutes: source.estimatedMinutes,
      preferredWeekdays: source.preferredWeekdays ?? [],
      exercises: (source.exercises ?? []).map((ex: any, idx: number) => ({
        exerciseKey: ex.exerciseKey,
        exerciseNameSnapshot: ex.exerciseNameSnapshot,
        primaryMuscleGroup: ex.primaryMuscleGroup,
        equipment: ex.equipment,
        order: idx,
        role: ex.role ?? 'primary',
        stimulusGoal: ex.stimulusGoal,
        defaultRestSeconds: ex.defaultRestSeconds,
        notes: ex.notes,
        sets: (ex.sets ?? []).map((s: any, sIdx: number) => ({
          setNumber: sIdx + 1,
          type: s.type ?? 'working',
          reps: s.reps,
          targetRepsMin: s.targetRepsMin,
          targetRepsMax: s.targetRepsMax,
          load: s.load,
          loadUnit: s.loadUnit ?? 'kg',
          targetRpe: s.targetRpe,
          restSeconds: s.restSeconds,
        })),
      })),
      timesCompleted: 0,
    });

    if (source.routinePlanId) {
      const plan = await StrengthRoutinePlanModel.findOne({
        _id: source.routinePlanId,
        userId,
      });
      if (plan) {
        const idx = plan.templateOrder.indexOf(templateId);
        const clonedId = cloned._id.toString();
        if (idx >= 0) {
          plan.templateOrder.splice(idx + 1, 0, clonedId);
        } else {
          plan.templateOrder.push(clonedId);
        }
        await plan.save();
      }
    }

    await invalidateUserDomainCaches(userId).catch(() => {});
    return mapTemplateDoc(cloned);
  }

  async deleteTemplate(userId: string, templateId: string): Promise<void> {
    const doc = await StrengthRoutineModel.findOneAndDelete({ _id: templateId, userId });
    if (!doc) {
      throw new HttpError(404, 'ROUTINE_NOT_FOUND', {
        message: 'Ficha de treino não encontrada.',
      });
    }

    if (doc.routinePlanId) {
      const plan = await StrengthRoutinePlanModel.findOne({
        _id: doc.routinePlanId,
        userId,
      });
      if (plan) {
        plan.templateOrder = plan.templateOrder.filter((id) => id !== templateId);
        if (plan.lastCompletedTemplateId === templateId) {
          plan.lastCompletedTemplateId = null;
        }
        await plan.save();
      }
    }

    await invalidateUserDomainCaches(userId).catch(() => {});
  }

  /**
   * Atualiza metadados da ficha e avança a fila da rotina ao concluir uma sessão iniciada a partir dela.
   */
  async onSessionCompletedWithTemplate(
    userId: string,
    templateId: string,
    routinePlanId: string | undefined,
    finishedAt: Date
  ): Promise<void> {
    const tpl = await StrengthRoutineModel.findOneAndUpdate(
      { _id: templateId, userId },
      {
        $set: { lastExecutedAt: finishedAt, lastUsedAt: finishedAt },
        $inc: { timesCompleted: 1 },
      },
      { new: true }
    );

    const targetPlanId = routinePlanId ?? tpl?.routinePlanId ?? null;
    if (targetPlanId) {
      await StrengthRoutinePlanModel.updateOne(
        { _id: targetPlanId, userId },
        { $set: { lastCompletedTemplateId: templateId } }
      );
    }
  }
}

export const strengthRoutineService = new StrengthRoutineService();
