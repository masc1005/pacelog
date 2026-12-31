import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { randomUUID } from 'crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { encodePolyline } from '@pacelog/shared';
import { app } from '../../src/app.js';
import { SessionModel } from '../../src/modules/sessions/session.model.js';
import { SessionRouteModel } from '../../src/modules/sessions/session-route.model.js';
import { auth } from '../../src/config/auth.js';

describe('GPS Sessions & Session Routes Integration Tests', () => {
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
      SessionModel.deleteMany({}),
      SessionRouteModel.deleteMany({}),
    ]);
    currentAuthUserId = 'athlete-gps-1';
  });

  const sampleCoords = [
    { lat: -23.5505, lng: -46.6333 },
    { lat: -23.5515, lng: -46.6333 },
    { lat: -23.5525, lng: -46.6333 },
  ];

  const sampleRouteData = {
    summary: {
      source: 'pwa_live' as const,
      encodedPolyline: encodePolyline(sampleCoords),
      bounds: {
        minLat: -23.5525,
        maxLat: -23.5505,
        minLng: -46.6333,
        maxLng: -46.6333,
      },
      totalDistanceMeters: 5000,
      movingDurationSeconds: 1500,
      elapsedDurationSeconds: 1560,
      elevationGainMeters: 42,
      elevationLossMeters: 38,
      maxSpeedMs: 4.5,
      avgSpeedMs: 3.33,
      pointsCount: 3,
      hasBackgroundGaps: false,
    },
    stream: [
      { elapsedSec: 0, distanceM: 0, lat: -23.5505, lng: -46.6333, eleM: 760, speedMs: 3.2 },
      { elapsedSec: 750, distanceM: 2500, lat: -23.5515, lng: -46.6333, eleM: 782, speedMs: 3.4 },
      { elapsedSec: 1500, distanceM: 5000, lat: -23.5525, lng: -46.6333, eleM: 764, speedMs: 3.5 },
    ],
  };

  it('mantém 100% de retrocompatibilidade em sessão Manual (sem routeSummary nem session_routes)', async () => {
    const res = await request(app)
      .post('/api/sessions')
      .send({
        sportKey: 'running',
        durationSeconds: 1800,
        rpe: 6,
        metrics: {
          distanceMeters: 5000,
          durationSeconds: 1800,
        },
      })
      .expect(201);

    const sessionId = res.body.data.id;
    expect(res.body.data.routeSummary).toBeUndefined();

    // Nenhum documento criado em session_routes
    const routeCount = await SessionRouteModel.countDocuments({ sessionId });
    expect(routeCount).toBe(0);

    // GET /:id/route retorna 404 limpo
    await request(app).get(`/api/sessions/${sessionId}/route`).expect(404);
  });

  it('salva sessão GPS com routeData, valida isolamento multi-tenant, idempotência por clientUuid e exclusão em cascata', async () => {
    const clientUuid = randomUUID();

    const createRes = await request(app)
      .post('/api/sessions')
      .send({
        clientUuid,
        sportKey: 'running',
        durationSeconds: 1500,
        rpe: 7,
        metrics: {
          distanceMeters: 5000,
          durationSeconds: 1500,
          elevationGainMeters: 42,
        },
        routeData: sampleRouteData,
      })
      .expect(201);

    const sessionId = createRes.body.data.id;
    expect(createRes.body.data.routeSummary?.totalDistanceMeters).toBe(5000);
    expect(createRes.body.data.routeSummary?.source).toBe('pwa_live');

    // GET /api/sessions/:id/route retorna stream completo para o dono
    const routeRes = await request(app)
      .get(`/api/sessions/${sessionId}/route`)
      .expect(200);
    expect(routeRes.body.data.sessionId).toBe(sessionId);
    expect(routeRes.body.data.stream).toHaveLength(3);

    // Idempotência via clientUuid: reenvio offline não duplica sessão nem rota
    const replayRes = await request(app)
      .post('/api/sessions')
      .send({
        clientUuid,
        sportKey: 'running',
        durationSeconds: 1500,
        rpe: 7,
        metrics: {
          distanceMeters: 5000,
          durationSeconds: 1500,
          elevationGainMeters: 42,
        },
        routeData: sampleRouteData,
      })
      .expect(201);

    expect(replayRes.body.data.id).toBe(sessionId);
    expect(await SessionModel.countDocuments({ userId: 'athlete-gps-1' })).toBe(1);
    expect(await SessionRouteModel.countDocuments({ userId: 'athlete-gps-1' })).toBe(1);

    // Isolamento multi-tenant: outro usuário recebe 404 na rota
    currentAuthUserId = 'athlete-other-2';
    await request(app).get(`/api/sessions/${sessionId}/route`).expect(404);

    // Volta para o dono e exclui sessão -> cascata remove session_routes
    currentAuthUserId = 'athlete-gps-1';
    await request(app).delete(`/api/sessions/${sessionId}`).expect(204);
    expect(await SessionRouteModel.countDocuments({ sessionId })).toBe(0);
  });
});
