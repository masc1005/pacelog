import { cache } from '../../config/cache.js';
import { logger } from '../../utils/logger.js';

export const PROGRESS_CACHE_TTL_SECONDS = 300; // 5 min
export const GOALS_CACHE_TTL_SECONDS = 180; // 3 min
export const SPORTS_CATALOG_CACHE_TTL_SECONDS = 3600; // 60 min
const USER_CACHE_VERSION_TTL_SECONDS = 86_400; // 24 h (muito acima dos TTLs de leitura)

export const SPORTS_CATALOG_CACHE_KEY = 'sports:catalog:v1';

export function buildProgressCacheKey(userId: string, suffix: string): string {
  return `progress:v1:${userId}:${suffix}`;
}

export function buildGoalsCacheKey(userId: string, suffix: string): string {
  return `goals:v1:${userId}:${suffix}`;
}

export function buildUserCacheVersionKey(
  namespace: 'progress' | 'goals',
  userId: string
): string {
  return `cache:ver:${namespace}:${userId}`;
}

async function resolveVersionedKey(key: string): Promise<string> {
  const match = /^(progress|goals):v1:([^:]+):(.+)$/.exec(key);
  if (!match) return key;

  const [, namespace, userId, suffix] = match;
  try {
    const version =
      (await cache.get(buildUserCacheVersionKey(namespace as 'progress' | 'goals', userId))) ??
      '0';
    return `${namespace}:v1:${userId}:v${version}:${suffix}`;
  } catch {
    return key;
  }
}

/**
 * Executa `compute` com cache Redis/Upstash (ou in-memory em dev),
 * degradando silenciosamente caso o cache esteja indisponível.
 * Chaves por usuário de `progress` e `goals` são automaticamente versionadas
 * para invalidação O(1) determinística sem uso de `KEYS`.
 */
export async function getOrSetJsonCache<T>(
  key: string,
  ttlSeconds: number,
  compute: () => Promise<T>
): Promise<T> {
  const effectiveKey = await resolveVersionedKey(key);

  try {
    const cached = await cache.get(effectiveKey);
    if (cached) {
      return JSON.parse(cached) as T;
    }
  } catch {
    // Cache inválido ou indisponível: recalcula abaixo
  }

  const fresh = await compute();
  try {
    await cache.set(effectiveKey, JSON.stringify(fresh), { ex: ttlSeconds });
  } catch {
    // Não falha a requisição se a escrita no cache falhar
  }
  return fresh;
}

export async function invalidateUserProgressCache(userId: string): Promise<void> {
  try {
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
    await Promise.all([
      cache.incr(buildUserCacheVersionKey('progress', userId), USER_CACHE_VERSION_TTL_SECONDS),
      cache.delMany(fixedKeys),
    ]);
  } catch (err) {
    logger.warn('[ProgressCache] Falha ao invalidar cache de progresso:', (err as Error)?.message);
  }
}

export async function invalidateUserGoalsCache(userId: string): Promise<void> {
  try {
    await cache.incr(buildUserCacheVersionKey('goals', userId), USER_CACHE_VERSION_TTL_SECONDS);
  } catch (err) {
    logger.warn('[GoalsCache] Falha ao invalidar cache de metas:', (err as Error)?.message);
  }
}
