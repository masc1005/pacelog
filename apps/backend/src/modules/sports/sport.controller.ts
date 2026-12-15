import type { Request, Response, NextFunction } from 'express';
import { SportModel } from './sport.model.js';
import {
  getOrSetJsonCache,
  SPORTS_CATALOG_CACHE_KEY,
  SPORTS_CATALOG_CACHE_TTL_SECONDS,
} from '../progress/progress.cache.js';

export async function listSports(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sports = await getOrSetJsonCache(
      SPORTS_CATALOG_CACHE_KEY,
      SPORTS_CATALOG_CACHE_TTL_SECONDS,
      () => SportModel.find({ active: true }).sort({ order: 1 }).lean()
    );
    res.status(200).json({ sports });
  } catch (error) {
    next(error);
  }
}
