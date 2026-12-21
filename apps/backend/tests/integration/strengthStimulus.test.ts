import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { randomUUID } from 'crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app } from '../../src/app.js';
import { ActiveStrengthSessionModel } from '../../src/modules/strength/strength-session.model.js';
import { StrengthRoutineModel } from '../../src/modules/strength/strength-routine.model.js';
import { SessionModel } from '../../src/modules/sessions/session.model.js';
import { auth } from '../../src/config/auth.js';

describe('Strength Stimulus Exercises Integration Tests', () => {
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
      SessionModel.deleteMany({}),
    ]);
    currentAuthUserId = 'user-stimulus-test';
  });

  it('adiciona exercício com role stimulus, alterna primary <-> stimulus em sessão ativa e concluída, e filtra estímulos ao salvar ficha', async () => {
    // 1. Iniciar sessão
    const startRes = await request(app)
      .post('/api/strength/sessions')
      .send({ operationId: randomUUID() })
      .expect(201);

    const sessionId = startRes.body.data.id;

    // 2. Adicionar exercício principal (Ombros)
    const primaryExId = randomUUID();
    await request(app)
      .post(`/api/strength/sessions/${sessionId}/exercises`)
      .send({
        id: primaryExId,
        operationId: randomUUID(),
        exerciseKey: 'desenvolvimento_halteres',
        exerciseNameSnapshot: 'Desenvolvimento com Halteres',
        primaryMuscleGroup: 'ombros',
      })
      .expect(200);

    // 3. Adicionar exercício já marcado como stimulus (Tríceps Corda)
    const stimulusExId = randomUUID();
    const addStimRes = await request(app)
      .post(`/api/strength/sessions/${sessionId}/exercises`)
      .send({
        id: stimulusExId,
        operationId: randomUUID(),
        exerciseKey: 'triceps_corda',
        exerciseNameSnapshot: 'Tríceps Corda',
        primaryMuscleGroup: 'triceps',
        role: 'stimulus',
        stimulusGoal: 'frequency',
      })
      .expect(200);

    const addedStim = addStimRes.body.data.exercises.find((e: any) => e.id === stimulusExId);
    expect(addedStim.role).toBe('stimulus');
    expect(addedStim.stimulusGoal).toBe('frequency');

    // 4. Alternar primary <-> stimulus na sessão ativa via PATCH
    const patchActiveRes = await request(app)
      .patch(`/api/strength/sessions/${sessionId}/exercises/${stimulusExId}`)
      .send({ role: 'primary' })
      .expect(200);
    expect(
      patchActiveRes.body.data.exercises.find((e: any) => e.id === stimulusExId).role
    ).toBe('primary');

    // Voltar para stimulus antes de finalizar
    await request(app)
      .patch(`/api/strength/sessions/${sessionId}/exercises/${stimulusExId}`)
      .send({ role: 'stimulus', stimulusGoal: 'weak_point' })
      .expect(200);

    // 5. Adicionar e concluir séries em ambos
    const setPrimaryId = randomUUID();
    await request(app)
      .post(`/api/strength/sessions/${sessionId}/sets`)
      .send({
        id: setPrimaryId,
        operationId: randomUUID(),
        exerciseId: primaryExId,
        type: 'working',
        reps: 10,
        load: 40,
        loadUnit: 'kg',
      })
      .expect(200);
    await request(app)
      .post(`/api/strength/sessions/${sessionId}/sets/complete`)
      .send({
        operationId: randomUUID(),
        exerciseId: primaryExId,
        setId: setPrimaryId,
        reps: 10,
        load: 40,
      })
      .expect(200);

    const setStimId = randomUUID();
    await request(app)
      .post(`/api/strength/sessions/${sessionId}/sets`)
      .send({
        id: setStimId,
        operationId: randomUUID(),
        exerciseId: stimulusExId,
        type: 'working',
        reps: 12,
        load: 25,
        loadUnit: 'kg',
      })
      .expect(200);
    await request(app)
      .post(`/api/strength/sessions/${sessionId}/sets/complete`)
      .send({
        operationId: randomUUID(),
        exerciseId: stimulusExId,
        setId: setStimId,
        reps: 12,
        load: 25,
      })
      .expect(200);

    // 6. Finalizar sessão e validar breakdown de volume e grupos principais
    const finishRes = await request(app)
      .post(`/api/strength/sessions/${sessionId}/finish`)
      .send({ rpe: 8, durationMinutes: 45 })
      .expect(200);

    expect(finishRes.body.data.totalVolumeKg).toBe(700);
    expect(finishRes.body.data.primaryVolumeKg).toBe(400);
    expect(finishRes.body.data.stimulusVolumeKg).toBe(300);
    expect(finishRes.body.data.primaryValidSets).toBe(1);
    expect(finishRes.body.data.stimulusValidSets).toBe(1);
    expect(finishRes.body.data.primaryMuscleGroups).toEqual(['ombros']);

    // 7. Salvar como ficha EXCLUINDO estímulos (includeStimulus: false)
    const routineBaseRes = await request(app)
      .post('/api/strength/routines')
      .send({
        name: 'Ombro Base',
        sessionId,
        includeStimulus: false,
      })
      .expect(201);
    expect(routineBaseRes.body.data.exercises).toHaveLength(1);
    expect(routineBaseRes.body.data.exercises[0].exerciseKey).toBe('desenvolvimento_halteres');

    // 8. Salvar como ficha INCLUINDO estímulos (includeStimulus: true)
    const routineFullRes = await request(app)
      .post('/api/strength/routines')
      .send({
        name: 'Ombro + Estímulo',
        sessionId,
        includeStimulus: true,
      })
      .expect(201);
    expect(routineFullRes.body.data.exercises).toHaveLength(2);
    expect(routineFullRes.body.data.exercises[1].role).toBe('stimulus');

    // 9. Alternar stimulus -> primary na sessão JÁ CONCLUÍDA (COMPLETED)
    const patchCompletedRes = await request(app)
      .patch(`/api/strength/sessions/${sessionId}/exercises/${stimulusExId}`)
      .send({ role: 'primary' })
      .expect(200);

    expect(patchCompletedRes.body.data.primaryVolumeKg).toBe(700);
    expect(patchCompletedRes.body.data.stimulusVolumeKg).toBe(0);
    expect(patchCompletedRes.body.data.primaryMuscleGroups).toEqual(['ombros', 'triceps']);
  });

  it('mantém compatibilidade retroativa com sessões antigas sem o campo role', async () => {
    const legacyDoc = await ActiveStrengthSessionModel.collection.insertOne({
      userId: currentAuthUserId,
      sportKey: 'strength',
      status: 'completed',
      startedAt: new Date('2026-10-01T10:00:00.000Z'),
      finishedAt: new Date('2026-10-01T10:45:00.000Z'),
      lastActivityAt: new Date('2026-10-01T10:45:00.000Z'),
      totalPausedSeconds: 0,
      durationSeconds: 2700,
      totalSets: 1,
      completedSets: 1,
      totalReps: 10,
      totalVolumeKg: 500,
      exercises: [
        {
          id: randomUUID(),
          exerciseKey: 'supino_reto',
          exerciseNameSnapshot: 'Supino Reto',
          primaryMuscleGroup: 'peito',
          order: 0,
          // sem campo `role`
          sets: [
            {
              id: randomUUID(),
              setNumber: 1,
              status: 'completed',
              type: 'working',
              reps: 10,
              load: 50,
              loadUnit: 'kg',
            },
          ],
        },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const res = await request(app)
      .get(`/api/strength/sessions/${legacyDoc.insertedId.toString()}`)
      .expect(200);

    expect(res.body.data.exercises[0].exerciseKey).toBe('supino_reto');
    // Mongoose aplica default 'primary' ao hidratar
    expect(res.body.data.exercises[0].role).toBe('primary');
  });
});
