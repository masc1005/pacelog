import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app } from '../../src/app.js';
import { SportModel } from '../../src/modules/sports/sport.model.js';
import { UserSportModel } from '../../src/modules/settings/userSport.model.js';
import { settingsService } from '../../src/modules/settings/settings.service.js';
import { seedSports, OFFICIAL_SPORTS } from '../../src/modules/sports/sport.seed.js';

describe('Sports Module Integration Tests', () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await SportModel.deleteMany({});
    await UserSportModel.deleteMany({});
  });

  it('seedSports deve inserir os 9 esportes oficiais (incluindo fitdance) de forma idempotente sem sobrescrever UserSport', async () => {
    // Simula banco legado com apenas os 8 esportes anteriores e configuração customizada do usuário
    await SportModel.insertMany(OFFICIAL_SPORTS.filter((s) => s.sportKey !== 'fitdance'));
    await UserSportModel.create({
      userId: 'existing-athlete-1',
      sportKey: 'running',
      isCustom: false,
      displayName: 'Corrida de Rua Custom',
      icon: 'Activity',
      color: '#00F0FF',
      isActive: false,
      metricsConfig: [
        { metricKey: 'distanceKm', label: 'Distância', visible: true, order: 0, isDefault: true, isMandatory: true },
      ],
    });

    await seedSports();
    const countFirst = await SportModel.countDocuments();
    expect(countFirst).toBe(9);

    // Executar novamente não deve duplicar registros
    await seedSports();
    const countSecond = await SportModel.countDocuments();
    expect(countSecond).toBe(9);

    // getUserSports faz backfill idempotente de fitdance sem alterar a configuração salva do usuário
    const userSports = await settingsService.getUserSports('existing-athlete-1');
    expect(userSports).toHaveLength(9);
    const savedRunning = userSports.find((s) => s.sportKey === 'running');
    expect(savedRunning?.displayName).toBe('Corrida de Rua Custom');
    expect(savedRunning?.isActive).toBe(false);
    const backfilledFitDance = userSports.find((s) => s.sportKey === 'fitdance');
    expect(backfilledFitDance).toBeDefined();
    expect(backfilledFitDance?.isActive).toBe(false);
  });

  it('GET /api/sports deve retornar lista dos esportes ativos ordenados', async () => {
    await seedSports();

    const res = await request(app).get('/api/sports');

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('sports');
    expect(Array.isArray(res.body.sports)).toBe(true);
    expect(res.body.sports.length).toBe(9);

    const keys = res.body.sports.map((s: any) => s.sportKey);
    expect(keys).toEqual([
      'running',
      'football',
      'futevolei',
      'boxing',
      'strength',
      'swimming',
      'cycling',
      'jiujitsu',
      'fitdance',
    ]);
  });
});
