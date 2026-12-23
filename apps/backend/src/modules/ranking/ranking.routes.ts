import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { validate } from '../../middleware/validate.js';
import { createUserRateLimit } from '../../middleware/aiRateLimit.js';
import {
  RerollBossInputSchema,
  updateConvergencePreferencesSchema,
} from '@pacelog/shared';
import { rankingController } from './ranking.controller.js';

export const rankingRoutes = Router();

const rankingRefreshLimiter = createUserRateLimit({
  scope: 'ranking:refresh',
  maxRequests: 15,
  windowSeconds: 15 * 60,
  onlyWhen: (req) => req.query.refresh === 'true',
});

const bossSpawnLimiter = createUserRateLimit({
  scope: 'ai:boss-spawn',
  maxRequests: 15,
  windowSeconds: 60 * 60,
});

const bossRerollLimiter = createUserRateLimit({
  scope: 'ai:boss-reroll',
  maxRequests: 10,
  windowSeconds: 60 * 60,
});

const bossNarrativeLimiter = createUserRateLimit({
  scope: 'ai:boss-narrative',
  maxRequests: 20,
  windowSeconds: 60 * 60,
});

rankingRoutes.use(requireAuth);

rankingRoutes.get('/', rankingRefreshLimiter, (req, res, next) =>
  rankingController.getSummary(req, res, next)
);
rankingRoutes.get('/summary', rankingRefreshLimiter, (req, res, next) =>
  rankingController.getSummary(req, res, next)
);
rankingRoutes.get('/details', rankingRefreshLimiter, (req, res, next) =>
  rankingController.getDetails(req, res, next)
);
rankingRoutes.get('/talent-tree', (req, res, next) =>
  rankingController.getTalentTree(req, res, next)
);
rankingRoutes.patch('/preferences', validate(updateConvergencePreferencesSchema), (req, res, next) =>
  rankingController.updatePreferences(req, res, next)
);
rankingRoutes.post('/boss/spawn', bossSpawnLimiter, (req, res, next) =>
  rankingController.spawnBoss(req, res, next)
);
rankingRoutes.post(
  '/boss/reroll',
  bossRerollLimiter,
  validate(RerollBossInputSchema),
  (req, res, next) => rankingController.rerollBoss(req, res, next)
);
rankingRoutes.post('/boss/:bossId/narrative', bossNarrativeLimiter, (req, res, next) =>
  rankingController.generateBossNarrative(req, res, next)
);
