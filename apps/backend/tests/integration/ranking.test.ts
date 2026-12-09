import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { RankingDetailsSchema, RankingSummarySchema, TalentTreeSchema } from '@pacelog/shared';
import { app } from '../../src/app.js';
import { auth } from '../../src/config/auth.js';
import { cache } from '../../src/config/cache.js';
import { SessionModel } from '../../src/modules/sessions/session.model.js';
import { ActiveStrengthSessionModel } from '../../src/modules/strength/strength-session.model.js';
import { UserSportModel } from '../../src/modules/settings/userSport.model.js';
import { ProfileModel } from '../../src/modules/profile/profile.model.js';
import { BossGateProgressModel } from '../../src/modules/ranking/boss-gate.model.js';
import {
  buildUserRankingCacheKey,
  buildUserRankingDetailsCacheKey,
} from '../../src/modules/ranking/ranking.service.js';
import { buildUserTalentTreeCacheKey } from '../../src/modules/ranking/talent-tree.service.js';

describe('Ranking API (/api/ranking & /api/ranking/details)', () => {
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
      ProfileModel.deleteMany({}),
      BossGateProgressModel.deleteMany({}),
    ]);
    await Promise.all([
      cache.del(buildUserRankingCacheKey('usr_rank_main')),
      cache.del(buildUserRankingDetailsCacheKey('usr_rank_main')),
      cache.del(buildUserRankingCacheKey('usr_rank_other')),
      cache.del(buildUserRankingDetailsCacheKey('usr_rank_other')),
    ]);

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

  it('exige autenticação em /api/ranking e /api/ranking/details (401 UNAUTHORIZED quando deslogado)', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValueOnce(null as any);
    const res = await request(app).get('/api/ranking');
    expect(res.status).toBe(401);

    vi.mocked(auth.api.getSession).mockResolvedValueOnce(null as any);
    const detailsRes = await request(app).get('/api/ranking/details');
    expect(detailsRes.status).toBe(401);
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
    expect(initialRes.body.overall.points).toBeGreaterThan(0);
    expect(initialRes.body.bySport.map((s: any) => s.sportSlug)).toEqual(['running']);
    expect(await cache.get(buildUserRankingCacheKey(userId))).not.toBeNull();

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

  it('GET /api/ranking/details valida RankingDetailsSchema, bate 100% com /api/ranking, isola userId e invalida cache após nova sessão', async () => {
    await UserSportModel.insertMany([
      { userId, sportKey: 'running', displayName: 'Corrida', isActive: true },
      { userId, sportKey: 'strength', displayName: 'Musculação', isActive: true },
      { userId, sportKey: 'boxing', displayName: 'Boxe', isActive: false },
    ]);

    const now = Date.now();
    // Sessões de outro tenant não podem vazar
    await SessionModel.create({
      userId: 'usr_rank_other',
      sportKey: 'running',
      startedAt: new Date(now - 86400_000),
      durationSeconds: 5400,
      rpe: 9,
      sessionalLoad: 810,
      load: { srpe: 810, rpe: 9, durationMinutes: 90, calculationVersion: 1 },
      status: 'completed',
      metrics: { distanceMeters: 18000, durationSeconds: 5400, paceSecondsPerKm: 300 },
    });

    // Sessões próprias que fazem cruzar de Nv. 1 para Nv. 2+
    for (const daysAgo of [12, 10, 8, 5, 3, 1]) {
      await SessionModel.create({
        userId,
        sportKey: 'running',
        startedAt: new Date(now - daysAgo * 86400_000),
        durationSeconds: 3600,
        rpe: 8,
        sessionalLoad: 480,
        load: { srpe: 480, rpe: 8, durationMinutes: 60, calculationVersion: 1 },
        status: 'completed',
        metrics: { distanceMeters: 10000, durationSeconds: 3600, paceSecondsPerKm: 360 },
      });
    }

    const [summaryRes, detailsRes] = await Promise.all([
      request(app).get('/api/ranking'),
      request(app).get('/api/ranking/details'),
    ]);

    expect(summaryRes.status).toBe(200);
    expect(detailsRes.status).toBe(200);
    expect(RankingDetailsSchema.safeParse(detailsRes.body).success).toBe(true);

    // Soma de pillarsBreakdown igual a overall.points
    const pillarsSum = detailsRes.body.pillarsBreakdown.reduce(
      (acc: number, p: any) => acc + p.points,
      0
    );
    expect(detailsRes.body.summary.points).toBe(summaryRes.body.overall.points);
    expect(pillarsSum).toBe(summaryRes.body.overall.points);

    // Filtra apenas esportes ativos
    expect(detailsRes.body.sportContributions.map((s: any) => s.sportSlug)).toEqual([
      'running',
      'strength',
    ]);
    expect(detailsRes.body.unlockedMilestones.length).toBeGreaterThanOrEqual(2);
    expect(await cache.get(buildUserRankingDetailsCacheKey(userId))).not.toBeNull();

    // Criar nova sessão invalida user:${userId}:ranking:details
    const createRes = await request(app).post('/api/sessions').send({
      sportKey: 'running',
      startedAt: new Date().toISOString(),
      durationSeconds: 3000,
      rpe: 7,
      metrics: {
        distanceMeters: 9000,
        durationSeconds: 3000,
      },
    });
    expect(createRes.status).toBe(201);
    expect(await cache.get(buildUserRankingDetailsCacheKey(userId))).toBeNull();

    const updatedDetailsRes = await request(app).get('/api/ranking/details');
    expect(updatedDetailsRes.status).toBe(200);
    expect(updatedDetailsRes.body.summary.points).toBeGreaterThan(detailsRes.body.summary.points);
  });

  it('GET /api/ranking/talent-tree retorna Árvore de Talentos válida, cacheia em user:${userId}:ranking:tree e recalcula a Build ao alternar esporte', async () => {
    await UserSportModel.insertMany([
      { userId, sportKey: 'boxing', displayName: 'Boxe', isActive: true },
      { userId, sportKey: 'strength', displayName: 'Musculação', isActive: true },
      { userId, sportKey: 'running', displayName: 'Corrida', isActive: true },
    ]);

    const res = await request(app).get('/api/ranking/talent-tree');
    expect(res.status).toBe(200);
    expect(TalentTreeSchema.safeParse(res.body).success).toBe(true);
    expect(res.body.build.name).toBe('Combate Híbrido');
    expect(res.body.activeBranches).toHaveLength(3);
    expect(res.body.synergyNodes).toHaveLength(3);
    expect(res.body.capstoneNode?.title).toBe('Sinergia Total');
    expect(await cache.get(buildUserTalentTreeCacheKey(userId))).not.toBeNull();

    // Desativar Boxe invalida o cache e muda a Build para Atleta Híbrido
    const toggleRes = await request(app)
      .patch('/api/settings/sports/boxing')
      .send({ isActive: false });
    expect(toggleRes.status).toBe(200);
    expect(await cache.get(buildUserTalentTreeCacheKey(userId))).toBeNull();

    const updatedTree = await request(app).get('/api/ranking/talent-tree');
    expect(updatedTree.status).toBe(200);
    expect(updatedTree.body.build.name).toBe('Atleta Híbrido');
    expect(updatedTree.body.activeBranches).toHaveLength(2);
  });

  it('PATCH /api/ranking/preferences salva foco manual e retorna a rota recalculada', async () => {
    await UserSportModel.insertMany([
      { userId, sportKey: 'strength', displayName: 'Musculação', isActive: true },
      { userId, sportKey: 'boxing', displayName: 'Boxe', isActive: true },
    ]);

    const automatic = await request(app).get('/api/ranking');
    expect(automatic.status).toBe(200);
    expect(automatic.body.convergence.buildMode).toBe('hybrid');

    const lockedTitleRes = await request(app)
      .patch('/api/ranking/preferences')
      .send({ equippedSynergyTitleId: 'syn_demonio_arena' });
    expect(lockedTitleRes.status).toBe(400);
    expect(lockedTitleRes.body.error).toBe('SYNERGY_TITLE_LOCKED');

    const updateRes = await request(app)
      .patch('/api/ranking/preferences')
      .send({ convergenceFocusDomains: ['strength'] });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.convergence.isManualFocus).toBe(true);
    expect(updateRes.body.convergence.buildMode).toBe('specialist');
    expect(updateRes.body.convergence.routeId).toBe('specialist_strength');
    expect(
      (await ProfileModel.findOne({ userId }).lean())?.convergenceFocusDomains
    ).toEqual(['strength']);
    expect(await cache.get(buildUserRankingCacheKey(userId))).not.toBeNull();
  });
});
