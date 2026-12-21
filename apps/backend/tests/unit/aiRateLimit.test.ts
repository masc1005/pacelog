import { describe, it, expect, vi, afterEach } from 'vitest';
import { createUserRateLimit } from '../../src/middleware/aiRateLimit.js';
import { cache } from '../../src/config/cache.js';
import { logger } from '../../src/utils/logger.js';
import { HttpError } from '../../src/utils/httpError.js';

describe('aiRateLimit middleware', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('calcula Retry-After restante real do bucket atual (menor que windowSeconds)', async () => {
    vi.useFakeTimers();
    // Bucket de 60s: 12:00:42Z -> faltam 18 segundos para virar o bucket (12:01:00Z)
    vi.setSystemTime(new Date('2026-12-17T12:00:42.000Z'));

    vi.spyOn(cache, 'incr').mockResolvedValue(6);

    const headers: Record<string, string> = {};
    const req: any = { userId: 'user-rl-1', ip: '127.0.0.1' };
    const res: any = {
      setHeader: vi.fn((k: string, v: string) => {
        headers[k] = v;
      }),
    };
    const next = vi.fn();

    const middleware = createUserRateLimit({
      scope: 'ai:insights',
      maxRequests: 5,
      windowSeconds: 60,
      skipInTest: false,
    });

    await middleware(req, res, next);

    expect(headers['Retry-After']).toBe('18');
    expect(Number(headers['Retry-After'])).toBeLessThan(60);
    expect(next).toHaveBeenCalledTimes(1);
    const err = next.mock.calls[0][0];
    expect(err).toBeInstanceOf(HttpError);
    expect(err.status).toBe(429);
    expect(err.code).toBe('AI_RATE_LIMITED');
    expect(err.details?.retryAfterSeconds).toBe(18);
  });

  it('mantém fail-open em erro do cache, chama next() sem erro e registra logger.warn', async () => {
    vi.spyOn(cache, 'incr').mockRejectedValue(new Error('Upstash timeout'));
    const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});

    const req: any = { userId: 'user-rl-2', ip: '127.0.0.1' };
    const res: any = { setHeader: vi.fn() };
    const next = vi.fn();

    const middleware = createUserRateLimit({
      scope: 'ai:insights',
      maxRequests: 5,
      windowSeconds: 60,
      skipInTest: false,
    });

    await middleware(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(String(warnSpy.mock.calls[0][0])).toContain('[aiRateLimit] fail-open');
  });
});
