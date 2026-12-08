import { Router } from 'express';
import { insightController } from './insight.controller.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { createUserRateLimit } from '../../middleware/aiRateLimit.js';

const router = Router();

const forceInsightLimiter = createUserRateLimit({
  scope: 'ai:insight-force',
  maxRequests: 10,
  windowSeconds: 60 * 60,
  onlyWhen: (req) => req.query.force === 'true',
});

const generateSessionInsightLimiter = createUserRateLimit({
  scope: 'ai:insight-session',
  maxRequests: 20,
  windowSeconds: 60 * 60,
});

router.use(requireAuth);

router.get('/', insightController.listInsights);
router.get('/daily', forceInsightLimiter, insightController.getDailyInsight);
router.get('/weekly', forceInsightLimiter, insightController.getWeeklyProgressInsight);
router.get('/session/:sessionId', insightController.getSessionInsight);
router.post(
  '/session/:sessionId/generate',
  generateSessionInsightLimiter,
  insightController.generateSessionInsight
);

export default router;
