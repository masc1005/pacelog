import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { RankingSummarySchema } from '@pacelog/shared';
import { app } from '../../src/app.js';
import { auth } from '../../src/config/auth.js';
import { cache } from '../../src/config/cache.js';
import { SessionModel } from '../../src/modules/sessions/session.model.js';
import { ActiveStrengthSessionModel } from '../../src/modules/strength/strength-session.model.js';
import { UserSportModel } from '../../src/modules/settings/userSport.model.js';
import { buildUserRankingCacheKey } from '../../src/modules/ranking/ranking.service.js';

describe('Ranking API (/api/ranking)', () => {
  let mongoServer: MongoMemoryServer;
  let userId = 'usr_rank_main';

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  }, 60000);

  afterAll(async () => {
    await new Promise((resolve) => setTimeout(resolve, 60));
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    await Promise.all([
      SessionModel.deleteMany({}),
      ActiveStrengthSessionModel.deleteMany({}),
      UserSportModel.deleteMany({}),
    ]);
    await cache.del(buildUserRankingCacheKey('usr_rank_main'));
    await cache.del(buildUserRankingCacheKey('usr_rank_other'));

    userId = 'usr_rank_main';
    vi.spyOn(auth.api, 'getSession').mockImplementation(async () => ({
      session: {
        id: 'session-rank',
        userId,
        expiresAt: new Date(Date.now() + 3600_000),
        createdAt: new Date(),
        updatedAt: new Date(),
        token: 'test-token',
      },
      user: {
        id: userId,
        email: 'atleta@pacelog.app',
        name: 'Atleta Rank',
        emailVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    }) as any);
  });

  it('exige autenticação (401 UNAUTHORIZED quando deslogado)', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValueOnce(null as any);
    const res = await request(app).get('/api/ranking');
    expect(res.status).toBe(401);
  });

  it('retorna payload válido segundo RankingSummarySchema e inicia em Humano Comum (Nv. 1)', async () => {
    await UserSportModel.create({
      userId,
      sportKey: 'running',
      displayName: 'Corrida',
      isActive: true,
    });

    const res = await request(app).get('/api/ranking');
    expect(res.status).toBe(200);

    const parsed = RankingSummarySchema.safeParse(res.body);
    expect(parsed.success).toBe(true);
    expect(res.body.overall.tier.level).toBe(1);
    expect(res.body.overall.tier.title).toBe('Humano Comum');
    expect(res.body.overall.points).toBe(0);
    expect(res.body.bySport).toHaveLength(1);
    expect(res.body.bySport[0].sportSlug).toBe('running');
  });

  it('retorna em bySport estritamente esportes ativos em UserSportModel e invalida cache ao alternar esporte nas configurações', async () => {
    await UserSportModel.insertMany([
      { userId, sportKey: 'running', displayName: 'Corrida', isActive: true },
      { userId, sportKey: 'boxing', displayName: 'Boxe', isActive: false },
    ]);

    // Sessão histórica de boxe (esporte desativado) + natação (nem configurado)
    await SessionModel.insertMany([
      {
        userId,
        sportKey: 'boxing',
        startedAt: new Date(Date.now() - 2 * 86400_000),
        durationSeconds: 3600,
        rpe: 8,
        sessionalLoad: 480,
        load: { srpe: 480, rpe: 8, durationMinutes: 60, calculationVersion: 1 },
        status: 'completed',
        metrics: { rounds: 10 },
      },
      {
        userId,
        sportKey: 'swimming',
        startedAt: new Date(Date.now() - 4 * 86400_000),
        durationSeconds: 2700,
        rpe: 7,
        sessionalLoad: 315,
        load: { srpe: 315, rpe: 7, durationMinutes: 45, calculationVersion: 1 },
        status: 'completed',
        metrics: { totalDistanceMeters: 1500 },
      },
    ]);

    const initialRes = await request(app).get('/api/ranking');
    expect(initialRes.status).toBe(200);
    // Pontos das sessões históricas contam no overall, mas bySport traz SOMENTE 'running'
    expect(initialRes.body.overall.points).toBeGreaterThan(0);
    expect(initialRes.body.bySport.map((s: any) => s.sportSlug)).toEqual(['running']);
    expect(await cache.get(buildUserRankingCacheKey(userId))).not.toBeNull();

    // Ativar 'boxing' via PATCH /api/settings/sports/boxing deve invalidar o cache e exibi-lo em bySport
    const toggleRes = await request(app)
      .patch('/api/settings/sports/boxing')
      .send({ isActive: true });
    expect(toggleRes.status).toBe(200);
    expect(await cache.get(buildUserRankingCacheKey(userId))).toBeNull();

    const afterEnableRes = await request(app).get('/api/ranking');
    expect(afterEnableRes.status).toBe(200);
    expect(afterEnableRes.body.bySport.map((s: any) => s.sportSlug)).toEqual([
      'boxing',
      'running',
    ]);
  });

  it('isola estritamente os dados por userId e invalida o cache ao registrar nova sessão', async () => {
    await UserSportModel.create({
      userId,
      sportKey: 'running',
      displayName: 'Corrida',
      isActive: true,
    });

    const now = Date.now();
    for (let i = 0; i < 12; i++) {
      await SessionModel.create({
        userId: 'usr_rank_other',
        sportKey: 'running',
        startedAt: new Date(now - i * 2 * 86400_000),
        durationSeconds: 3600,
        rpe: 8,
        sessionalLoad: 480,
        load: { srpe: 480, rpe: 8, durationMinutes: 60, calculationVersion: 1 },
        status: 'completed',
        metrics: { distanceMeters: 10000, durationSeconds: 3600, paceSecondsPerKm: 360 },
      });
    }

    const initialRes = await request(app).get('/api/ranking');
    expect(initialRes.status).toBe(200);
    expect(initialRes.body.overall.points).toBe(0);
    expect(await cache.get(buildUserRankingCacheKey(userId))).not.toBeNull();

    const createSessionRes = await request(app).post('/api/sessions').send({
      sportKey: 'running',
      startedAt: new Date().toISOString(),
      durationSeconds: 2700,
      rpe: 7,
      metrics: {
        distanceMeters: 8000,
        durationSeconds: 2700,
      },
    });
    expect(createSessionRes.status).toBe(201);
    expect(await cache.get(buildUserRankingCacheKey(userId))).toBeNull();

    const updatedRes = await request(app).get('/api/ranking');
    expect(updatedRes.status).toBe(200);
    expect(updatedRes.body.overall.points).toBeGreaterThan(0);
    expect(
      updatedRes.body.bySport.find((s: any) => s.sportSlug === 'running')?.sessionsCount
    ).toBe(1);

    userId = 'usr_rank_other';
    const otherRes = await request(app).get('/api/ranking');
    expect(otherRes.status).toBe(200);
    expect(otherRes.body.overall.points).toBeGreaterThan(updatedRes.body.overall.points);
  });
});
