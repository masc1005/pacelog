import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { randomUUID } from 'crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app } from '../../src/app.js';
import { ActiveStrengthSessionModel } from '../../src/modules/strength/strength-session.model.js';
import { StrengthRoutineModel } from '../../src/modules/strength/strength-routine.model.js';
import { ExerciseModel } from '../../src/modules/strength/exercise.model.js';
import { auth } from '../../src/config/auth.js';

describe('Strength Exercise Substitution Integration Tests', () => {
  let mongoServer: MongoMemoryServer;
  let currentAuthUserId: string | null = null;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());

    vi.spyOn(auth.api, 'getSession').mockImplementation(async () => {
      if (!currentAuthUserId) return null;
      return {
        session: {
          id: 'test-session-id',
          userId: currentAuthUserId,
          expiresAt: new Date(Date.now() + 3600000),
          createdAt: new Date(),
          updatedAt: new Date(),
          token: 'test-token',
        },
        user: {
          id: currentAuthUserId,
          email: `${currentAuthUserId}@pacelog.app`,
          name: `User ${currentAuthUserId}`,
          emailVerified: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      } as any;
    });
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    await Promise.all([
      ActiveStrengthSessionModel.deleteMany({}),
      StrengthRoutineModel.deleteMany({}),
      ExerciseModel.deleteMany({}),
    ]);
    currentAuthUserId = 'user-sub-test';

    await ExerciseModel.insertMany([
      {
        key: 'supino_inclinado_maquina',
        name: 'Supino Inclinado Máquina',
        primaryMuscleGroup: 'peito',
        secondaryMuscleGroups: ['ombros', 'triceps'],
        equipment: 'maquina',
        type: 'compound',
        isSystem: true,
        isActive: true,
      },
      {
        key: 'supino_inclinado_halteres',
        name: 'Supino Inclinado com Halteres',
        primaryMuscleGroup: 'peito',
        secondaryMuscleGroups: ['ombros', 'triceps'],
        equipment: 'halteres',
        type: 'compound',
        isSystem: true,
        isActive: true,
      },
      {
        key: 'supino_inclinado_barra',
        name: 'Supino Inclinado com Barra',
        primaryMuscleGroup: 'peito',
        secondaryMuscleGroups: ['ombros', 'triceps'],
        equipment: 'barra',
        type: 'compound',
        isSystem: true,
        isActive: true,
      },
      {
        key: 'crucifixo_maquina',
        name: 'Crucifixo Máquina (Peck Deck)',
        primaryMuscleGroup: 'peito',
        secondaryMuscleGroups: ['ombros'],
        equipment: 'maquina',
        type: 'isolation',
        isSystem: true,
        isActive: true,
      },
    ]);
  });

  it('recomenda substitutos com ghost load e substitui in-place zerando séries sem alterar a ficha original', async () => {
    // 1. Sessão concluída anterior com Supino Inclinado com Halteres (32 kg x 10)
    await ActiveStrengthSessionModel.create({
      userId: currentAuthUserId!,
      sportKey: 'strength',
      status: 'completed',
      startedAt: new Date('2026-12-20T10:00:00.000Z'),
      finishedAt: new Date('2026-12-20T10:50:00.000Z'),
      durationSeconds: 3000,
      exercises: [
        {
          id: randomUUID(),
          exerciseKey: 'supino_inclinado_halteres',
          exerciseNameSnapshot: 'Supino Inclinado com Halteres',
          primaryMuscleGroup: 'peito',
          equipment: 'halteres',
          order: 0,
          sets: [
            {
              id: randomUUID(),
              setNumber: 1,
              status: 'completed',
              type: 'working',
              reps: 10,
              load: 32,
              loadUnit: 'kg',
            },
          ],
        },
      ],
    });

    // 2. Cria uma ficha (template) com Supino Inclinado Máquina (1 AQ + 2 válidas)
    const routine = await StrengthRoutineModel.create({
      userId: currentAuthUserId!,
      name: 'Peito A',
      exercises: [
        {
          order: 0,
          exerciseKey: 'supino_inclinado_maquina',
          exerciseNameSnapshot: 'Supino Inclinado Máquina',
          primaryMuscleGroup: 'peito',
          equipment: 'maquina',
          sets: [
            { setNumber: 1, type: 'warmup', reps: 15, load: 30, loadUnit: 'kg', restSeconds: 60 },
            { setNumber: 2, type: 'working', reps: 10, load: 70, loadUnit: 'kg', restSeconds: 120 },
            { setNumber: 3, type: 'working', reps: 10, load: 70, loadUnit: 'kg', restSeconds: 120 },
          ],
        },
      ],
    });

    // 3. Consulta substitutos via GET /api/strength/exercises/:key/substitutes
    const subsRes = await request(app)
      .get('/api/strength/exercises/supino_inclinado_maquina/substitutes')
      .query({ strictAvoidEquipment: 'true', avoidEquipment: 'maquina', primaryMuscleGroup: 'peito' })
      .expect(200);

    expect(subsRes.body.success).toBe(true);
    const items = subsRes.body.data.items;
    expect(items.length).toBeGreaterThanOrEqual(2);
    expect(items[0].exercise.key).toBe('supino_inclinado_halteres');
    expect(items[0].matchTier).toBe('direct');
    expect(items[0].lastPerformance).toMatchObject({ load: 32, reps: 10, loadUnit: 'kg' });
    expect(items.some((i: any) => i.exercise.equipment === 'maquina')).toBe(false);

    // 4. Inicia sessão ativa a partir da ficha
    const startRes = await request(app)
      .post(`/api/strength/sessions/from-template/${routine._id.toString()}`)
      .send({})
      .expect(201);

    const sessionId = startRes.body.data.id;
    const exercise = startRes.body.data.exercises[0];
    const exerciseId = exercise.id;

    // Marca a 1ª série como aquecimento e conclui a 2ª série com carga antiga (70 kg) e RPE 9
    await request(app)
      .patch(`/api/strength/sessions/${sessionId}/exercises/${exerciseId}/sets/${exercise.sets[0].id}`)
      .send({ type: 'warmup', load: 30, reps: 15 })
      .expect(200);

    await request(app)
      .post(`/api/strength/sessions/${sessionId}/sets/complete`)
      .send({
        operationId: randomUUID(),
        exerciseId,
        setId: exercise.sets[1].id,
        load: 70,
        reps: 10,
        rpe: 9,
      })
      .expect(200);

    // 5. Substitui exercício por Supino Inclinado com Halteres
    const replaceOpId = randomUUID();
    const replaceRes = await request(app)
      .post(`/api/strength/sessions/${sessionId}/exercises/${exerciseId}/replace`)
      .send({
        operationId: replaceOpId,
        newExerciseKey: 'supino_inclinado_halteres',
        newExerciseNameSnapshot: 'Supino Inclinado com Halteres',
        primaryMuscleGroup: 'peito',
        equipment: 'halteres',
        reason: 'equipment_busy',
      })
      .expect(200);

    const replacedEx = replaceRes.body.data.exercises[0];
    expect(replacedEx.id).toBe(exerciseId);
    expect(replacedEx.order).toBe(0);
    expect(replacedEx.exerciseKey).toBe('supino_inclinado_halteres');
    expect(replacedEx.exerciseNameSnapshot).toBe('Supino Inclinado com Halteres');
    expect(replacedEx.substitutedFrom).toEqual({
      exerciseKey: 'supino_inclinado_maquina',
      exerciseNameSnapshot: 'Supino Inclinado Máquina',
      reason: 'equipment_busy',
    });

    // Todas as séries foram zeradas (status planned), tipos/rest preservados, válidas com ghost load 32 kg
    expect(replacedEx.sets).toHaveLength(3);
    expect(replacedEx.sets.every((s: any) => s.status === 'planned')).toBe(true);
    expect(replacedEx.sets.every((s: any) => s.completedAt === undefined)).toBe(true);
    expect(replacedEx.sets.every((s: any) => s.rpe === undefined)).toBe(true);
    expect(replacedEx.sets[0].type).toBe('warmup');
    expect(replacedEx.sets[0].load).toBeUndefined();
    expect(replacedEx.sets[1].type).toBe('working');
    expect(replacedEx.sets[1].load).toBe(32);
    expect(replacedEx.sets[1].reps).toBe(10);
    expect(replacedEx.sets[1].restSeconds).toBe(120);
    expect(replacedEx.sets[2].type).toBe('working');
    expect(replacedEx.sets[2].load).toBe(32);

    // 6. Idempotência: repetir mesmo operationId não recria UUIDs das séries
    const firstSetIds = replacedEx.sets.map((s: any) => s.id);
    const replayRes = await request(app)
      .post(`/api/strength/sessions/${sessionId}/exercises/${exerciseId}/replace`)
      .send({
        operationId: replaceOpId,
        newExerciseKey: 'supino_inclinado_halteres',
        newExerciseNameSnapshot: 'Supino Inclinado com Halteres',
        primaryMuscleGroup: 'peito',
        equipment: 'halteres',
        reason: 'equipment_busy',
      })
      .expect(200);
    expect(replayRes.body.data.exercises[0].sets.map((s: any) => s.id)).toEqual(firstSetIds);

    // 7. Substituição encadeada (B -> C) preserva a raiz A em substitutedFrom
    const chainRes = await request(app)
      .post(`/api/strength/sessions/${sessionId}/exercises/${exerciseId}/replace`)
      .send({
        operationId: randomUUID(),
        newExerciseKey: 'supino_inclinado_barra',
        newExerciseNameSnapshot: 'Supino Inclinado com Barra',
        primaryMuscleGroup: 'peito',
        equipment: 'barra',
        reason: 'preference',
      })
      .expect(200);
    expect(chainRes.body.data.exercises[0].substitutedFrom).toEqual({
      exerciseKey: 'supino_inclinado_maquina',
      exerciseNameSnapshot: 'Supino Inclinado Máquina',
      reason: 'preference',
    });

    // 8. Reverter de volta para o original A limpa substitutedFrom
    const revertRes = await request(app)
      .post(`/api/strength/sessions/${sessionId}/exercises/${exerciseId}/replace`)
      .send({
        operationId: randomUUID(),
        newExerciseKey: 'supino_inclinado_maquina',
        newExerciseNameSnapshot: 'Supino Inclinado Máquina',
        primaryMuscleGroup: 'peito',
        equipment: 'maquina',
      })
      .expect(200);
    expect(revertRes.body.data.exercises[0].substitutedFrom).toBeUndefined();

    // 9. Ficha original (template) permanece intacta!
    const routineAfter = await StrengthRoutineModel.findById(routine._id).lean();
    expect(routineAfter?.exercises[0].exerciseKey).toBe('supino_inclinado_maquina');
  });

  it('recalcula progressionGuides e remove BossStrike órfão ao substituir exercício sem afetar demais golpes', async () => {
    const routine = await StrengthRoutineModel.create({
      userId: currentAuthUserId!,
      name: 'Treino Superior (Integração Boss Strikes)',
      exercises: [
        {
          id: randomUUID(),
          exerciseKey: 'supino_inclinado_maquina',
          exerciseNameSnapshot: 'Supino Inclinado Máquina',
          primaryMuscleGroup: 'peito',
          equipment: 'maquina',
          order: 0,
          targetSets: 2,
          targetReps: 10,
          restSeconds: 90,
        },
        {
          id: randomUUID(),
          exerciseKey: 'remada_curvada_barra',
          exerciseNameSnapshot: 'Remada Curvada com Barra',
          primaryMuscleGroup: 'costas',
          equipment: 'barra',
          order: 1,
          targetSets: 2,
          targetReps: 10,
          restSeconds: 90,
        },
      ],
    });

    const startRes = await request(app)
      .post(`/api/strength/sessions/from-template/${routine._id.toString()}`)
      .send({})
      .expect(201);

    const sessionId = startRes.body.data.id;
    const ex1Id = startRes.body.data.exercises[0].id;
    const ex2Id = startRes.body.data.exercises[1].id;

    // Simula Boss Strikes já gerados para ambos os exercícios
    await ActiveStrengthSessionModel.findByIdAndUpdate(sessionId, {
      $set: {
        'battleSnapshot.strikesStatus': 'ready',
        'battleSnapshot.strikes': [
          {
            id: 'strike-ex1',
            exerciseEntryId: ex1Id,
            exerciseId: ex1Id,
            exerciseKey: 'supino_inclinado_maquina',
            exerciseName: 'Supino Inclinado Máquina',
            conditionType: 'SET_LOAD_AND_REPS',
            title: 'Pressão na Máquina',
            taunt: 'Mantenha a carga firme.',
            targetWeightKg: 52.5,
            targetReps: 10,
            damagePct: 8,
            bonusXp: 0,
          },
          {
            id: 'strike-ex2',
            exerciseEntryId: ex2Id,
            exerciseId: ex2Id,
            exerciseKey: 'remada_curvada_barra',
            exerciseName: 'Remada Curvada com Barra',
            conditionType: 'SET_LOAD_AND_REPS',
            title: 'Tração de Ferro',
            taunt: 'Puxe sem ceder.',
            targetWeightKg: 62.5,
            targetReps: 10,
            damagePct: 8,
            bonusXp: 0,
          },
        ],
      },
    });

    const replaceRes = await request(app)
      .post(`/api/strength/sessions/${sessionId}/exercises/${ex1Id}/replace`)
      .send({
        operationId: randomUUID(),
        newExerciseKey: 'supino_inclinado_halteres',
        newExerciseNameSnapshot: 'Supino Inclinado com Halteres',
        primaryMuscleGroup: 'peito',
        equipment: 'halteres',
        reason: 'equipment_busy',
      })
      .expect(200);

    const updated = replaceRes.body.data;
    // Guia do exercício substituído foi recalculado para o novo exerciseKey
    const newGuide = updated.progressionGuides?.find((g: any) => g.exerciseId === ex1Id);
    expect(newGuide).toBeDefined();
    expect(newGuide.exerciseKey).toBe('supino_inclinado_halteres');

    // Strike do exercício substituído foi removido, mas o strike da remada permanece intacto
    expect(updated.battleSnapshot?.strikes).toHaveLength(1);
    expect(updated.battleSnapshot?.strikes[0].id).toBe('strike-ex2');
  });
});
