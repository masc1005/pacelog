import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { validate } from '../../middleware/validate.js';
import { createUserRateLimit } from '../../middleware/aiRateLimit.js';
import { updateConvergencePreferencesSchema } from '@pacelog/shared';
import { rankingController } from './ranking.controller.js';

export const rankingRoutes = Router();

const rankingRefreshLimiter = createUserRateLimit({
  scope: 'ranking:refresh',
  maxRequests: 15,
  windowSeconds: 15 * 60,
  onlyWhen: (req) => req.query.refresh === 'true',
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
