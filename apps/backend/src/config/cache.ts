/**
 * Cache Redis — Upstash via SDK REST (@upstash/redis)
 *
 * Estratégia:
 * - Se UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN estiverem configurados via env.ts,
 *   usa Upstash Redis via HTTP (sem conexão TCP persistente — ideal para Railway)
 * - Se não estiverem (dev local, testes), usa um Map em memória
 *   com interface compatível — zero mudança nos callers
 */
import { Redis } from '@upstash/redis';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

export interface ICache {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, options: { ex: number }): Promise<any>;
  del(key: string): Promise<any>;
  delMany(keys: string[]): Promise<any>;
  keys(pattern: string): Promise<string[]>;
  incr(key: string, ttlSeconds: number): Promise<number>;
}

const ATOMIC_INCR_WITH_TTL_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 or redis.call('TTL', KEYS[1]) == -1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return current
`;

// ──────────────────────────────────────────────────────────────────────────────
// Fallback em memória — dev / testes sem Upstash configurado
// ──────────────────────────────────────────────────────────────────────────────
export class InMemoryCache implements ICache {
  private store = new Map<string, { value: string; expiresAt: number }>();

  async get(key: string): Promise<string | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, options: { ex: number }): Promise<'OK'> {
    this.store.set(key, { value, expiresAt: Date.now() + options.ex * 1000 });
    return 'OK';
  }

  async del(key: string): Promise<number> {
    return this.store.delete(key) ? 1 : 0;
  }

  async delMany(keys: string[]): Promise<number> {
    if (!keys || keys.length === 0) return 0;
    let deleted = 0;
    for (const key of new Set(keys)) {
      if (this.store.delete(key)) deleted += 1;
    }
    return deleted;
  }

  async keys(pattern: string): Promise<string[]> {
    const now = Date.now();
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    const regex = new RegExp('^' + escaped + '$');
    const matched: string[] = [];

    for (const [key, entry] of this.store.entries()) {
      if (now > entry.expiresAt) {
        this.store.delete(key);
        continue;
      }
      if (regex.test(key)) {
        matched.push(key);
      }
    }

    return matched;
  }

  async incr(key: string, ttlSeconds: number): Promise<number> {
    const now = Date.now();
    const existing = this.store.get(key);
    if (!existing || now > existing.expiresAt) {
      this.store.set(key, { value: '1', expiresAt: now + ttlSeconds * 1000 });
      return 1;
    }
    const next = (Number(existing.value) || 0) + 1;
    this.store.set(key, { value: String(next), expiresAt: existing.expiresAt });
    return next;
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Wrapper Upstash — adapta interface da SDK ao ICache
// ──────────────────────────────────────────────────────────────────────────────
export type UpstashClientLike = Pick<Redis, 'get' | 'set' | 'del' | 'keys' | 'eval'>;

export class UpstashCache implements ICache {
  private client: UpstashClientLike;

  constructor(urlOrClient: string | UpstashClientLike, token?: string) {
    if (typeof urlOrClient === 'string') {
      this.client = new Redis({ url: urlOrClient, token: token! });
      logger.info('[cache] Upstash Redis REST configurado.');
    } else {
      this.client = urlOrClient;
    }
  }

  async get(key: string): Promise<string | null> {
    try {
      const val = await this.client.get<unknown>(key);
      if (val == null) return null;
      return typeof val === 'string' ? val : JSON.stringify(val);
    } catch (err) {
      logger.warn('[cache] get falhou:', (err as Error).message);
      return null;
    }
  }

  async set(key: string, value: string, options: { ex: number }): Promise<any> {
    try {
      return await this.client.set(key, value, { ex: options.ex });
    } catch (err) {
      logger.warn('[cache] set falhou:', (err as Error).message);
      return null;
    }
  }

  async del(key: string): Promise<any> {
    try {
      return await this.client.del(key);
    } catch (err) {
      logger.warn('[cache] del falhou:', (err as Error).message);
      return null;
    }
  }

  async delMany(keys: string[]): Promise<any> {
    if (!keys || keys.length === 0) return 0;
    const uniqueKeys = Array.from(new Set(keys));
    try {
      return await this.client.del(...uniqueKeys);
    } catch (err) {
      logger.warn('[cache] delMany falhou:', (err as Error).message);
      return 0;
    }
  }

  async keys(pattern: string): Promise<string[]> {
    try {
      return await this.client.keys(pattern);
    } catch (err) {
      logger.warn('[cache] keys falhou:', (err as Error).message);
      return [];
    }
  }

  async incr(key: string, ttlSeconds: number): Promise<number> {
    try {
      const count = await this.client.eval<number[], number>(
        ATOMIC_INCR_WITH_TTL_LUA,
        [key],
        [ttlSeconds]
      );
      return Number(count) || 1;
    } catch (err) {
      logger.warn('[cache] incr falhou:', (err as Error).message);
      return 1;
    }
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Exportação — Upstash real ou fallback em memória
// ──────────────────────────────────────────────────────────────────────────────
function createCache(): ICache {
  const url = env.UPSTASH_REDIS_REST_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    logger.info(
      '[cache] UPSTASH_REDIS_REST_URL/TOKEN não configurados — usando cache em memória (in-process).'
    );
    return new InMemoryCache();
  }

  return new UpstashCache(url, token);
}

export const cache = createCache();
