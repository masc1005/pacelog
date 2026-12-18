import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  cache,
  InMemoryCache,
  UpstashCache,
  type UpstashClientLike,
} from '../../src/config/cache.js';
import {
  buildGoalsCacheKey,
  buildProgressCacheKey,
  getOrSetJsonCache,
  invalidateUserGoalsCache,
  invalidateUserProgressCache,
} from '../../src/modules/progress/progress.cache.js';
import {
  buildUserRankingCacheKey,
  buildUserRankingDetailsCacheKey,
  buildUserTalentTreeCacheKey,
  invalidateUserDomainCaches,
} from '../../src/config/userDomainCache.js';
import { invalidateUserRankingCache } from '../../src/modules/ranking/ranking.service.js';
import { isTestErrorRouteEnabled } from '../../src/app.js';

describe('Cache Service — InMemoryCache, UpstashCache e invalidação O(1) sem KEYS', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('InMemoryCache.keys filtra e remove entradas expiradas antes de retornar', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-17T12:00:00.000Z'));

    const mem = new InMemoryCache();
    await mem.set('user:1:a', '1', { ex: 10 });
    await mem.set('user:1:b', '2', { ex: 60 });

    vi.advanceTimersByTime(15_000);

    const remaining = await mem.keys('user:1:*');
    expect(remaining).toEqual(['user:1:b']);
    expect(await mem.get('user:1:a')).toBeNull();
  });

  it('InMemoryCache.delMany remove múltiplas chaves deduplicadas e é no-op para array vazio', async () => {
    const mem = new InMemoryCache();
    await mem.set('k1', 'v1', { ex: 60 });
    await mem.set('k2', 'v2', { ex: 60 });
    await mem.set('k3', 'v3', { ex: 60 });

    expect(await mem.delMany([])).toBe(0);
    expect(await mem.delMany(['k1', 'k2', 'k1'])).toBe(2);
    expect(await mem.get('k1')).toBeNull();
    expect(await mem.get('k2')).toBeNull();
    expect(await mem.get('k3')).toBe('v3');
  });

  it('UpstashCache.delMany faz uma única chamada REST e UpstashCache.incr executa Lua atômico com TTL', async () => {
    const mockClient: UpstashClientLike = {
      get: vi.fn(),
      set: vi.fn(),
      del: vi.fn().mockResolvedValue(2),
      keys: vi.fn().mockResolvedValue([]),
      eval: vi.fn().mockResolvedValue(1),
    };

    const upstash = new UpstashCache(mockClient);

    expect(await upstash.delMany([])).toBe(0);
    expect(mockClient.del).not.toHaveBeenCalled();

    await upstash.delMany(['a', 'b', 'a']);
    expect(mockClient.del).toHaveBeenCalledTimes(1);
    expect(mockClient.del).toHaveBeenCalledWith('a', 'b');

    const count = await upstash.incr('rl:ai:user-1:100', 60);
    expect(count).toBe(1);
    expect(mockClient.eval).toHaveBeenCalledTimes(1);
    const [script, keys, args] = (mockClient.eval as any).mock.calls[0];
    expect(String(script)).toContain("redis.call('INCR', KEYS[1])");
    expect(String(script)).toContain("redis.call('TTL', KEYS[1]) == -1");
    expect(String(script)).toContain("redis.call('EXPIRE', KEYS[1]");
    expect(keys).toEqual(['rl:ai:user-1:100']);
    expect(args).toEqual([60]);
  });

  it('mantém /api/test-error sempre desabilitada em produção mesmo com ENABLE_TEST_ERROR_ROUTE=true', () => {
    expect(
      isTestErrorRouteEnabled({ NODE_ENV: 'production', ENABLE_TEST_ERROR_ROUTE: 'true' })
    ).toBe(false);
    expect(
      isTestErrorRouteEnabled({ NODE_ENV: 'production', ENABLE_TEST_ERROR_ROUTE: undefined })
    ).toBe(false);
    expect(
      isTestErrorRouteEnabled({ NODE_ENV: 'staging', ENABLE_TEST_ERROR_ROUTE: undefined })
    ).toBe(false);
    expect(
      isTestErrorRouteEnabled({ NODE_ENV: 'staging', ENABLE_TEST_ERROR_ROUTE: 'true' })
    ).toBe(true);
    expect(
      isTestErrorRouteEnabled({ NODE_ENV: 'development', ENABLE_TEST_ERROR_ROUTE: undefined })
    ).toBe(true);
    expect(
      isTestErrorRouteEnabled({ NODE_ENV: 'test', ENABLE_TEST_ERROR_ROUTE: undefined })
    ).toBe(true);
  });

  it('invalidação de progress, goals e ranking funciona em O(1) sem chamar cache.keys()', async () => {
    const keysSpy = vi.spyOn(cache, 'keys');
    const userId = 'user-cache-o1';

    let progressLoads = 0;
    const progKey = buildProgressCacheKey(userId, 'by-sport:running');
    const p1 = await getOrSetJsonCache(progKey, 300, async () => {
      progressLoads += 1;
      return { v: progressLoads };
    });
    const p2 = await getOrSetJsonCache(progKey, 300, async () => {
      progressLoads += 1;
      return { v: progressLoads };
    });
    expect(p1.v).toBe(1);
    expect(p2.v).toBe(1); // hit no cache

    await invalidateUserProgressCache(userId);
    const p3 = await getOrSetJsonCache(progKey, 300, async () => {
      progressLoads += 1;
      return { v: progressLoads };
    });
    expect(p3.v).toBe(2); // recalculado após invalidação versionada

    let goalLoads = 0;
    const goalKey = buildGoalsCacheKey(userId, 'list:active:running:sport:weekly');
    await getOrSetJsonCache(goalKey, 180, async () => {
      goalLoads += 1;
      return { g: goalLoads };
    });
    await invalidateUserGoalsCache(userId);
    const g2 = await getOrSetJsonCache(goalKey, 180, async () => {
      goalLoads += 1;
      return { g: goalLoads };
    });
    expect(g2.g).toBe(2);

    await cache.set(buildUserRankingCacheKey(userId), '{"ok":true}', { ex: 300 });
    await cache.set(buildUserRankingDetailsCacheKey(userId), '{"ok":true}', { ex: 300 });
    await cache.set(buildUserTalentTreeCacheKey(userId), '{"ok":true}', { ex: 300 });
    await invalidateUserRankingCache(userId);
    expect(await cache.get(buildUserRankingCacheKey(userId))).toBeNull();
    expect(await cache.get(buildUserRankingDetailsCacheKey(userId))).toBeNull();
    expect(await cache.get(buildUserTalentTreeCacheKey(userId))).toBeNull();

    // Invalidação multi-domínio (usada por session/strength/profile/settings) limpa ranking + progress + goals em O(1)
    await cache.set(buildUserRankingCacheKey(userId), '{"ok":true}', { ex: 300 });
    await invalidateUserDomainCaches(userId);
    expect(await cache.get(buildUserRankingCacheKey(userId))).toBeNull();
    const p4 = await getOrSetJsonCache(progKey, 300, async () => {
      progressLoads += 1;
      return { v: progressLoads };
    });
    const g3 = await getOrSetJsonCache(goalKey, 180, async () => {
      goalLoads += 1;
      return { g: goalLoads };
    });
    expect(p4.v).toBe(3);
    expect(g3.g).toBe(3);

    // Nenhuma chamada bloqueante a KEYS foi executada
    expect(keysSpy).not.toHaveBeenCalled();
  });
});
