import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const DEV_DEFAULT_MONGO_URI = 'mongodb://127.0.0.1:27017/pacelog';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
    PORT: z.coerce.number().default(3333),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(1),
    ENABLE_TEST_ERROR_ROUTE: z.enum(['true', 'false']).optional(),
    MONGODB_URI: z.string().default(DEV_DEFAULT_MONGO_URI),
    APP_ORIGIN: z.string().default('http://localhost:5173'),
    ALLOWED_ORIGINS: z.string().optional(),
    BETTER_AUTH_SECRET: z
      .string()
      .min(16, 'BETTER_AUTH_SECRET deve ter no mínimo 16 caracteres'),
    BETTER_AUTH_URL: z.string().default('http://localhost:3333'),
    SENTRY_DSN: z.string().optional(),
    SENTRY_ENVIRONMENT: z.string().optional(),
    SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).optional(),
    GEMINI_API_KEY: z.string().optional(),
    GEMINI_MODEL: z.string().default('gemini-4-helium'),
    GEMINI_FALLBACK_MODEL: z.string().default('gemini-4-hydrogen'),
    GEMINI_FALLBACK_MODELS: z
      .string()
      .default('gemini-4-hydrogen,gemini-3.8-flash,gemini-3.5-flash-lite'),
    UPSTASH_REDIS_REST_URL: z.string().optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const isProdOrStaging = data.NODE_ENV === 'production' || data.NODE_ENV === 'staging';
    if (!isProdOrStaging) return;

    if (!process.env.MONGODB_URI || data.MONGODB_URI === DEV_DEFAULT_MONGO_URI) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MONGODB_URI'],
        message: 'MONGODB_URI deve ser configurado explicitamente em staging/production',
      });
    }
  });

const _env = envSchema.safeParse(process.env);

if (!_env.success) {
  console.error('❌ Erro de validação das variáveis de ambiente:');
  console.error(_env.error.format());
  throw new Error('Configuração de ambiente inválida');
}

export const env = _env.data;

const normalizeOrigin = (origin: string): string => origin.trim().replace(/\/+$/, '');

export function getAllowedOrigins(): string[] {
  const configured = [
    env.APP_ORIGIN,
    ...(env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(',') : []),
  ]
    .map(normalizeOrigin)
    .filter(Boolean);

  if (env.NODE_ENV === 'production') {
    return Array.from(new Set(configured));
  }

  if (env.NODE_ENV === 'staging') {
    return Array.from(new Set([...configured, 'https://pacelog-staging.pages.dev']));
  }

  return Array.from(
    new Set([
      ...configured,
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:4173',
      'http://localhost:3000',
    ])
  );
}
