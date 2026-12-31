import type { Request, Response, NextFunction } from 'express';
import { exerciseService } from './exercise.service.js';
import type {
  ExerciseSearchQuery,
  CreateCustomExerciseInput,
  ExerciseSubstitutesQuery,
} from './strength-session.schemas.js';

export async function searchExercisesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const query = req.query as unknown as ExerciseSearchQuery;
    const result = await exerciseService.searchExercises(userId, query);
    res.status(200).json({
      success: true,
      data: {
        items: result.items.map((e: any) =>
          typeof e?.toJSON === 'function'
            ? e.toJSON()
            : {
                id: e._id?.toString() ?? e.id,
                ...e,
                _id: undefined,
                __v: undefined,
              }
        ),
        pagination: result.pagination,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getExerciseSubstitutesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const key = String(Array.isArray(req.params.key) ? req.params.key[0] : req.params.key);
    const query = req.query as unknown as ExerciseSubstitutesQuery;
    const result = await exerciseService.getExerciseSubstitutes(userId, key, query);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function getExerciseByKeyController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const key = String(Array.isArray(req.params.key) ? req.params.key[0] : req.params.key);
    const exercise = await exerciseService.getExerciseByKey(key);
    res.status(200).json({ success: true, data: exercise.toJSON() });
  } catch (error) {
    next(error);
  }
}

export async function createCustomExerciseController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.userId!;
    const input = req.body as CreateCustomExerciseInput;
    const exercise = await exerciseService.createCustomExercise(userId, input);
    res.status(201).json({ success: true, data: exercise.toJSON() });
  } catch (error) {
    next(error);
  }
}
