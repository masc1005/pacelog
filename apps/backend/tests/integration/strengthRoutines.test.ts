import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { randomUUID } from 'crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app } from '../../src/app.js';
import { StrengthRoutinePlanModel } from '../../src/modules/strength/strength-routine-plan.model.js';
import { StrengthRoutineModel } from '../../src/modules/strength/strength-routine.model.js';
import { ActiveStrengthSessionModel } from '../../src/modules/strength/strength-session.model.js';
import { SessionModel } from '../../src/modules/sessions/session.model.js';
import { auth } from '../../src/config/auth.js';

describe('Strength Routine Plans & Templates Integration Tests', () => {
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
      StrengthRoutinePlanModel.deleteMany({}),
      StrengthRoutineModel.deleteMany({}),
      ActiveStrengthSessionModel.deleteMany({}),
      SessionModel.deleteMany({}),
    ]);
    currentAuthUserId = 'user-routines-1';
  });

  it('cria rotina ABC, avança fila A -> B -> C -> A, duplica ficha, preserva fichas ao excluir rotina e isola por userId', async () => {
    // 1. Criar rotina ABC com 3 fichas iniciais
    const createPlanRes = await request(app)
      .post('/api/strength/routine-plans')
      .send({
        name: 'Hipertrofia ABC',
        splitType: 'abc',
        goal: 'hypertrophy',
        isActive: true,
        initialTemplates: [
          { code: 'A', name: 'Treino A — Ombros' },
          { code: 'B', name: 'Treino B — Costas' },
          { code: 'C', name: 'Treino C — Pernas' },
        ],
      })
      .expect(201);

    const plan = createPlanRes.body.data;
    expect(plan.isActive).toBe(true);
    expect(plan.templates).toHaveLength(3);
    const [tplA, tplB, tplC] = plan.templates;
    expect(plan.nextSuggestedTemplateId).toBe(tplA.id);

    // 2. Popular exercícios em A e C (com primary + stimulus e descanso configurado)
    await request(app)
      .patch(`/api/strength/templates/${tplA.id}`)
      .send({
        exercises: [
          {
            exerciseKey: 'desenvolvimento_halteres',
            exerciseNameSnapshot: 'Desenvolvimento com Halteres',
            primaryMuscleGroup: 'ombros',
            order: 0,
            role: 'primary',
            defaultRestSeconds: 120,
            sets: [{ setNumber: 1, type: 'working', reps: 10, load: 24, loadUnit: 'kg' }],
          },
          {
            exerciseKey: 'triceps_corda',
            exerciseNameSnapshot: 'Tríceps Corda',
            primaryMuscleGroup: 'triceps',
            order: 1,
            role: 'stimulus',
            defaultRestSeconds: 60,
            sets: [{ setNumber: 1, type: 'working', reps: 12, load: 20, loadUnit: 'kg' }],
          },
        ],
      })
      .expect(200);

    await request(app)
      .patch(`/api/strength/templates/${tplC.id}`)
      .send({
        exercises: [
          {
            exerciseKey: 'agachamento_livre',
            exerciseNameSnapshot: 'Agachamento Livre',
            primaryMuscleGroup: 'quadriceps',
            order: 0,
            role: 'primary',
            defaultRestSeconds: 150,
            sets: [{ setNumber: 1, type: 'working', reps: 8, load: 80, loadUnit: 'kg' }],
          },
        ],
      })
      .expect(200);

    // 3. Iniciar sessão a partir da ficha A e concluir -> fila deve apontar para B
    const startARes = await request(app)
      .post(`/api/strength/sessions/from-template/${tplA.id}`)
      .send({ operationId: randomUUID() })
      .expect(201);

    const sessionA = startARes.body.data;
    expect(sessionA.templateId).toBe(tplA.id);
    expect(sessionA.routinePlanId).toBe(plan.id);
    expect(sessionA.exercises).toHaveLength(2);
    expect(sessionA.exercises[0].sets[0].restSeconds).toBe(120);
    expect(sessionA.exercises[1].role).toBe('stimulus');

    await request(app)
      .post(`/api/strength/sessions/${sessionA.id}/finish`)
      .send({ rpe: 8, durationMinutes: 45 })
      .expect(200);

    const overviewAfterA = await request(app)
      .get('/api/strength/routine-plans')
      .expect(200);
    expect(overviewAfterA.body.data.activePlan.nextSuggestedTemplateId).toBe(tplB.id);

    // 4. Concluir sessão de C -> wrap-around volta para A!
    const startCRes = await request(app)
      .post(`/api/strength/sessions/from-template/${tplC.id}`)
      .send({ operationId: randomUUID() })
      .expect(201);
    await request(app)
      .post(`/api/strength/sessions/${startCRes.body.data.id}/finish`)
      .send({ rpe: 8, durationMinutes: 50 })
      .expect(200);

    const overviewAfterC = await request(app)
      .get('/api/strength/routine-plans')
      .expect(200);
    expect(overviewAfterC.body.data.activePlan.nextSuggestedTemplateId).toBe(tplA.id);

    // 5. Duplicar ficha A
    const dupRes = await request(app)
      .post(`/api/strength/templates/${tplA.id}/duplicate`)
      .expect(201);
    expect(dupRes.body.data.name).toContain('(Cópia)');
    expect(dupRes.body.data.exercises).toHaveLength(2);

    // 6. Isolamento multi-usuário: outro usuário recebe 404
    currentAuthUserId = 'user-other-2';
    await request(app).get(`/api/strength/templates/${tplA.id}`).expect(404);
    await request(app)
      .post(`/api/strength/sessions/from-template/${tplA.id}`)
      .send({ operationId: randomUUID() })
      .expect(404);
    await request(app).post(`/api/strength/routine-plans/${plan.id}/activate`).expect(404);

    // 7. Excluir rotina mantendo fichas (padrão deleteTemplates=false) -> fichas vão para Fichas Avulsas
    currentAuthUserId = 'user-routines-1';
    const delPlanRes = await request(app)
      .delete(`/api/strength/routine-plans/${plan.id}`)
      .expect(200);
    expect(delPlanRes.body.data.deleted).toBe(true);
    expect(delPlanRes.body.data.detachedTemplatesCount).toBe(4); // A, B, C + cópia

    const overviewAfterDelete = await request(app)
      .get('/api/strength/routine-plans')
      .expect(200);
    expect(overviewAfterDelete.body.data.activePlan).toBeNull();
    expect(overviewAfterDelete.body.data.standaloneTemplates).toHaveLength(4);

    // Sessão histórica continua intacta
    const pastSessionRes = await request(app)
      .get(`/api/strength/sessions/${sessionA.id}`)
      .expect(200);
    expect(pastSessionRes.body.data.exercises).toHaveLength(2);
  });
});
