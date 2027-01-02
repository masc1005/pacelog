import { randomUUID } from 'crypto';
import { ActiveStrengthSessionModel } from './strength-session.model.js';
import { StrengthRoutineModel, type IStrengthRoutineDocument } from './strength-routine.model.js';
import { strengthRoutineService } from './strength-routine.service.js';
import { strengthSessionRepository } from './strength-session.repository.js';
import { computeFinalMetrics } from './strength-session.metrics.js';
import { mapInjuryRegionToBlockedMuscleGroups } from './strength-ai.service.js';
import { HttpError } from '../../utils/httpError.js';
import { logger } from '../../utils/logger.js';
import { scopedFilter } from '../../utils/scopedQuery.js';
import { trustedFilter } from '../../utils/trustedFilter.js';
import { invalidateUserDomainCaches } from '../../utils/userDomainCache.js';
import { cache } from '../../config/cache.js';
import { InjuryModel } from '../injuries/injury.model.js';
import { DailyReadinessModel } from '../readiness/readiness.model.js';
import { BossGateProgressModel } from '../ranking/boss-gate.model.js';
import { bossGateService } from '../ranking/boss-gate.service.js';
import {
  StrengthSessionNotActiveError,
  StrengthExerciseNotFoundError,
  StrengthSetNotFoundError,
  StrengthSessionNoExercisesError,
  StrengthSessionVersionConflictError,
} from './strength-session.errors.js';
import type {
  StartStrengthSessionInput,
  CreateStrengthRoutineInput,
  AddExerciseInput,
  PatchExerciseInput,
  ReplaceExerciseInput,
  AddSetInput,
  CompleteSetInput,
  EditSetInput,
  UpdateCompletedExerciseSetsInput,
  FinishSessionInput,
  PatchSessionInput,
  StrengthRoutineExerciseTemplate,
  ExerciseProgressionGuide,
  SessionBattleSnapshot,
  SessionBattleResultSummary,
  BossDefeatedEventDTO,
} from '@pacelog/shared';
import {
  computeStrengthSessionRpeMetrics,
  computeExerciseProgressionTarget,
  computeShadowDelta,
  evaluateBossStrikes,
  reorderExercises,
} from '@pacelog/shared';
import type { IActiveStrengthSessionDocument } from './strength-session.model.js';
import type { ListStrengthSessionsQuery } from './strength-session.schemas.js';

const repo = strengthSessionRepository;

function toPlainSubdoc<T>(value: T): T {
  if (value && typeof (value as any).toObject === 'function') {
    return (value as any).toObject({ depopulate: true, virtuals: false }) as T;
  }
  return value;
}

function formatDayMonthBr(date: Date | string): string {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

function normalizeMuscleKey(value?: string | null): string {
  return (value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export class StrengthSessionService {
  // ==========================================
  // INICIAR SESSÃO (com suporte a Ficha/Routine, IA Personal + Ghost Values)
  // ==========================================

  async startSession(
    userId: string,
    input: StartStrengthSessionInput
  ): Promise<IActiveStrengthSessionDocument> {
    await repo.assertNoActiveSession(userId);

    const preloadedExercises: any[] = [];
    let routineNotes = input.notes;
    let sourceExercises: StrengthRoutineExerciseTemplate[] = [];
    let templateId: string | undefined;
    let routinePlanId: string | undefined;

    if (input.routineId) {
      const routine = await StrengthRoutineModel.findOne({
        _id: input.routineId,
        userId,
      });

      if (!routine) {
        throw new HttpError(404, 'ROUTINE_NOT_FOUND', {
          message: 'Ficha de treino não encontrada.',
        });
      }

      templateId = routine._id.toString();
      routinePlanId = routine.routinePlanId ?? undefined;
      sourceExercises = routine.exercises || [];
      if (!routineNotes && routine.name) {
        routineNotes = `Ficha: ${routine.name}`;
      }
      routine.lastUsedAt = new Date();
      await routine.save();
    } else if (input.exercises && input.exercises.length > 0) {
      sourceExercises = input.exercises;
    }

    if (sourceExercises.length > 0) {
      const mapped = await this.buildPreloadedExercisesWithGhostValues(userId, sourceExercises);
      preloadedExercises.push(...mapped);
    }

    const { progressionGuides, battleSnapshot } =
      await this.buildSessionGuidesAndBattleSnapshot(
        userId,
        preloadedExercises,
        templateId,
        sourceExercises
      );

    const session = await ActiveStrengthSessionModel.create({
      userId,
      sportKey: 'strength',
      status: 'active',
      startedAt: input.startedAt ? new Date(input.startedAt) : new Date(),
      lastActivityAt: new Date(),
      totalPausedSeconds: 0,
      exercises: preloadedExercises,
      progressionGuides,
      battleSnapshot,
      notes: routineNotes,
      templateId,
      routinePlanId,
      clientVersion: 0,
      processedOperationIds: input.operationId ? [input.operationId] : [],
    });

    return session;
  }

  async applyWorkoutTemplateToActiveSession(
    userId: string,
    sessionId: string,
    exercises: StrengthRoutineExerciseTemplate[],
    notes?: string
  ): Promise<IActiveStrengthSessionDocument> {
    const session = await repo.findByIdOrFail(userId, sessionId);
    this.assertIsEditable(session);

    const preloaded = await this.buildPreloadedExercisesWithGhostValues(
      userId,
      exercises,
      session.exercises.length
    );

    session.exercises.push(...preloaded);
    session.exercises.forEach((e, i) => (e.order = i));
    if (notes && !session.notes) {
      session.notes = notes;
    }

    const plainExercises = session.exercises.map((e) => toPlainSubdoc(e));
    const { progressionGuides, battleSnapshot } =
      await this.buildSessionGuidesAndBattleSnapshot(
        userId,
        plainExercises,
        session.templateId,
        exercises
      );
    session.progressionGuides = progressionGuides;
    if (!session.battleSnapshot || session.battleSnapshot.strikesStatus === 'idle') {
      session.battleSnapshot = battleSnapshot;
      session.markModified('battleSnapshot');
    }
    session.markModified('progressionGuides');

    session.clientVersion += 1;
    session.lastActivityAt = new Date();

    return session.save();
  }

  private async buildSessionGuidesAndBattleSnapshot(
    userId: string,
    exercises: readonly any[],
    templateId?: string,
    sourceTemplates?: readonly StrengthRoutineExerciseTemplate[]
  ): Promise<{
    progressionGuides: ExerciseProgressionGuide[];
    battleSnapshot: SessionBattleSnapshot;
  }> {
    const todayKey = new Date().toISOString().slice(0, 10);
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [
      previousTemplateSession,
      recentSessions,
      activeInjuries,
      latestReadiness,
      bossProgress,
    ] = await Promise.all([
      templateId
        ? ActiveStrengthSessionModel.findOne(
            trustedFilter(scopedFilter(userId, { status: 'completed', templateId }))
          )
            .sort({ startedAt: -1 })
            .select('startedAt exercises')
            .lean()
            .catch(() => null)
        : Promise.resolve(null),
      ActiveStrengthSessionModel.find(
        trustedFilter(scopedFilter(userId, { status: 'completed' }))
      )
        .sort({ startedAt: -1 })
        .limit(25)
        .select('startedAt exercises')
        .lean()
        .catch(() => []),
      InjuryModel.find(
        trustedFilter(
          scopedFilter(userId, {
            status: { $in: ['active', 'recovering'] },
            severity: { $gte: 4 },
          })
        )
      )
        .select('region severity status')
        .lean()
        .catch(() => []),
      DailyReadinessModel.findOne(
        trustedFilter(
          scopedFilter(userId, {
            $or: [{ dateKey: todayKey }, { createdAt: { $gte: twentyFourHoursAgo } }],
          })
        )
      )
        .sort({ dateKey: -1, updatedAt: -1 })
        .select('readinessScore dateKey')
        .lean()
        .catch(() => null),
      BossGateProgressModel.findOne({ userId })
        .select('activeBoss')
        .lean()
        .catch(() => null),
    ]);

    const blockedMuscleReasons = new Map<string, string>();
    for (const injury of activeInjuries as any[]) {
      const regionLabel = String(injury.region ?? '').trim();
      const muscles = mapInjuryRegionToBlockedMuscleGroups(regionLabel);
      for (const m of muscles) {
        const key = normalizeMuscleKey(m);
        if (key && !blockedMuscleReasons.has(key)) {
          blockedMuscleReasons.set(
            key,
            regionLabel
              ? `Proteção ativa na região (${regionLabel})`
              : 'Proteção de região sensível ativa'
          );
        }
      }
    }

    const readinessScore =
      latestReadiness && Number.isFinite(Number((latestReadiness as any).readinessScore))
        ? Number((latestReadiness as any).readinessScore)
        : null;
    const readinessShieldActive = readinessScore !== null && readinessScore < 50;

    // Últimas séries válidas concluídas por exerciseKey (prioriza execução da mesma ficha se existir)
    const latestValidSetsByKey = new Map<string, any[]>();
    const sessionsOrdered = [
      ...(previousTemplateSession ? [previousTemplateSession] : []),
      ...(recentSessions as any[]),
    ];

    for (const past of sessionsOrdered) {
      for (const ex of past?.exercises ?? []) {
        if (!ex?.exerciseKey || latestValidSetsByKey.has(ex.exerciseKey)) continue;
        const completedValid = (ex.sets ?? []).filter(
          (s: any) => s.status === 'completed' && s.type !== 'warmup' && s.type !== 'prep'
        );
        if (completedValid.length > 0) {
          latestValidSetsByKey.set(ex.exerciseKey, completedValid);
        }
      }
    }

    const templateByKey = new Map<string, StrengthRoutineExerciseTemplate>();
    for (const tpl of sourceTemplates ?? []) {
      if (tpl?.exerciseKey && !templateByKey.has(tpl.exerciseKey)) {
        templateByKey.set(tpl.exerciseKey, tpl);
      }
    }

    const progressionGuides: ExerciseProgressionGuide[] = (exercises ?? []).map((rawEx) => {
      const ex = toPlainSubdoc(rawEx);
      const tpl = templateByKey.get(ex.exerciseKey);
      const workingTplSet = (tpl?.sets ?? []).find(
        (s) => s.type !== 'warmup' && s.type !== 'prep'
      );
      const muscleKey = normalizeMuscleKey(ex.primaryMuscleGroup);
      const injuryReason = muscleKey ? (blockedMuscleReasons.get(muscleKey) ?? null) : null;

      return computeExerciseProgressionTarget({
        exerciseId: ex.id,
        exerciseKey: ex.exerciseKey,
        exerciseName: ex.exerciseNameSnapshot,
        primaryMuscleGroup: ex.primaryMuscleGroup,
        equipment: ex.equipment,
        lastValidSets: latestValidSetsByKey.get(ex.exerciseKey) ?? [],
        targetRepsMin: workingTplSet?.targetRepsMin ?? workingTplSet?.reps ?? null,
        targetRepsMax: workingTplSet?.targetRepsMax ?? workingTplSet?.reps ?? null,
        hasActiveInjuryOnMuscle: Boolean(injuryReason),
        injuryReason,
        readinessScore,
      });
    });

    // Volume de referência do Modo Sombra (mesma ficha anterior ou soma histórica dos exercícios)
    let shadowReferenceVolumeKg = 0;
    let shadowSourceLabel: string | null = null;
    if (previousTemplateSession && Array.isArray((previousTemplateSession as any).exercises)) {
      const prevShadow = computeShadowDelta((previousTemplateSession as any).exercises, 0);
      shadowReferenceVolumeKg = prevShadow.currentValidVolumeKg;
      const dateLabel = formatDayMonthBr((previousTemplateSession as any).startedAt);
      shadowSourceLabel = dateLabel ? `Última vez (${dateLabel})` : 'Última execução da ficha';
    } else {
      shadowReferenceVolumeKg = Math.round(
        progressionGuides.reduce((acc, g) => acc + (g.lastValidVolumeKg || 0), 0)
      );
      shadowSourceLabel = shadowReferenceVolumeKg > 0 ? 'Histórico anterior' : null;
    }

    // Montagem do Battle Snapshot a partir do Guardião ativo
    const activeBoss = (bossProgress as any)?.activeBoss ?? null;
    let battleSnapshot: SessionBattleSnapshot;

    if (activeBoss) {
      const drawnSports: string[] = Array.isArray(activeBoss.drawnSports)
        ? activeBoss.drawnSports
        : [];
      const isDirect = drawnSports.includes('strength');
      const mode = isDirect ? 'direct' : 'flank';
      const initialHpPct = Math.max(
        0,
        Math.min(100, Math.round(Number(activeBoss.hpRemainingPercent ?? 100)))
      );

      battleSnapshot = {
        mode,
        bossGateId: activeBoss.id ?? null,
        bossName: activeBoss.bossName || 'Guardião do Patamar',
        bossSubtitle: activeBoss.bossTitle || '',
        bossSportSlug: drawnSports[0] ?? null,
        bossUniverse: activeBoss.universe ?? null,
        bossEra: activeBoss.era ?? null,
        initialHpPct,
        maxSessionDamageCapPct: isDirect ? 25 : 15,
        minFloorHpPct: isDirect ? 0 : 1,
        healPerMissedStrikePct: isDirect ? 3 : 1,
        maxSessionHealCapPct: isDirect ? 9 : 3,
        readinessShieldActive,
        maxSessionBonusXp: 0,
        shadowReferenceVolumeKg,
        shadowSourceLabel,
        strikesStatus: 'idle',
        generatedAt: null,
        strikes: [],
        appliedAt: null,
      };
    } else {
      battleSnapshot = {
        mode: 'xp_shadow',
        bossGateId: null,
        bossName: 'Sombra de Treino',
        bossSubtitle: 'Desafios táticos de XP bônus',
        bossSportSlug: 'strength',
        bossUniverse: null,
        bossEra: null,
        initialHpPct: 0,
        maxSessionDamageCapPct: 0,
        minFloorHpPct: 0,
        healPerMissedStrikePct: 0,
        maxSessionHealCapPct: 0,
        readinessShieldActive,
        maxSessionBonusXp: 40,
        shadowReferenceVolumeKg,
        shadowSourceLabel,
        strikesStatus: 'idle',
        generatedAt: null,
        strikes: [],
        appliedAt: null,
      };
    }

    return { progressionGuides, battleSnapshot };
  }

  async ensureSessionBattleSnapshot(userId: string, sessionId: string): Promise<void> {
    const session = await repo.findByIdOrFail(userId, sessionId);
    if (!['active', 'paused', 'finishing'].includes(session.status)) return;

    const plainExercises = (session.exercises ?? []).map((e) => toPlainSubdoc(e));
    const existingGuides = (session.progressionGuides ?? []).map((g) => toPlainSubdoc(g));
    const missingGuides =
      !session.battleSnapshot ||
      plainExercises.some((ex) => !existingGuides.some((g) => g.exerciseId === ex.id));

    if (!missingGuides) return;

    const { progressionGuides, battleSnapshot } =
      await this.buildSessionGuidesAndBattleSnapshot(userId, plainExercises, session.templateId);

    session.progressionGuides = progressionGuides;
    if (!session.battleSnapshot) {
      session.battleSnapshot = battleSnapshot;
    } else if (session.battleSnapshot.strikesStatus === 'idle' && !session.templateId) {
      session.battleSnapshot.shadowReferenceVolumeKg = battleSnapshot.shadowReferenceVolumeKg;
      session.battleSnapshot.shadowSourceLabel = battleSnapshot.shadowSourceLabel;
    }
    session.markModified('progressionGuides');
    session.markModified('battleSnapshot');
    await session.save();
  }

  private async buildPreloadedExercisesWithGhostValues(
    userId: string,
    sourceExercises: StrengthRoutineExerciseTemplate[],
    startOrder = 0
  ): Promise<any[]> {
    const recentSessions = await ActiveStrengthSessionModel.find({
      userId,
      status: 'completed',
    })
      .sort({ startedAt: -1 })
      .limit(20);

    const latestCompletedSetsByExercise = new Map<string, any[]>();
    for (const past of recentSessions) {
      for (const ex of past.exercises || []) {
        if (!latestCompletedSetsByExercise.has(ex.exerciseKey)) {
          const completedSets = (ex.sets || []).filter((s) => s.status === 'completed');
          if (completedSets.length > 0) {
            latestCompletedSetsByExercise.set(ex.exerciseKey, completedSets);
          }
        }
      }
    }

    const preloadedExercises: any[] = [];
    for (let idx = 0; idx < sourceExercises.length; idx++) {
      const exTemplate = sourceExercises[idx];
      const recentSets = latestCompletedSetsByExercise.get(exTemplate.exerciseKey);
      const templateSets = exTemplate.sets?.length
        ? exTemplate.sets
        : [{ setNumber: 1, type: 'working' as const, loadUnit: 'kg' as const }];

      const mappedSets = templateSets.map((s, sIdx) => {
        const ghostSet = recentSets?.[sIdx] ?? recentSets?.[recentSets.length - 1];
        return {
          id: randomUUID(),
          setNumber: sIdx + 1,
          status: 'planned' as const,
          type: s.type ?? 'working',
          reps: s.reps ?? s.targetRepsMin ?? ghostSet?.reps,
          load: s.load ?? ghostSet?.load,
          loadUnit: ghostSet?.loadUnit ?? s.loadUnit ?? 'kg',
          restSeconds: s.restSeconds ?? exTemplate.defaultRestSeconds,
          rpe: s.targetRpe ?? undefined,
        };
      });

      preloadedExercises.push({
        id: randomUUID(),
        exerciseKey: exTemplate.exerciseKey,
        exerciseNameSnapshot: exTemplate.exerciseNameSnapshot,
        primaryMuscleGroup: exTemplate.primaryMuscleGroup,
        equipment: exTemplate.equipment,
        order: startOrder + idx,
        role: exTemplate.role ?? 'primary',
        stimulusGoal: exTemplate.stimulusGoal,
        notes: exTemplate.notes,
        sets: mappedSets,
      });
    }

    return preloadedExercises;
  }

  // ==========================================
  // ROTINAS / FICHAS DE TREINO (TEMPLATES)
  // ==========================================

  async listRoutines(userId: string): Promise<IStrengthRoutineDocument[]> {
    return StrengthRoutineModel.find({ userId }).sort({ lastUsedAt: -1, updatedAt: -1 });
  }

  async createRoutine(
    userId: string,
    input: CreateStrengthRoutineInput
  ): Promise<IStrengthRoutineDocument> {
    let exercises: StrengthRoutineExerciseTemplate[] = input.exercises ?? [];

    if (input.sessionId && exercises.length === 0) {
      const sourceSession = await repo.findByIdOrFail(userId, input.sessionId);
      const includeStimulus = input.includeStimulus !== false;
      const filteredExercises = (sourceSession.exercises || []).filter(
        (ex) => includeStimulus || ex.role !== 'stimulus'
      );
      exercises = filteredExercises.map((ex, idx) => {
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

    if (exercises.length === 0) {
      throw new HttpError(400, 'ROUTINE_NO_EXERCISES', {
        message: 'A ficha de treino precisa ter ao menos 1 exercício.',
      });
    }

    return StrengthRoutineModel.create({
      userId,
      name: input.name.trim(),
      description: input.description?.trim(),
      exercises,
    });
  }

  async deleteRoutine(userId: string, routineId: string): Promise<void> {
    const deleted = await StrengthRoutineModel.findOneAndDelete({
      _id: routineId,
      userId,
    });
    if (!deleted) {
      throw new HttpError(404, 'ROUTINE_NOT_FOUND', {
        message: 'Ficha de treino não encontrada.',
      });
    }
  }

  // ==========================================
  // SESSÃO ATIVA
  // ==========================================

  async getActiveSession(
    userId: string
  ): Promise<IActiveStrengthSessionDocument | null> {
    const active = await repo.findActive(userId);
    if (!active) return null;

    if (!active.battleSnapshot) {
      const plainExercises = (active.exercises ?? []).map((e) => toPlainSubdoc(e));
      const { progressionGuides, battleSnapshot } =
        await this.buildSessionGuidesAndBattleSnapshot(userId, plainExercises, active.templateId);
      active.progressionGuides = progressionGuides;
      active.battleSnapshot = battleSnapshot;
      active.markModified('progressionGuides');
      active.markModified('battleSnapshot');
      await active.save();
    }

    return active;
  }

  async getSessionById(
    userId: string,
    sessionId: string
  ): Promise<IActiveStrengthSessionDocument> {
    return repo.findByIdOrFail(userId, sessionId);
  }

  async listCompletedSessions(userId: string, query: ListStrengthSessionsQuery) {
    return repo.listCompleted(userId, query.page, query.limit);
  }

  // ==========================================
  // PAUSAR / RETOMAR
  // ==========================================

  async pauseSession(
    userId: string,
    sessionId: string
  ): Promise<IActiveStrengthSessionDocument> {
    const session = await repo.findByIdOrFail(userId, sessionId);

    if (session.status !== 'active') {
      throw new StrengthSessionNotActiveError(session.status);
    }

    session.status = 'paused';
    session.pausedAt = new Date();
    session.lastActivityAt = new Date();

    return session.save();
  }

  async resumeSession(
    userId: string,
    sessionId: string
  ): Promise<IActiveStrengthSessionDocument> {
    const session = await repo.findByIdOrFail(userId, sessionId);

    if (session.status !== 'paused') {
      throw new StrengthSessionNotActiveError(session.status);
    }

    const pausedAt = session.pausedAt;
    if (pausedAt) {
      const pausedSeconds = Math.round(
        (Date.now() - pausedAt.getTime()) / 1000
      );
      session.totalPausedSeconds += pausedSeconds;
      session.pausedAt = undefined;
    }

    session.status = 'active';
    session.lastActivityAt = new Date();

    return session.save();
  }

  // ==========================================
  // EXERCÍCIOS
  // ==========================================

  async addExercise(
    userId: string,
    sessionId: string,
    input: AddExerciseInput
  ): Promise<IActiveStrengthSessionDocument> {
    const session = await repo.findByIdOrFail(userId, sessionId);
    this.assertIsEditable(session);

    // Idempotência
    if (repo.isOperationProcessed(session, input.operationId)) {
      return session;
    }

    const order = input.order ?? session.exercises.length;
    const desiredId =
      input.id && !session.exercises.some((e) => e.id === input.id)
        ? input.id
        : randomUUID();

    session.exercises.push({
      id: desiredId,
      exerciseKey: input.exerciseKey,
      exerciseNameSnapshot: input.exerciseNameSnapshot,
      primaryMuscleGroup: input.primaryMuscleGroup,
      equipment: input.equipment,
      order,
      role: input.role ?? 'primary',
      stimulusGoal: input.stimulusGoal,
      sets: [],
    });

    // Reordenar para garantir consistência
    session.exercises.sort((a, b) => a.order - b.order);

    // Calcula micro-meta determinística para o exercício recém-adicionado
    try {
      const plainExercises = session.exercises.map((e) => toPlainSubdoc(e));
      const { progressionGuides, battleSnapshot } =
        await this.buildSessionGuidesAndBattleSnapshot(userId, plainExercises, session.templateId);
      session.progressionGuides = progressionGuides;
      session.markModified('progressionGuides');
      if (!session.battleSnapshot) {
        session.battleSnapshot = battleSnapshot;
        session.markModified('battleSnapshot');
      } else if (!session.templateId && session.battleSnapshot.strikesStatus === 'idle') {
        session.battleSnapshot.shadowReferenceVolumeKg = battleSnapshot.shadowReferenceVolumeKg;
        session.battleSnapshot.shadowSourceLabel = battleSnapshot.shadowSourceLabel;
        session.markModified('battleSnapshot');
      }
    } catch (err) {
      logger.warn('[StrengthSessionService] Falha ao atualizar guia determinístico ao adicionar exercício:', (err as Error)?.message);
    }

    session.clientVersion += 1;

    return repo.markOperationAndSave(session, input.operationId);
  }

  async patchExercise(
    userId: string,
    sessionId: string,
    exerciseId: string,
    input: PatchExerciseInput
  ): Promise<IActiveStrengthSessionDocument> {
    const session = await repo.findByIdOrFail(userId, sessionId);

    if (session.status === 'cancelled' || session.status === 'abandoned') {
      throw new StrengthSessionNotActiveError(session.status);
    }

    const exercise = session.exercises.find((e) => e.id === exerciseId);
    if (!exercise) throw new StrengthExerciseNotFoundError(exerciseId);

    if (input.role !== undefined) {
      exercise.role = input.role;
      if (input.role === 'primary' && input.stimulusGoal === undefined) {
        exercise.stimulusGoal = undefined;
      }
    }
    if (input.stimulusGoal !== undefined) {
      exercise.stimulusGoal = input.stimulusGoal ?? undefined;
    }
    if (input.notes !== undefined) {
      exercise.notes = input.notes;
    }

    session.markModified('exercises');
    session.clientVersion += 1;
    session.lastActivityAt = new Date();

    if (session.status === 'completed') {
      const metrics = computeFinalMetrics(session, session.finishedAt ?? new Date());
      session.totalSets = metrics.totalSets;
      session.completedSets = metrics.completedSets;
      session.totalReps = metrics.totalReps;
      session.totalVolumeKg = metrics.totalVolumeKg;
      session.primaryVolumeKg = metrics.primaryVolumeKg;
      session.stimulusVolumeKg = metrics.stimulusVolumeKg;
      session.primaryValidSets = metrics.primaryValidSets;
      session.stimulusValidSets = metrics.stimulusValidSets;
      session.primaryMuscleGroups = metrics.primaryMuscleGroups;
      session.estimatedOneRepMax = metrics.estimatedOneRepMax ?? undefined;
    }

    const saved = await session.save();

    if (saved.status === 'completed') {
      await this.syncToMainSessions(saved, saved.rpe, true);
      await this.invalidateUserCache(userId);
    }

    return saved;
  }

  /**
   * Substitui um exercício da sessão ativa no mesmo lugar (order/role preservados),
   * zerando todas as séries para `planned` e hidratando com cargas fantasma do novo exercício.
   * Nunca modifica a ficha/template original.
   */
  async replaceExercise(
    userId: string,
    sessionId: string,
    exerciseId: string,
    input: ReplaceExerciseInput
  ): Promise<IActiveStrengthSessionDocument> {
    const session = await repo.findByIdOrFail(userId, sessionId);
    this.assertIsEditable(session);

    // Idempotência
    if (repo.isOperationProcessed(session, input.operationId)) {
      return session;
    }

    const exercise = session.exercises.find((e) => e.id === exerciseId);
    if (!exercise) throw new StrengthExerciseNotFoundError(exerciseId);

    // Carrega última execução concluída do exercício substituto para hidratar cargas fantasma
    const previousSessionWithSub = await ActiveStrengthSessionModel.findOne({
      userId,
      status: 'completed',
      'exercises.exerciseKey': input.newExerciseKey,
    })
      .sort({ startedAt: -1 })
      .select('exercises')
      .lean()
      .catch(() => null);

    const prevSubExercise = (previousSessionWithSub as any)?.exercises?.find(
      (ex: any) => ex.exerciseKey === input.newExerciseKey
    );
    const prevCompletedWorkingSets = (prevSubExercise?.sets ?? []).filter(
      (s: any) => s.status === 'completed' && s.type !== 'warmup' && s.type !== 'prep'
    );
    const prevCompletedAnySets =
      prevCompletedWorkingSets.length > 0
        ? prevCompletedWorkingSets
        : (prevSubExercise?.sets ?? []).filter((s: any) => s.status === 'completed');

    const previousExerciseKey = exercise.exerciseKey;

    // Preserva a origem raiz da substituição; se reverter para o exercício original, limpa o metadado
    const rootOriginal = exercise.substitutedFrom
      ? {
          exerciseKey: exercise.substitutedFrom.exerciseKey,
          exerciseNameSnapshot: exercise.substitutedFrom.exerciseNameSnapshot,
        }
      : {
          exerciseKey: exercise.exerciseKey,
          exerciseNameSnapshot: exercise.exerciseNameSnapshot,
        };
    const isRevertingToOriginal = rootOriginal.exerciseKey === input.newExerciseKey;

    exercise.exerciseKey = input.newExerciseKey;
    exercise.exerciseNameSnapshot = input.newExerciseNameSnapshot;
    if (input.primaryMuscleGroup !== undefined) {
      exercise.primaryMuscleGroup = input.primaryMuscleGroup;
    }
    if (input.equipment !== undefined) {
      exercise.equipment = input.equipment;
    }
    exercise.substitutedFrom = isRevertingToOriginal
      ? undefined
      : {
          exerciseKey: rootOriginal.exerciseKey,
          exerciseNameSnapshot: rootOriginal.exerciseNameSnapshot,
          ...(input.reason ? { reason: input.reason } : {}),
        };

    // Zera todas as séries para planned, mantendo quantidade/tipos/descanso e hidratando carga fantasma do substituto
    let workingIndex = 0;
    exercise.sets = exercise.sets.map((s, idx) => {
      const isWarmupOrPrep = s.type === 'warmup' || s.type === 'prep';
      const ghostSet = !isWarmupOrPrep
        ? prevCompletedAnySets[workingIndex] ?? prevCompletedAnySets[prevCompletedAnySets.length - 1]
        : undefined;
      if (!isWarmupOrPrep) {
        workingIndex += 1;
      }

      return {
        id: randomUUID(),
        setNumber: idx + 1,
        status: 'planned',
        type: s.type,
        reps: ghostSet?.reps ?? s.reps,
        load: ghostSet?.load ?? undefined,
        loadUnit: ghostSet?.loadUnit ?? s.loadUnit ?? 'kg',
        restSeconds: s.restSeconds,
        durationSeconds: s.durationSeconds,
      };
    });

    session.markModified('exercises');

    // Recalcula o Guia de Sobrecarga Progressiva para o exercício substituto
    try {
      const plainExercises = session.exercises.map((e) => toPlainSubdoc(e));
      const { progressionGuides } = await this.buildSessionGuidesAndBattleSnapshot(
        userId,
        plainExercises,
        session.templateId
      );
      session.progressionGuides = progressionGuides;
      session.markModified('progressionGuides');
    } catch (err) {
      logger.warn(
        '[StrengthSessionService] Falha ao recalcular guia determinístico após substituição:',
        (err as Error)?.message
      );
    }

    // Remove eventual Boss Strike vinculado ao exercício substituído para evitar contra-ataque injusto
    if (session.battleSnapshot && Array.isArray(session.battleSnapshot.strikes)) {
      const filteredStrikes = session.battleSnapshot.strikes.filter(
        (strike) =>
          strike.exerciseEntryId !== exercise.id &&
          strike.exerciseId !== exercise.id &&
          strike.exerciseKey !== previousExerciseKey
      );
      if (filteredStrikes.length !== session.battleSnapshot.strikes.length) {
        session.battleSnapshot.strikes = filteredStrikes;
        session.markModified('battleSnapshot');
      }
    }

    session.clientVersion += 1;
    session.lastActivityAt = new Date();

    return repo.markOperationAndSave(session, input.operationId);
  }

  async removeExercise(
    userId: string,
    sessionId: string,
    exerciseId: string
  ): Promise<IActiveStrengthSessionDocument> {
    const session = await repo.findByIdOrFail(userId, sessionId);
    this.assertIsEditable(session);

    const index = session.exercises.findIndex((e) => e.id === exerciseId);
    if (index === -1) throw new StrengthExerciseNotFoundError(exerciseId);

    session.exercises.splice(index, 1);
    // Reindexar ordem
    session.exercises.forEach((e, i) => (e.order = i));
    session.clientVersion += 1;
    session.lastActivityAt = new Date();

    return session.save();
  }

  async reorderExercises(
    userId: string,
    sessionId: string,
    orderedIds: string[]
  ): Promise<IActiveStrengthSessionDocument> {
    const session = await repo.findByIdOrFail(userId, sessionId);
    this.assertIsEditable(session);

    // Valida que orderedIds contém exatamente os IDs presentes na sessão
    const existingIds = new Set(session.exercises.map((e) => e.id));
    const hasAll = orderedIds.length === existingIds.size && orderedIds.every((id) => existingIds.has(id));
    if (!hasAll) {
      throw new StrengthExerciseNotFoundError(
        orderedIds.find((id) => !existingIds.has(id)) ?? 'unknown'
      );
    }

    session.exercises = reorderExercises(session.exercises as any, orderedIds) as any;
    session.clientVersion += 1;
    session.lastActivityAt = new Date();

    return session.save();
  }

  // ==========================================
  // SÉRIES
  // ==========================================

  async addSet(
    userId: string,
    sessionId: string,
    input: AddSetInput
  ): Promise<IActiveStrengthSessionDocument> {
    const session = await repo.findByIdOrFail(userId, sessionId);
    this.assertIsEditable(session);

    if (repo.isOperationProcessed(session, input.operationId)) {
      return session;
    }

    const exercise = session.exercises.find((e) => e.id === input.exerciseId);
    if (!exercise) throw new StrengthExerciseNotFoundError(input.exerciseId);

    const setNumber = exercise.sets.length + 1;
    const desiredId =
      input.id && !exercise.sets.some((s) => s.id === input.id)
        ? input.id
        : randomUUID();

    exercise.sets.push({
      id: desiredId,
      setNumber,
      status: 'planned',
      type: input.type ?? 'working',
      reps: input.reps,
      load: input.load,
      loadUnit: input.loadUnit ?? 'kg',
      restSeconds: input.restSeconds,
      rir: input.rir,
      rpe: input.rpe ?? undefined,
      notes: input.notes,
    });

    session.clientVersion += 1;

    return repo.markOperationAndSave(session, input.operationId);
  }

  async completeSet(
    userId: string,
    sessionId: string,
    input: CompleteSetInput
  ): Promise<IActiveStrengthSessionDocument> {
    const now = new Date();
    const setOps: Record<string, unknown> = {
      'exercises.$[ex].sets.$[s].status': 'completed',
      'exercises.$[ex].sets.$[s].completedAt': now,
      lastActivityAt: now,
    };
    const unsetOps: Record<string, ''> = {};

    if (input.reps != null) setOps['exercises.$[ex].sets.$[s].reps'] = input.reps;
    if (input.load != null) setOps['exercises.$[ex].sets.$[s].load'] = input.load;
    if (input.loadUnit) setOps['exercises.$[ex].sets.$[s].loadUnit'] = input.loadUnit;
    if (input.rpe === null) {
      unsetOps['exercises.$[ex].sets.$[s].rpe'] = '';
    } else if (input.rpe !== undefined) {
      setOps['exercises.$[ex].sets.$[s].rpe'] = input.rpe;
    }
    if (input.rir != null) setOps['exercises.$[ex].sets.$[s].rir'] = input.rir;
    if (input.notes != null) setOps['exercises.$[ex].sets.$[s].notes'] = input.notes;

    const updateDoc: Record<string, unknown> = {
      $set: setOps,
      $inc: { clientVersion: 1 },
      $push: {
        processedOperationIds: {
          $each: [input.operationId],
          $slice: -200,
        },
      },
    };
    if (Object.keys(unsetOps).length > 0) {
      updateDoc.$unset = unsetOps;
    }

    const updated = await ActiveStrengthSessionModel.findOneAndUpdate(
      trustedFilter({
        _id: sessionId,
        userId,
        status: { $in: ['active', 'paused', 'finishing'] },
        processedOperationIds: { $ne: input.operationId },
        exercises: {
          $elemMatch: {
            id: input.exerciseId,
            'sets.id': input.setId,
          },
        },
      }),
      updateDoc,
      {
        new: true,
        arrayFilters: [{ 'ex.id': input.exerciseId }, { 's.id': input.setId }],
      }
    );

    if (updated) {
      return updated;
    }

    // Fallback de diagnóstico apenas se o filtro atômico não casou
    const session = await repo.findByIdOrFail(userId, sessionId);
    this.assertIsEditable(session);

    if (repo.isOperationProcessed(session, input.operationId)) {
      return session;
    }

    const exercise = session.exercises.find((e) => e.id === input.exerciseId);
    if (!exercise) throw new StrengthExerciseNotFoundError(input.exerciseId);
    throw new StrengthSetNotFoundError(input.setId);
  }

  async editSet(
    userId: string,
    sessionId: string,
    exerciseId: string,
    setId: string,
    input: EditSetInput
  ): Promise<IActiveStrengthSessionDocument> {
    const now = new Date();
    const setOps: Record<string, unknown> = {
      lastActivityAt: now,
    };
    const unsetOps: Record<string, ''> = {};

    if (input.status !== undefined) {
      setOps['exercises.$[ex].sets.$[s].status'] = input.status;
      if (input.status === 'completed') {
        setOps['exercises.$[ex].sets.$[s].completedAt'] = now;
      } else {
        unsetOps['exercises.$[ex].sets.$[s].completedAt'] = '';
      }
    }
    if (input.reps != null) setOps['exercises.$[ex].sets.$[s].reps'] = input.reps;
    if (input.load != null) setOps['exercises.$[ex].sets.$[s].load'] = input.load;
    if (input.loadUnit) setOps['exercises.$[ex].sets.$[s].loadUnit'] = input.loadUnit;
    if (input.type) setOps['exercises.$[ex].sets.$[s].type'] = input.type;
    if (input.rpe === null) {
      unsetOps['exercises.$[ex].sets.$[s].rpe'] = '';
    } else if (input.rpe !== undefined) {
      setOps['exercises.$[ex].sets.$[s].rpe'] = input.rpe;
    }
    if (input.rir != null) setOps['exercises.$[ex].sets.$[s].rir'] = input.rir;
    if (input.restSeconds != null) setOps['exercises.$[ex].sets.$[s].restSeconds'] = input.restSeconds;
    if (input.notes != null) setOps['exercises.$[ex].sets.$[s].notes'] = input.notes;

    const updateDoc: Record<string, unknown> = {
      $set: setOps,
      $inc: { clientVersion: 1 },
    };
    if (Object.keys(unsetOps).length > 0) {
      updateDoc.$unset = unsetOps;
    }

    const updated = await ActiveStrengthSessionModel.findOneAndUpdate(
      trustedFilter({
        _id: sessionId,
        userId,
        status: { $in: ['active', 'paused', 'finishing'] },
        exercises: {
          $elemMatch: {
            id: exerciseId,
            'sets.id': setId,
          },
        },
      }),
      updateDoc,
      {
        new: true,
        arrayFilters: [{ 'ex.id': exerciseId }, { 's.id': setId }],
      }
    );

    if (updated) {
      return updated;
    }

    const session = await repo.findByIdOrFail(userId, sessionId);
    this.assertIsEditable(session);

    const exercise = session.exercises.find((e) => e.id === exerciseId);
    if (!exercise) throw new StrengthExerciseNotFoundError(exerciseId);
    throw new StrengthSetNotFoundError(setId);
  }

  async removeSet(
    userId: string,
    sessionId: string,
    exerciseId: string,
    setId: string
  ): Promise<IActiveStrengthSessionDocument> {
    const session = await repo.findByIdOrFail(userId, sessionId);
    this.assertIsEditable(session);

    const exercise = session.exercises.find((e) => e.id === exerciseId);
    if (!exercise) throw new StrengthExerciseNotFoundError(exerciseId);

    const index = exercise.sets.findIndex((s) => s.id === setId);
    if (index === -1) throw new StrengthSetNotFoundError(setId);

    exercise.sets.splice(index, 1);
    // Renumerar séries
    exercise.sets.forEach((s, i) => (s.setNumber = i + 1));

    session.clientVersion += 1;
    session.lastActivityAt = new Date();

    return session.save();
  }

  // ==========================================
  // FINALIZAR
  // ==========================================

  async finishSession(
    userId: string,
    sessionId: string,
    input: FinishSessionInput
  ): Promise<IActiveStrengthSessionDocument> {
    const session = await repo.findByIdOrFail(userId, sessionId);

    if (session.status === 'completed') {
      let updated = false;
      if (input.durationSeconds != null && input.durationSeconds > 0) {
        session.durationSeconds = Math.round(input.durationSeconds);
        updated = true;
      } else if (input.durationMinutes != null && input.durationMinutes > 0) {
        session.durationSeconds = Math.round(input.durationMinutes * 60);
        updated = true;
      }
      if (input.notes != null) {
        session.notes = input.notes;
        updated = true;
      }

      const effectiveDurationMin = (session.durationSeconds ?? 0) / 60;
      const fallbackCandidate =
        input.rpe !== undefined
          ? input.rpe
          : session.rpeSource === 'manual_fallback' || !session.rpeSource
            ? session.rpe
            : null;
      const rpeMetrics = computeStrengthSessionRpeMetrics(
        session.exercises as any,
        effectiveDurationMin,
        fallbackCandidate
      );
      if (
        session.rpe !== (rpeMetrics.effectiveSessionRpe ?? undefined) ||
        session.rpeSource !== rpeMetrics.rpeSource ||
        session.sRPE !== rpeMetrics.calculatedSrpe
      ) {
        session.rpe = rpeMetrics.effectiveSessionRpe ?? undefined;
        session.rpeSource = rpeMetrics.rpeSource;
        session.sRPE = rpeMetrics.calculatedSrpe;
        updated = true;
      }

      if (updated) {
        await session.save();
      }
      await this.syncToMainSessions(session, session.rpe);
      await this.invalidateUserCache(userId);
      return session; // Idempotente
    }

    if (!['active', 'paused', 'finishing'].includes(session.status)) {
      throw new StrengthSessionNotActiveError(session.status);
    }

    if (session.exercises.length === 0) {
      throw new StrengthSessionNoExercisesError();
    }

    const finishedAt = input.finishedAt
      ? new Date(input.finishedAt)
      : new Date();

    // Recalcular métricas no backend (não confiar no cliente)
    const metrics = computeFinalMetrics(session, finishedAt);

    session.status = 'completed';
    session.finishedAt = finishedAt;
    if (input.durationSeconds != null && input.durationSeconds > 0) {
      session.durationSeconds = Math.round(input.durationSeconds);
    } else if (input.durationMinutes != null && input.durationMinutes > 0) {
      session.durationSeconds = Math.round(input.durationMinutes * 60);
    } else {
      session.durationSeconds = metrics.durationSeconds;
    }
    session.totalPausedSeconds = metrics.totalPausedSeconds;
    session.totalSets = metrics.totalSets;
    session.completedSets = metrics.completedSets;
    session.totalReps = metrics.totalReps;
    session.totalVolumeKg = metrics.totalVolumeKg;
    session.primaryVolumeKg = metrics.primaryVolumeKg;
    session.stimulusVolumeKg = metrics.stimulusVolumeKg;
    session.primaryValidSets = metrics.primaryValidSets;
    session.stimulusValidSets = metrics.stimulusValidSets;
    session.primaryMuscleGroups = metrics.primaryMuscleGroups;
    if (metrics.estimatedOneRepMax != null) {
      session.estimatedOneRepMax = metrics.estimatedOneRepMax;
    }
    if (input.notes != null) session.notes = input.notes;

    const finalDurationMinutes = (session.durationSeconds ?? 0) / 60;
    const rpeMetrics = computeStrengthSessionRpeMetrics(
      session.exercises as any,
      finalDurationMinutes,
      input.rpe
    );
    session.rpe = rpeMetrics.effectiveSessionRpe ?? undefined;
    session.rpeSource = rpeMetrics.rpeSource;
    session.sRPE = rpeMetrics.calculatedSrpe;
    session.lastActivityAt = new Date();

    const savedSession = await session.save();

    if (savedSession.templateId) {
      await strengthRoutineService
        .onSessionCompletedWithTemplate(
          userId,
          savedSession.templateId,
          savedSession.routinePlanId,
          finishedAt
        )
        .catch((err) => {
          logger.warn('[StrengthSessionService] Falha ao atualizar fila da rotina:', err?.message);
        });
    }

    // Sincroniza com a coleção principal (SessionModel) para aparecer no Diário (/sessions),
    // Dashboard (/), Progresso (ACWR), Metas e Alertas.
    await this.syncToMainSessions(savedSession, session.rpe);

    // Avalia e aplica de forma atômica e idempotente o saldo líquido dos Boss Strikes / Modo Sombra
    let bossDefeatedEvent: BossDefeatedEventDTO | null = null;
    if (savedSession.battleSnapshot && !savedSession.battleSnapshot.appliedAt) {
      const plainExercises = (savedSession.exercises ?? []).map((e) => toPlainSubdoc(e));
      const plainSnapshot = toPlainSubdoc(savedSession.battleSnapshot);
      const shadowEval = computeShadowDelta(
        plainExercises,
        plainSnapshot.shadowReferenceVolumeKg ?? 0
      );

      // 1. Verifica primeiro se a própria sessão já cumpriu a condição principal do Boss Gate
      //    (Trava de Nocaute com a Condição Principal: se nocauteou, não aplica regeneração de falhas!)
      const { rankingService } = await import('../ranking/ranking.service.js');
      const mainConditionDefeat = await rankingService
        .evaluateBossAfterWorkout(userId)
        .catch(() => null);
      if (mainConditionDefeat) {
        bossDefeatedEvent = mainConditionDefeat;
      }

      const appliedAtIso = new Date().toISOString();
      const hasStrikes = Array.isArray(plainSnapshot.strikes) && plainSnapshot.strikes.length > 0;

      if (hasStrikes) {
        const strikeEval = evaluateBossStrikes(plainExercises, plainSnapshot, {
          includeMissedHeal: !mainConditionDefeat,
        });

        let bossHpBefore = plainSnapshot.initialHpPct;
        let bossHpAfter = strikeEval.projectedHpPct;
        let appliedDamagePct = strikeEval.effectiveDamagePct;
        let appliedHealPct = mainConditionDefeat ? 0 : strikeEval.effectiveHealPct;
        let appliedNetHpDeltaPct = mainConditionDefeat
          ? -plainSnapshot.initialHpPct
          : strikeEval.netHpDeltaPct;
        let appliedBonusXp = strikeEval.effectiveBonusXp;
        let bossDefeated = Boolean(mainConditionDefeat || strikeEval.isKnockout);
        let leveledUp = Boolean(mainConditionDefeat?.promoted);

        if (!mainConditionDefeat) {
          const totalOverallPoints = await rankingService
            .getTotalOverallPointsForUser(userId)
            .catch(() => 0);

          const outcome = await bossGateService.applyStrengthBossStrikesOutcome({
            userId,
            sessionId: savedSession.id,
            bossGateId: plainSnapshot.bossGateId,
            mode: plainSnapshot.mode,
            damagePct: strikeEval.effectiveDamagePct,
            healPct: strikeEval.effectiveHealPct,
            bonusXp: strikeEval.effectiveBonusXp,
            hitsLanded: strikeEval.hitsLanded,
            missedStrikesCount: strikeEval.missedStrikesCount,
            readinessShieldActive: plainSnapshot.readinessShieldActive,
            totalOverallPoints,
            decisiveSession: {
              id: savedSession.id,
              sportKey: 'strength',
              startedAt: savedSession.startedAt,
              durationSeconds: savedSession.durationSeconds ?? 1800,
              rpe: savedSession.rpe ?? 6,
              metrics: {
                totalVolumeKg: savedSession.totalVolumeKg ?? 0,
                completedSets: savedSession.completedSets ?? 0,
              },
            },
          });

          bossHpBefore = outcome.bossHpBefore;
          bossHpAfter = outcome.bossHpAfter;
          appliedDamagePct = outcome.appliedDamagePct;
          appliedHealPct = outcome.appliedHealPct;
          appliedNetHpDeltaPct = outcome.appliedNetHpDeltaPct;
          appliedBonusXp = outcome.appliedBonusXp;
          bossDefeated = outcome.bossDefeated;
          leveledUp = outcome.leveledUp;
          if (outcome.bossDefeatedEvent) {
            bossDefeatedEvent = outcome.bossDefeatedEvent;
          }
        } else {
          bossHpAfter = 0;
        }

        const battleResult: SessionBattleResultSummary = {
          mode: plainSnapshot.mode,
          bossName: plainSnapshot.bossName,
          shadowReferenceVolumeKg: shadowEval.shadowReferenceVolumeKg,
          currentValidVolumeKg: shadowEval.currentValidVolumeKg,
          shadowDeltaKg: shadowEval.deltaKg,
          surpassedShadow: shadowEval.surpassedShadow,
          hitsLanded: strikeEval.hitsLanded,
          missedStrikesCount: strikeEval.missedStrikesCount,
          totalStrikes: strikeEval.totalStrikes,
          appliedDamagePct,
          appliedHealPct,
          appliedNetHpDeltaPct,
          healBlockedByReadinessShield: strikeEval.healBlockedByReadinessShield,
          healBlockedByFullHp: strikeEval.healBlockedByFullHp,
          flankFloorClamped: strikeEval.flankFloorClamped,
          appliedBonusXp,
          bossHpBefore,
          bossHpAfter,
          bossDefeated,
          leveledUp,
        };

        savedSession.battleSnapshot = {
          ...plainSnapshot,
          appliedAt: appliedAtIso,
          appliedDamagePct,
          appliedHealPct,
          appliedNetHpDeltaPct,
          appliedBonusXp,
          shadowDeltaKg: shadowEval.deltaKg,
          battleResult,
        };
        savedSession.battleResult = battleResult;
        savedSession.markModified('battleSnapshot');
        savedSession.markModified('battleResult');
        await savedSession.save();
      } else {
        // Sem strikes gerados (idle / unavailable): nunca aplica cura; apenas registra delta da Sombra
        const battleResult: SessionBattleResultSummary = {
          mode: plainSnapshot.mode,
          bossName: plainSnapshot.bossName,
          shadowReferenceVolumeKg: shadowEval.shadowReferenceVolumeKg,
          currentValidVolumeKg: shadowEval.currentValidVolumeKg,
          shadowDeltaKg: shadowEval.deltaKg,
          surpassedShadow: shadowEval.surpassedShadow,
          hitsLanded: 0,
          missedStrikesCount: 0,
          totalStrikes: 0,
          appliedDamagePct: 0,
          appliedHealPct: 0,
          appliedNetHpDeltaPct: 0,
          healBlockedByReadinessShield: plainSnapshot.readinessShieldActive,
          healBlockedByFullHp: plainSnapshot.initialHpPct >= 100,
          flankFloorClamped: false,
          appliedBonusXp: 0,
          bossHpBefore: plainSnapshot.initialHpPct,
          bossHpAfter: mainConditionDefeat ? 0 : plainSnapshot.initialHpPct,
          bossDefeated: Boolean(mainConditionDefeat),
          leveledUp: Boolean(mainConditionDefeat?.promoted),
        };

        savedSession.battleSnapshot = {
          ...plainSnapshot,
          appliedAt: appliedAtIso,
          appliedDamagePct: 0,
          appliedHealPct: 0,
          appliedNetHpDeltaPct: 0,
          appliedBonusXp: 0,
          shadowDeltaKg: shadowEval.deltaKg,
          battleResult,
        };
        savedSession.battleResult = battleResult;
        savedSession.markModified('battleSnapshot');
        savedSession.markModified('battleResult');
        await savedSession.save();
      }
    }

    if (bossDefeatedEvent) {
      (savedSession as any)._bossDefeatedEvent = bossDefeatedEvent;
    }

    await this.invalidateUserCache(userId);

    return savedSession;
  }

  async cancelSession(
    userId: string,
    sessionId: string
  ): Promise<IActiveStrengthSessionDocument> {
    const session = await repo.findByIdOrFail(userId, sessionId);

    if (!['active', 'paused', 'finishing'].includes(session.status)) {
      throw new StrengthSessionNotActiveError(session.status);
    }

    session.status = 'cancelled';
    session.lastActivityAt = new Date();

    const saved = await session.save();

    // Se houver registro sincronizado no SessionModel, remove
    try {
      const { SessionModel } = await import('../sessions/session.model.js');
      await SessionModel.deleteOne({ _id: sessionId, userId });
    } catch {
      // Silencioso se não existir
    }

    await this.invalidateUserCache(userId);

    return saved;
  }

  async patchSession(
    userId: string,
    sessionId: string,
    input: PatchSessionInput
  ): Promise<IActiveStrengthSessionDocument> {
    const session = await repo.findByIdOrFail(userId, sessionId);

    // Não permite editar sessões canceladas ou abandonadas
    if (session.status === 'cancelled' || session.status === 'abandoned') {
      throw new StrengthSessionNotActiveError(session.status);
    }

    // Detecção de conflito de versão (se o cliente enviar)
    if (
      input.clientVersion != null &&
      input.clientVersion !== session.clientVersion
    ) {
      throw new StrengthSessionVersionConflictError(session.clientVersion);
    }

    if (input.notes != null) session.notes = input.notes;

    if (input.durationSeconds != null && input.durationSeconds > 0) {
      session.durationSeconds = Math.round(input.durationSeconds);
      if (session.status === 'completed' && session.startedAt) {
        session.finishedAt = new Date(session.startedAt.getTime() + session.durationSeconds * 1000);
      }
    } else if (input.durationMinutes != null && input.durationMinutes > 0) {
      session.durationSeconds = Math.round(input.durationMinutes * 60);
      if (session.status === 'completed' && session.startedAt) {
        session.finishedAt = new Date(session.startedAt.getTime() + session.durationSeconds * 1000);
      }
    }

    if (input.startedAt != null) {
      session.startedAt = new Date(input.startedAt);
      if (session.status === 'completed' && session.durationSeconds) {
        session.finishedAt = new Date(session.startedAt.getTime() + session.durationSeconds * 1000);
      }
    }

    if (session.status === 'completed') {
      const effectiveDurationMin = (session.durationSeconds ?? 0) / 60;
      const fallbackCandidate =
        input.rpe !== undefined
          ? input.rpe
          : session.rpeSource === 'manual_fallback' || !session.rpeSource
            ? session.rpe
            : null;
      const rpeMetrics = computeStrengthSessionRpeMetrics(
        session.exercises as any,
        effectiveDurationMin,
        fallbackCandidate
      );
      session.rpe = rpeMetrics.effectiveSessionRpe ?? undefined;
      session.rpeSource = rpeMetrics.rpeSource;
      session.sRPE = rpeMetrics.calculatedSrpe;
    } else if (input.rpe !== undefined) {
      session.rpe = input.rpe ?? undefined;
    }

    session.lastActivityAt = new Date();

    const saved = await session.save();

    // Se já foi finalizada, sincroniza com SessionModel para atualizar o histórico e recalcular sRPE
    if (saved.status === 'completed') {
      await this.syncToMainSessions(saved, saved.rpe);
      await this.invalidateUserCache(userId);
    }

    return saved;
  }

  /**
   * Edita em lote as séries de um exercício em uma sessão JÁ CONCLUÍDA,
   * recalculando todas as métricas agregadas (volume, séries, reps, 1RM, RPE médio),
   * sincronizando com SessionModel e invalidando todos os caches dependentes.
   */
  async updateCompletedExerciseSets(
    userId: string,
    sessionId: string,
    exerciseId: string,
    input: UpdateCompletedExerciseSetsInput
  ): Promise<IActiveStrengthSessionDocument> {
    const session = await repo.findByIdOrFail(userId, sessionId);

    if (session.status !== 'completed') {
      throw new HttpError(409, 'STRENGTH_SESSION_NOT_COMPLETED', {
        status: session.status,
        message: 'A edição em lote pós-treino é permitida apenas em sessões concluídas.',
      });
    }

    const exercise = session.exercises.find((e) => e.id === exerciseId);
    if (!exercise) {
      throw new StrengthExerciseNotFoundError(exerciseId);
    }

    const existingById = new Map(exercise.sets.map((s) => [s.id, s]));
    const now = new Date();

    exercise.sets = input.sets.map((item, idx) => {
      const prev = item.id ? existingById.get(item.id) : undefined;
      const isCompleted = item.completed !== false;
      return {
        id: prev?.id ?? item.id ?? randomUUID(),
        setNumber: idx + 1,
        status: isCompleted ? 'completed' : 'planned',
        type: item.type ?? 'working',
        reps: item.reps,
        load: item.load,
        loadUnit: item.loadUnit ?? 'kg',
        durationSeconds: prev?.durationSeconds,
        restSeconds: prev?.restSeconds,
        rir: prev?.rir,
        rpe: item.rpe != null ? item.rpe : undefined,
        notes: item.notes ?? prev?.notes,
        completedAt: isCompleted ? prev?.completedAt ?? session.finishedAt ?? now : undefined,
      };
    });

    if (input.role !== undefined) {
      exercise.role = input.role;
      if (input.role === 'primary' && input.stimulusGoal === undefined) {
        exercise.stimulusGoal = undefined;
      }
    }
    if (input.stimulusGoal !== undefined) {
      exercise.stimulusGoal = input.stimulusGoal ?? undefined;
    }

    session.markModified('exercises');

    const metrics = computeFinalMetrics(session, session.finishedAt ?? now);
    session.totalSets = metrics.totalSets;
    session.completedSets = metrics.completedSets;
    session.totalReps = metrics.totalReps;
    session.totalVolumeKg = metrics.totalVolumeKg;
    session.primaryVolumeKg = metrics.primaryVolumeKg;
    session.stimulusVolumeKg = metrics.stimulusVolumeKg;
    session.primaryValidSets = metrics.primaryValidSets;
    session.stimulusValidSets = metrics.stimulusValidSets;
    session.primaryMuscleGroups = metrics.primaryMuscleGroups;
    session.estimatedOneRepMax = metrics.estimatedOneRepMax ?? undefined;

    const effectiveDurationMin = (session.durationSeconds ?? metrics.durationSeconds ?? 0) / 60;
    const existingManualFallback =
      session.rpeSource === 'manual_fallback' ? session.rpe : null;
    const rpeMetrics = computeStrengthSessionRpeMetrics(
      session.exercises as any,
      effectiveDurationMin,
      existingManualFallback
    );
    session.rpe = rpeMetrics.effectiveSessionRpe ?? undefined;
    session.rpeSource = rpeMetrics.rpeSource;
    session.sRPE = rpeMetrics.calculatedSrpe;

    session.lastActivityAt = now;
    const saved = await session.save();

    await this.syncToMainSessions(saved, saved.rpe);
    await this.invalidateUserCache(userId);

    return saved;
  }

  // ==========================================
  // SINCRONIZAÇÃO COM SESSÕES PRINCIPAIS
  // ==========================================

  async syncToMainSessions(
    session: IActiveStrengthSessionDocument,
    customRpe?: number,
    skipAlerts = false
  ): Promise<void> {
    try {
      const { SessionModel } = await import('../sessions/session.model.js');
      const { buildSessionLoad } = await import('../progress/load/load.service.js');
      const { notificationService } = await import('../notifications/notification.service.js');
      const { progressService } = await import('../progress/progress.service.js');

      const durationSeconds = session.durationSeconds || 60;
      const durationMinutes = durationSeconds / 60;
      const fallbackCandidate =
        customRpe !== undefined
          ? customRpe
          : session.rpeSource === 'manual_fallback' || !session.rpeSource
            ? session.rpe
            : null;
      const rpeMetrics = computeStrengthSessionRpeMetrics(
        session.exercises as any,
        durationMinutes,
        fallbackCandidate
      );
      const effectiveRpe = rpeMetrics.effectiveSessionRpe ?? undefined;
      const loadPayload = buildSessionLoad(effectiveRpe, durationSeconds, 'completed');

      const mappedExercises = (session.exercises || []).map((e) => ({
        exerciseName: e.exerciseNameSnapshot,
        targetMuscleGroup: e.primaryMuscleGroup,
        role: e.role ?? 'primary',
        stimulusGoal: e.stimulusGoal,
        sets: (e.sets || [])
          .filter((s) => s.status === 'completed')
          .map((s) => ({
            setNumber: s.setNumber,
            reps: s.reps ?? 0,
            weightKg:
              s.loadUnit === 'lb'
                ? Math.round((s.load ?? 0) * 0.45359237 * 100) / 100
                : (s.load ?? 0),
            rpe: s.rpe,
            type: s.type ?? 'working',
            isWarmup: s.type === 'warmup',
          })),
      }));

      await SessionModel.findOneAndUpdate(
        { _id: session._id, userId: session.userId },
        {
          $set: {
            userId: session.userId,
            sportKey: 'strength',
            startedAt: session.startedAt,
            endedAt: session.finishedAt || new Date(session.startedAt.getTime() + durationSeconds * 1000),
            durationSeconds,
            ...(effectiveRpe != null ? { rpe: effectiveRpe } : {}),
            sessionalLoad: loadPayload.sessionalLoad ?? 0,
            load: loadPayload.load,
            status: 'completed',
            metrics: {
              totalVolumeKg: session.totalVolumeKg ?? 0,
              primaryVolumeKg: session.primaryVolumeKg ?? session.totalVolumeKg ?? 0,
              stimulusVolumeKg: session.stimulusVolumeKg ?? 0,
              primaryValidSets: session.primaryValidSets ?? 0,
              stimulusValidSets: session.stimulusValidSets ?? 0,
              primaryMuscleGroups: session.primaryMuscleGroups ?? [],
              rpeSource: rpeMetrics.rpeSource,
              sRPE: rpeMetrics.calculatedSrpe,
              totalSets: session.totalSets ?? 0,
              completedSets: session.completedSets ?? 0,
              totalReps: session.totalReps ?? 0,
              estimatedOneRepMax: session.estimatedOneRepMax,
              exercises: mappedExercises,
            },
            notes: session.notes,
          },
          ...(effectiveRpe == null ? { $unset: { rpe: 1 } } : {}),
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );

      if (!skipAlerts) {
        // Dispara alertas assíncronos (Metas, ACWR)
        setImmediate(async () => {
          try {
            await notificationService.checkAndDispatchGoalAlerts(session.userId);
            const overview = await progressService.getOverview(session.userId);
            await notificationService.checkAndDispatchAcwrAlerts(session.userId, overview.acwr);
          } catch (err) {
            console.error('[StrengthSessionService] Error dispatching alerts:', err);
          }
        });
      }
    } catch (err) {
      console.error('[StrengthSessionService] Erro ao sincronizar para SessionModel:', err);
    }
  }

  calculateAverageRpe(session: IActiveStrengthSessionDocument): number | null {
    const durationMin = (session.durationSeconds ?? 0) / 60;
    return computeStrengthSessionRpeMetrics(session.exercises as any, durationMin).avgValidSetRpe;
  }

  // ==========================================
  // HELPERS PRIVADOS
  // ==========================================

  private assertIsEditable(session: IActiveStrengthSessionDocument): void {
    if (!['active', 'paused', 'finishing'].includes(session.status)) {
      throw new StrengthSessionNotActiveError(session.status);
    }
  }

  private async invalidateUserCache(userId: string): Promise<void> {
    try {
      await invalidateUserDomainCaches(userId);
      const extraKeys = await Promise.all([
        cache.keys(`user:${userId}:strength*`).catch(() => []),
        cache.keys(`user:${userId}:fatigue*`).catch(() => []),
        cache.keys(`user:${userId}:insights*`).catch(() => []),
      ]);
      const flatKeys = extraKeys.flat();
      if (flatKeys.length > 0) {
        await cache.delMany(flatKeys);
      }
    } catch (err) {
      logger.warn('[StrengthSessionService] Erro ao invalidar cache do usuário:', (err as Error)?.message);
    }
  }
}

export const strengthSessionService = new StrengthSessionService();

/**
 * Garante que todas as sessões de musculação com status 'completed'
 * existentes em ActiveStrengthSessionModel que ainda não estejam em SessionModel
 * sejam sincronizadas na inicialização (sem re-disparar alertas históricos).
 */
export async function syncCompletedStrengthSessions(): Promise<void> {
  try {
    const { SessionModel } = await import('../sessions/session.model.js');
    const existingDocs = await SessionModel.find({ sportKey: 'strength' })
      .select('_id')
      .lean();
    const existingIds = existingDocs.map((d) => d._id);

    const unsyncedSessions = await ActiveStrengthSessionModel.find(
      trustedFilter({
        status: 'completed',
        ...(existingIds.length > 0 ? { _id: { $nin: existingIds } } : {}),
      })
    );

    for (const session of unsyncedSessions) {
      await strengthSessionService.syncToMainSessions(session, undefined, true);
    }
  } catch (err) {
    console.error('[StrengthSessionService] Erro ao sincronizar sessões de musculação na inicialização:', err);
  }
}
