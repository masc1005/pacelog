import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import * as Sentry from '@sentry/node';
import { toNodeHandler } from 'better-auth/node';
import { auth } from './config/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { env } from './config/env.js';
import { HttpError } from './utils/httpError.js';
import { sportRoutes } from './modules/sports/sport.routes.js';
import { profileRoutes } from './modules/profile/profile.routes.js';
import { sessionRoutes } from './modules/sessions/session.routes.js';
import { goalRoutes } from './modules/goals/goal.routes.js';
import { progressRoutes } from './modules/progress/progress.routes.js';
import notificationRoutes from './modules/notifications/notification.routes.js';
import exportRoutes from './modules/export/export.routes.js';
import insightRoutes from './modules/insights/insight.routes.js';
import { gearRoutes } from './modules/gear/gear.routes.js';
import { strengthRoutes } from './modules/strength/strength-session.routes.js';
import { settingsRoutes } from './modules/settings/settings.routes.js';
import { scheduleRoutes } from './modules/schedule/schedule.routes.js';
import { readinessRoutes } from './modules/readiness/readiness.routes.js';
import { physiqueRoutes } from './modules/physique/physique.routes.js';
import { injuryRoutes } from './modules/injuries/injury.routes.js';
import { rankingRoutes } from './modules/ranking/ranking.routes.js';

export const app = express();
app.set('trust proxy', 1);

const helmetMiddleware = typeof helmet === 'function' ? helmet : (helmet as any).default;

app.use(
  helmetMiddleware({
    // Permite que browsers em domínios diferentes (Cloudflare Pages → Railway API)
    // acessem os recursos. Sem isso, o CORP bloqueia cookies e respostas cross-origin.
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    // Manter as demais proteções ativas
    crossOriginOpenerPolicy: false,
  })
);
app.use(
  cors({
    origin: (origin, callback) => {
      const allowedOrigins = [
        env.APP_ORIGIN,
        'http://localhost:5173',
        'http://localhost:4173',
        'http://localhost:3000',
      ].filter(Boolean);

      // Permite requisições sem origin (mobile apps, curl, postman), origens permitidas, ou ambiente dev/test
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        origin.startsWith('http://localhost:') ||
        origin.endsWith('.pages.dev') ||
        env.NODE_ENV !== 'production'
      ) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
  })
);

// Rate limiting (não bloqueia rotas de teste/health/ping)
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req: express.Request) =>
    req.path === '/health' ||
    req.path === '/api/health' ||
    req.path === '/ping' ||
    req.path === '/api/ping' ||
    req.path === '/favicon.ico',
});
app.use(limiter);

// Better Auth processa o stream de requisição bruto antes do express.json()
app.all('/api/auth/*', toNodeHandler(auth));

const defaultJsonParser = express.json({ limit: '5mb' });
app.use((req, res, next) => {
  if (req.path === '/api/physique/assess') {
    return next();
  }
  return defaultJsonParser(req, res, next);
});

// Rotas de Domínio
app.use('/api/sports', sportRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/goals', goalRoutes);
app.use('/api/progress', progressRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/export', exportRoutes);
app.use('/api/insights', insightRoutes);
app.use('/api/gear', gearRoutes);
// Alias legado: clientes antigos (PWA em cache) ainda chamam /api/shoes
app.use('/api/shoes', gearRoutes);
app.use('/api/strength', strengthRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/schedule', scheduleRoutes);
app.use('/api/readiness', readinessRoutes);
app.use('/api/physique', physiqueRoutes);
app.use('/api/injuries', injuryRoutes);
app.use('/api/ranking', rankingRoutes);

// Health check e Keep-Alive para Render, Railway, Docker e monitoramento
const healthHandler = (_req: express.Request, res: express.Response) => {
  res.status(200).json({
    status: 'ok',
    service: 'pacelog-api',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    env: env.NODE_ENV,
  });
};

app.get('/health', healthHandler);
app.get('/api/health', healthHandler);
app.get('/ping', (_req, res) => res.status(200).send('pong'));
app.get('/api/ping', (_req, res) => res.status(200).send('pong'));

// Endpoint de teste de captura de exceção para validação de observabilidade (Sentry) — restrito a ambientes não-produção
if (env.NODE_ENV !== 'production') {
  app.get('/api/test-error', (req) => {
    if (req.query.type === 'operational') {
      throw new HttpError(400, 'TEST_OPERATIONAL_ERROR', { field: 'test', reason: 'invalid' });
    }
    throw new Error('Test unexpected exception for Sentry validation');
  });
}

// Setup Sentry error handler se disponível
if (typeof (Sentry as any).setupExpressErrorHandler === 'function') {
  (Sentry as any).setupExpressErrorHandler(app);
}

// Handler centralizado de erros da aplicação
app.use(errorHandler);
