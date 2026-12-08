import express, { Router } from 'express';
import {
  CreatePhysiqueAssessmentInputSchema,
  GeneratePhysiquePlanInputSchema,
} from '@pacelog/shared';
import { requireAuth } from '../../middleware/requireAuth.js';
import { validate } from '../../middleware/validate.js';
import { createUserRateLimit } from '../../middleware/aiRateLimit.js';
import {
  assessPhysiqueController,
  listAssessmentsController,
  getAssessmentByIdController,
  generateCorrectionPlanController,
} from './physique.controller.js';

export const physiqueRoutes = Router();

const physiqueAssessLimiter = createUserRateLimit({
  scope: 'ai:physique-assess',
  maxRequests: 5,
  windowSeconds: 60 * 60,
});

const physiquePlanLimiter = createUserRateLimit({
  scope: 'ai:physique-plan',
  maxRequests: 10,
  windowSeconds: 60 * 60,
});

// Todas as rotas exigem autenticação
physiqueRoutes.use(requireAuth);

// Aplica express.json({ limit: '12mb' }) exclusivamente na rota POST /physique/assess
physiqueRoutes.post(
  '/assess',
  physiqueAssessLimiter,
  express.json({ limit: '12mb' }),
  validate(CreatePhysiqueAssessmentInputSchema),
  assessPhysiqueController
);

physiqueRoutes.get('/', listAssessmentsController);
physiqueRoutes.get('/:id', getAssessmentByIdController);
physiqueRoutes.post(
  '/:id/generate-plan',
  physiquePlanLimiter,
  validate(GeneratePhysiquePlanInputSchema),
  generateCorrectionPlanController
);
