import { cache } from '../config/cache.js';
import { logger } from './logger.js';
import {
  invalidateUserGoalsCache,
  invalidateUserProgressCache,
} from '../modules/progress/progress.cache.js';

export function buildUserRankingCacheKey(userId: string): string {
  return `user:${userId}:ranking`;
}

export function buildUserRankingDetailsCacheKey(userId: string): string {
  return `user:${userId}:ranking:details`;
}

export function buildUserTalentTreeCacheKey(userId: string): string {
  return `user:${userId}:ranking:tree`;
}

/**
 * Invalida exclusivamente as chaves determinísticas do domínio de ranking do usuário (sem KEYS).
 */
export async function invalidateUserRankingOnlyCache(userId: string): Promise<void> {
  try {
    await cache.delMany([
      buildUserRankingCacheKey(userId),
      buildUserRankingDetailsCacheKey(userId),
      buildUserTalentTreeCacheKey(userId),
    ]);
  } catch (err) {
    logger.warn('[UserDomainCache] Falha ao invalidar cache de ranking:', (err as Error)?.message);
  }
}

/**
 * Invalidação multi-domínio O(1) (sem KEYS) para mutações que afetam ranking, progresso e metas
 * (sessões, força, perfil, configurações de modalidades).
 */
export async function invalidateUserDomainCaches(userId: string): Promise<void> {
  try {
    await Promise.all([
      invalidateUserRankingOnlyCache(userId),
      invalidateUserProgressCache(userId),
      invalidateUserGoalsCache(userId),
    ]);
  } catch (err) {
    logger.warn(
      '[UserDomainCache] Falha ao invalidar caches de domínio do usuário:',
      (err as Error)?.message
    );
  }
}
