import type { Request, Response, NextFunction } from 'express';
import {
  INJURY_STATUSES,
  CreateInjuryInputSchema,
  UpdateInjuryInputSchema,
  type InjuryStatus,
} from '@pacelog/shared';
import { injuryService } from './injury.service.js';

export class InjuryController {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const status =
        typeof req.query.status === 'string' &&
        (INJURY_STATUSES as readonly string[]).includes(req.query.status)
          ? (req.query.status as InjuryStatus)
          : undefined;
      res.json(await injuryService.list(req.userId!, status));
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const input = CreateInjuryInputSchema.parse(req.body);
      res.status(201).json(await injuryService.create(req.userId!, input));
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const input = UpdateInjuryInputSchema.parse(req.body);
      res.json(await injuryService.update(req.userId!, req.params.id as string, input));
    } catch (error) {
      next(error);
    }
  }

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      await injuryService.remove(req.userId!, req.params.id as string);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
}
