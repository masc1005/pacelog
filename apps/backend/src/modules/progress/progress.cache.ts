import { cache } from '../../config/cache.js';

export const PROGRESS_CACHE_TTL_SECONDS = 300; // 5 min
export const GOALS_CACHE_TTL_SECONDS = 180; // 3 min
export const SPORTS_CATALOG_CACHE_TTL_SECONDS = 3600; // 60 min

export const SPORTS_CATALOG_CACHE_KEY = 'sports:catalog:v1';

export function buildProgressCacheKey(userId: string, suffix: string): string {
  return `progress:v1:${userId}:${suffix}`;
}

export function buildGoalsCacheKey(userId: string, suffix: string): string {
  return `goals:v1:${userId}:${suffix}`;
}

/**
 * Executa `compute` com cache Redis/Upstash (ou in-memory em dev),
 * degradando silenciosamente caso o cache esteja indisponível.
 */
export async function getOrSetJsonCache<T>(
  key: string,
  ttlSeconds: number,
  compute: () => Promise<T>
): Promise<T> {
  try {
    const cached = await cache.get(key);
    if (cached) {
      return JSON.parse(cached) as T;
    }
  } catch {
    // Cache inválido ou indisponível: recalcula abaixo
  }

  const fresh = await compute();
  try {
    await cache.set(key, JSON.stringify(fresh), { ex: ttlSeconds });
  } catch {
    // Não falha a requisição se a escrita no cache falhar
  }
  return fresh;
}

export async function invalidateUserProgressCache(userId: string): Promise<void> {
  try {
    const keys = await cache.keys(`progress:v1:${userId}:*`);
    const fixedKeys = [
      buildProgressCacheKey(userId, 'overview'),
      buildProgressCacheKey(userId, 'prs'),
      buildProgressCacheKey(userId, 'deload:0'),
      buildProgressCacheKey(userId, 'fatigue:0'),
      buildProgressCacheKey(userId, 'summary:w0'),
      buildProgressCacheKey(userId, 'comparison:p30:0'),
      buildProgressCacheKey(userId, 'comparison:p28:0'),
      buildProgressCacheKey(userId, 'weight:42'),
    ];
    const allKeys = Array.from(new Set([...fixedKeys, ...keys]));
    await Promise.all(allKeys.map((k) => cache.del(k)));
  } catch (err) {
    console.warn('[ProgressCache] Falha ao invalidar cache de progresso:', err);
  }
}

export async function invalidateUserGoalsCache(userId: string): Promise<void> {
  try {
    const keys = await cache.keys(`goals:v1:${userId}:*`);
    if (keys.length > 0) {
      await Promise.all(keys.map((k) => cache.del(k)));
    }
  } catch (err) {
    console.warn('[GoalsCache] Falha ao invalidar cache de metas:', err);
  }
}
