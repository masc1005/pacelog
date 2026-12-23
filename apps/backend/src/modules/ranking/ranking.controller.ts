import type { Request, Response, NextFunction } from 'express';
import { rankingService } from './ranking.service.js';

export class RankingController {
  async getSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const bypassCache = req.query.refresh === 'true' || req.query.refresh === '1';
      const summary = await rankingService.getUserRanking(req.userId!, { bypassCache });
      res.status(200).json(summary);
    } catch (error) {
      next(error);
    }
  }

  async getDetails(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const bypassCache = req.query.refresh === 'true' || req.query.refresh === '1';
      const details = await rankingService.getRankingDetails(req.userId!, { bypassCache });
      res.status(200).json(details);
    } catch (error) {
      next(error);
    }
  }

  async updatePreferences(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const summary = await rankingService.updatePreferences(req.userId!, req.body);
      res.status(200).json(summary);
    } catch (error) {
      next(error);
    }
  }

  async getTalentTree(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const bypassCache = req.query.refresh === 'true' || req.query.refresh === '1';
      const talentTree = await rankingService.getTalentTree(req.userId!, { bypassCache });
      res.status(200).json(talentTree);
    } catch (error) {
      next(error);
    }
  }

  async spawnBoss(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const summary = await rankingService.spawnBossGate(req.userId!);
      res.status(200).json(summary);
    } catch (error) {
      next(error);
    }
  }

  async rerollBoss(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const summary = await rankingService.rerollBossGate(req.userId!);
      res.status(200).json(summary);
    } catch (error) {
      next(error);
    }
  }

  async generateBossNarrative(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const bossId = String(Array.isArray(req.params.bossId) ? req.params.bossId[0] : req.params.bossId);
      const updated = await rankingService.generateBossDefeatNarrative(req.userId!, bossId);
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  }
}

export const rankingController = new RankingController();
