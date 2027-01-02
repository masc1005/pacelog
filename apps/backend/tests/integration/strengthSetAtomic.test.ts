import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { randomUUID } from 'crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app } from '../../src/app.js';
import { ActiveStrengthSessionModel } from '../../src/modules/strength/strength-session.model.js';
import { auth } from '../../src/config/auth.js';

describe('Strength Set Atomic Updates & Undo Integration Tests', () => {
  let mongoServer: MongoMemoryServer;
  let currentAuthUserId: string | null = null;
  let previousSanitizeFilter: boolean | undefined;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    previousSanitizeFilter = mongoose.get('sanitizeFilter');
    mongoose.set('sanitizeFilter', true);

    vi.spyOn(auth.api, 'getSession').mockImplementation(async () => {
      if (!currentAuthUserId) return null;
      return {
        session: {
          id: 'test-session-atomic',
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
    mongoose.set('sanitizeFilter', previousSanitizeFilter ?? false);
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    await ActiveStrengthSessionModel.deleteMany({});
    currentAuthUserId = 'user-atomic-sets-1';
  });

  it('persiste undo de série (status: planned), limpa completedAt/rpe e suporta cliques concorrentes atômicos sem perda', async () => {
    const startRes = await request(app)
      .post('/api/strength/sessions')
      .send({ operationId: randomUUID() })
      .expect(201);
    const sessionId = startRes.body.data.id;

    const activeRes = await request(app)
      .get('/api/strength/sessions/active')
      .expect(200);
    expect(activeRes.body.data.id).toBe(sessionId);

    const exId = randomUUID();
    await request(app)
      .post(`/api/strength/sessions/${sessionId}/exercises`)
      .send({
        id: exId,
        operationId: randomUUID(),
        exerciseKey: 'supino_inclinado',
        exerciseNameSnapshot: 'Supino Inclinado',
        primaryMuscleGroup: 'peito',
      })
      .expect(200);

    const setIds = [randomUUID(), randomUUID(), randomUUID()];
    for (const id of setIds) {
      await request(app)
        .post(`/api/strength/sessions/${sessionId}/sets`)
        .send({
          id,
          operationId: randomUUID(),
          exerciseId: exId,
          type: 'working',
          reps: 10,
          load: 60,
          loadUnit: 'kg',
        })
        .expect(200);
    }

    // 1. Concluir 3 séries em paralelo (atomic findOneAndUpdate com arrayFilters — zero VersionError)
    const opId1 = randomUUID();
    const responses = await Promise.all([
      request(app)
        .post(`/api/strength/sessions/${sessionId}/sets/complete`)
        .send({ operationId: opId1, exerciseId: exId, setId: setIds[0], reps: 10, load: 60, rpe: 8 }),
      request(app)
        .post(`/api/strength/sessions/${sessionId}/sets/complete`)
        .send({ operationId: randomUUID(), exerciseId: exId, setId: setIds[1], reps: 10, load: 62.5, rpe: 8.5 }),
      request(app)
        .post(`/api/strength/sessions/${sessionId}/sets/complete`)
        .send({ operationId: randomUUID(), exerciseId: exId, setId: setIds[2], reps: 9, load: 65, rpe: 9 }),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(200);
    }

    // 2. Idempotência: reenviar o mesmo operationId não incrementa clientVersion novamente
    const activeBeforeRetry = await request(app)
      .get('/api/strength/sessions/active')
      .expect(200);
    const versionBeforeRetry = activeBeforeRetry.body.data.clientVersion;
    expect(
      activeBeforeRetry.body.data.exercises[0].sets.map((s: any) => s.status)
    ).toEqual(['completed', 'completed', 'completed']);

    const retryRes = await request(app)
      .post(`/api/strength/sessions/${sessionId}/sets/complete`)
      .send({ operationId: opId1, exerciseId: exId, setId: setIds[0], reps: 10, load: 60, rpe: 8 })
      .expect(200);
    expect(retryRes.body.data.clientVersion).toBe(versionBeforeRetry);

    // 3. Desfazer check (Undo) na série 2 e limpar RPE -> persiste de verdade no MongoDB
    const undoRes = await request(app)
      .patch(`/api/strength/sessions/${sessionId}/exercises/${exId}/sets/${setIds[1]}`)
      .send({ status: 'planned', rpe: null })
      .expect(200);

    const undoneSet = undoRes.body.data.exercises[0].sets.find((s: any) => s.id === setIds[1]);
    expect(undoneSet.status).toBe('planned');
    expect(undoneSet.completedAt).toBeUndefined();
    expect(undoneSet.rpe).toBeUndefined();

    // Confirma via GET /active que o undo realmente foi persistido no banco
    const afterUndo = await request(app)
      .get('/api/strength/sessions/active')
      .expect(200);
    const persistedSet2 = afterUndo.body.data.exercises[0].sets.find((s: any) => s.id === setIds[1]);
    expect(persistedSet2.status).toBe('planned');
    expect(persistedSet2.completedAt).toBeUndefined();
    expect(persistedSet2.rpe).toBeUndefined();
  });
});
