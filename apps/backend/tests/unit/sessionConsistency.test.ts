import { describe, it, expect, vi, afterEach } from 'vitest';
import { SessionService } from '../../src/modules/sessions/session.service.js';
import { SessionModel } from '../../src/modules/sessions/session.model.js';
import { gearService } from '../../src/modules/gear/gear.service.js';
import { UserSettingsModel } from '../../src/modules/settings/settings.model.js';
import { UserSportModel } from '../../src/modules/settings/userSport.model.js';
import { InsightModel } from '../../src/modules/insights/insight.model.js';
import { HttpError } from '../../src/utils/httpError.js';

describe('SessionService — Consistência, Exclusão Atômica, Streak > 60 e Upsert 11000', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deleteSession concorrente usa findOneAndDelete atômico e decrementa equipamento apenas uma vez', async () => {
    const service = new SessionService();
    let deleted = false;

    const fakeSession = {
      _id: 'sess-atomic-1',
      userId: 'user-1',
      sportKey: 'running',
      metrics: { distanceMeters: 10000, durationSeconds: 3000, gearId: 'shoe-1' },
    };

    vi.spyOn(SessionModel, 'findOneAndDelete').mockImplementation((async () => {
      if (deleted) return null;
      deleted = true;
      return fakeSession;
    }) as any);

    const applyGearSpy = vi.spyOn(gearService, 'applyUsageDelta').mockResolvedValue(undefined);
    vi.spyOn(InsightModel, 'deleteMany').mockResolvedValue({ acknowledged: true, deletedCount: 0 } as any);
    vi.spyOn(service as any, 'invalidateUserCache').mockResolvedValue(undefined);

    const results = await Promise.allSettled([
      service.deleteSession('user-1', 'sess-atomic-1'),
      service.deleteSession('user-1', 'sess-atomic-1'),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(HttpError);
    expect(((rejected[0] as PromiseRejectedResult).reason as HttpError).status).toBe(404);
    expect(((rejected[0] as PromiseRejectedResult).reason as HttpError).code).toBe(
      'SESSION_NOT_FOUND'
    );
    expect(applyGearSpy).toHaveBeenCalledTimes(1);
  });

  it('getSessionSummary calcula streakDays sem truncar em 60 sessões (incluindo múltiplos treinos no mesmo dia)', async () => {
    const service = new SessionService();
    const now = new Date();
    const sessions: Array<{ startedAt: Date }> = [];

    // 75 dias consecutivos, sendo 15 dias com 2 treinos no mesmo dia (90 sessões no total)
    for (let dayOffset = 0; dayOffset < 75; dayOffset++) {
      const d1 = new Date(now.getTime() - dayOffset * 24 * 60 * 60 * 1000);
      sessions.push({ startedAt: d1 });
      if (dayOffset < 15) {
        const d2 = new Date(d1.getTime() - 2 * 60 * 60 * 1000);
        sessions.push({ startedAt: d2 });
      }
    }

    vi.spyOn(SessionModel, 'aggregate').mockResolvedValue([
      {
        _id: 'running',
        totalSessions: 90,
        totalDurationSeconds: 90 * 1800,
        totalSessionalLoad: 90 * 200,
        totalRpe: 90 * 7,
      },
    ] as any);

    const limitSpy = vi.fn();
    vi.spyOn(SessionModel, 'find').mockReturnValue({
      sort: () => ({
        select: () => ({
          lean: async () => sessions,
        }),
        limit: limitSpy,
      }),
    } as any);

    vi.spyOn(UserSettingsModel, 'findOne').mockReturnValue({
      select: () => ({
        lean: async () => ({ timezone: 'UTC', streakGraceDays: 0 }),
      }),
    } as any);

    const summary = await service.getSessionSummary('user-streak-75', { timeframe: 'all' });

    expect(limitSpy).not.toHaveBeenCalled();
    expect(summary.streakDays).toBeGreaterThanOrEqual(75);
  });

  it('createOrUpsertSession trata race condition E11000 no upsert por clientUuid com retry único sem 500', async () => {
    const service = new SessionService();
    const savedSession = {
      _id: 'sess-race-1',
      userId: 'user-race',
      clientUuid: '550e8400-e29b-41d4-a716-446655440123',
      sportKey: 'running',
      metrics: { distanceMeters: 5000, durationSeconds: 1500 },
    };

    vi.spyOn(UserSportModel, 'findOne').mockReturnValue({
      select: () => ({ lean: async () => null }),
    } as any);

    const dupError: any = new Error('E11000 duplicate key error');
    dupError.code = 11000;

    let attempts = 0;
    const findOneAndUpdateSpy = vi.spyOn(SessionModel, 'findOneAndUpdate').mockImplementation((() => {
      attempts += 1;
      if (attempts === 1) {
        return {
          lean: async () => {
            throw dupError;
          },
        };
      }
      return {
        lean: async () => savedSession,
      };
    }) as any);

    vi.spyOn(SessionModel, 'findOne').mockResolvedValue(savedSession as any);
    vi.spyOn(gearService, 'applyUsageDelta').mockResolvedValue(undefined);
    vi.spyOn(service as any, 'invalidateUserCache').mockResolvedValue(undefined);
    vi.spyOn(service as any, 'dispatchAlerts').mockResolvedValue(undefined);

    const res = await service.createOrUpsertSession('user-race', {
      sportKey: 'running',
      clientUuid: '550e8400-e29b-41d4-a716-446655440123',
      rpe: 7,
      startedAt: new Date(),
      metrics: { distanceMeters: 5000, durationSeconds: 1500 },
    } as any);

    expect(res).toBe(savedSession);
    expect(findOneAndUpdateSpy).toHaveBeenCalledTimes(2);
    expect(findOneAndUpdateSpy.mock.calls[1][2]).toMatchObject({ upsert: false });
  });
});
