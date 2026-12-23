import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { randomUUID } from 'crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app } from '../../src/app.js';
import { ActiveStrengthSessionModel } from '../../src/modules/strength/strength-session.model.js';
import { SessionModel } from '../../src/modules/sessions/session.model.js';
import { auth } from '../../src/config/auth.js';

describe('Strength Automatic Session RPE & sRPE Integration Tests', () => {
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
      SessionModel.deleteMany({}),
    ]);
    currentAuthUserId = 'user-auto-rpe-1';
  });

  it('ignora RPE manual no fechamento quando há séries VL com RPE, grava média exata (1 casa) + sRPE e recalcula em edição pós-treino', async () => {
    // 1. Iniciar sessão e adicionar exercício
    const startRes = await request(app)
      .post('/api/strength/sessions')
      .send({ operationId: randomUUID() })
      .expect(201);
    const sessionId = startRes.body.data.id;

    const exId = randomUUID();
    await request(app)
      .post(`/api/strength/sessions/${sessionId}/exercises`)
      .send({
        id: exId,
        operationId: randomUUID(),
        exerciseKey: 'supino_reto',
        exerciseNameSnapshot: 'Supino Reto',
        primaryMuscleGroup: 'peito',
      })
      .expect(200);

    // 2. Adicionar 1 série AQ (RPE 5 - deve ser ignorada) + 3 séries VL (RPE 8, 8.5, 9 -> média 8.5)
    const setsToAdd = [
      { id: randomUUID(), type: 'warmup', reps: 12, load: 40, rpe: 5 },
      { id: randomUUID(), type: 'working', reps: 10, load: 80, rpe: 8 },
      { id: randomUUID(), type: 'working', reps: 10, load: 80, rpe: 8.5 },
      { id: randomUUID(), type: 'working', reps: 9, load: 80, rpe: 9 },
    ];

    for (const s of setsToAdd) {
      await request(app)
        .post(`/api/strength/sessions/${sessionId}/sets`)
        .send({
          id: s.id,
          operationId: randomUUID(),
          exerciseId: exId,
          type: s.type,
          reps: s.reps,
          load: s.load,
          loadUnit: 'kg',
        })
        .expect(200);

      await request(app)
        .post(`/api/strength/sessions/${sessionId}/sets/complete`)
        .send({
          operationId: randomUUID(),
          exerciseId: exId,
          setId: s.id,
          reps: s.reps,
          load: s.load,
          rpe: s.rpe,
        })
        .expect(200);
    }

    // 3. Finalizar tentando enviar rpe manual 4 -> backend DEVE ignorar e gravar 8.5
    const finishRes = await request(app)
      .post(`/api/strength/sessions/${sessionId}/finish`)
      .send({ rpe: 4, durationMinutes: 48 })
      .expect(200);

    expect(finishRes.body.data.rpe).toBe(8.5);
    expect(finishRes.body.data.rpeSource).toBe('valid_sets_avg');
    expect(finishRes.body.data.sRPE).toBe(Math.round(8.5 * 48)); // 408

    const syncedMain = await SessionModel.findById(sessionId).lean();
    expect(syncedMain?.rpe).toBe(8.5);
    expect(syncedMain?.sessionalLoad).toBe(408);

    // 4. Edição pós-treino: promover a série AQ (RPE 5) para VL + ajustar RPE -> média muda automaticamente
    const editCompletedRes = await request(app)
      .patch(`/api/strength/sessions/${sessionId}/exercises/${exId}/sets`)
      .send({
        sets: [
          { id: setsToAdd[0].id, type: 'working', reps: 12, load: 40, loadUnit: 'kg', rpe: 7 },
          { id: setsToAdd[1].id, type: 'working', reps: 10, load: 80, loadUnit: 'kg', rpe: 8 },
          { id: setsToAdd[2].id, type: 'working', reps: 10, load: 80, loadUnit: 'kg', rpe: 8.5 },
          { id: setsToAdd[3].id, type: 'working', reps: 9, load: 80, loadUnit: 'kg', rpe: 9.5 },
        ],
      })
      .expect(200);

    // Média: (7 + 8 + 8.5 + 9.5) / 4 = 8.25 -> 8.3; sRPE = Math.round(8.3 * 48) = 398
    expect(editCompletedRes.body.data.rpe).toBe(8.3);
    expect(editCompletedRes.body.data.rpeSource).toBe('valid_sets_avg');
    expect(editCompletedRes.body.data.sRPE).toBe(398);

    // 5. Corrigir duração na sessão concluída -> recalcula sRPE automaticamente (8.3 * 60 = 498)
    const patchDurRes = await request(app)
      .patch(`/api/strength/sessions/${sessionId}`)
      .send({ durationMinutes: 60 })
      .expect(200);

    expect(patchDurRes.body.data.rpe).toBe(8.3);
    expect(patchDurRes.body.data.sRPE).toBe(498);

    const syncedAfterDur = await SessionModel.findById(sessionId).lean();
    expect(syncedAfterDur?.sessionalLoad).toBe(498);
  });

  it('usa manual_fallback quando 0 séries VL têm RPE e promove para valid_sets_avg se o atleta preencher RPE pós-treino', async () => {
    const startRes = await request(app)
      .post('/api/strength/sessions')
      .send({ operationId: randomUUID() })
      .expect(201);
    const sessionId = startRes.body.data.id;

    const exId = randomUUID();
    await request(app)
      .post(`/api/strength/sessions/${sessionId}/exercises`)
      .send({
        id: exId,
        operationId: randomUUID(),
        exerciseKey: 'agachamento_livre',
        exerciseNameSnapshot: 'Agachamento Livre',
        primaryMuscleGroup: 'quadriceps',
      })
      .expect(200);

    const setId = randomUUID();
    await request(app)
      .post(`/api/strength/sessions/${sessionId}/sets`)
      .send({
        id: setId,
        operationId: randomUUID(),
        exerciseId: exId,
        type: 'working',
        reps: 8,
        load: 100,
        loadUnit: 'kg',
      })
      .expect(200);

    await request(app)
      .post(`/api/strength/sessions/${sessionId}/sets/complete`)
      .send({
        operationId: randomUUID(),
        exerciseId: exId,
        setId,
        reps: 8,
        load: 100,
      })
      .expect(200);

    // Finalizar com fallback manual 7
    const finishRes = await request(app)
      .post(`/api/strength/sessions/${sessionId}/finish`)
      .send({ rpe: 7, durationMinutes: 50 })
      .expect(200);

    expect(finishRes.body.data.rpe).toBe(7);
    expect(finishRes.body.data.rpeSource).toBe('manual_fallback');
    expect(finishRes.body.data.sRPE).toBe(350);

    // Preencher RPE na série VL pós-treino -> promove automaticamente para valid_sets_avg
    const promoteRes = await request(app)
      .patch(`/api/strength/sessions/${sessionId}/exercises/${exId}/sets`)
      .send({
        sets: [
          { id: setId, type: 'working', reps: 8, load: 100, loadUnit: 'kg', rpe: 9 },
        ],
      })
      .expect(200);

    expect(promoteRes.body.data.rpe).toBe(9);
    expect(promoteRes.body.data.rpeSource).toBe('valid_sets_avg');
    expect(promoteRes.body.data.sRPE).toBe(450);

    // Apagar RPE de todas as séries VL -> sem NaN, rpeSource = 'none'
    const clearRes = await request(app)
      .patch(`/api/strength/sessions/${sessionId}/exercises/${exId}/sets`)
      .send({
        sets: [
          { id: setId, type: 'working', reps: 8, load: 100, loadUnit: 'kg', rpe: null },
        ],
      })
      .expect(200);

    expect(clearRes.body.data.rpe).toBeUndefined();
    expect(clearRes.body.data.rpeSource).toBe('none');
    expect(clearRes.body.data.sRPE).toBeNull();
  });
});
