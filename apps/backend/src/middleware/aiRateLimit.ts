import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { cache } from '../config/cache.js';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';
import { logger } from '../utils/logger.js';

export interface UserRateLimitOptions {
  /** Identificador único da rota/recurso (ex.: 'ai:physique', 'ai:insights') */
  scope: string;
  /** Máximo de requisições por janela por usuário */
  maxRequests: number;
  /** Duração da janela em segundos */
  windowSeconds: number;
  /** Se fornecido, só aplica o limite quando retornar true (ex.: ?force=true) */
  onlyWhen?: (req: Request) => boolean;
  /** Pula o limiter quando NODE_ENV === 'test' (padrão: true) */
  skipInTest?: boolean;
}

/**
 * Rate limiter por usuário autenticado (baseado em Upstash Redis em produção
 * ou fallback in-memory em desenvolvimento). Ideal para proteger endpoints
 * que consomem cota/custo de IA (Gemini).
 */
export function createUserRateLimit(options: UserRateLimitOptions): RequestHandler {
  const { scope, maxRequests, windowSeconds, onlyWhen, skipInTest = true } = options;

  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (skipInTest && env.NODE_ENV === 'test') {
        return next();
      }
      if (onlyWhen && !onlyWhen(req)) {
        return next();
      }

      const actorKey = req.userId || req.ip || 'anonymous';
      const nowSec = Math.floor(Date.now() / 1000);
      const bucket = Math.floor(nowSec / windowSeconds);
      const cacheKey = `rl:${scope}:${actorKey}:${bucket}`;

      const count = await cache.incr(cacheKey, windowSeconds);
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - count)));

      if (count > maxRequests) {
        const retryAfterSeconds = Math.max(1, (bucket + 1) * windowSeconds - nowSec);
        res.setHeader('Retry-After', String(retryAfterSeconds));
        return next(
          new HttpError(429, 'AI_RATE_LIMITED', {
            scope,
            retryAfterSeconds,
            message: 'Limite temporário de uso de IA atingido. Aguarde antes de tentar novamente.',
          })
        );
      }

      return next();
    } catch (err) {
      // Fail-open se o store de cache estiver indisponível
      logger.warn(
        '[aiRateLimit] fail-open por erro no store de cache:',
        (err as Error)?.message ?? err
      );
      return next();
    }
  };
}
