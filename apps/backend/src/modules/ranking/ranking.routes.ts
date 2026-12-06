import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { rankingController } from './ranking.controller.js';

export const rankingRoutes = Router();

rankingRoutes.use(requireAuth);

rankingRoutes.get('/', (req, res, next) => rankingController.getSummary(req, res, next));
rankingRoutes.get('/summary', (req, res, next) => rankingController.getSummary(req, res, next));
rankingRoutes.get('/details', (req, res, next) => rankingController.getDetails(req, res, next));
rankingRoutes.get('/talent-tree', (req, res, next) =>
  rankingController.getTalentTree(req, res, next)
);
