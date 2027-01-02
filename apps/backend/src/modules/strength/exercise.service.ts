import { randomUUID } from 'crypto';
import {
  rankExerciseSubstitutes,
  type ExerciseSubstituteCandidateDTO,
  type ExerciseSubstituteLastPerformance,
} from '@pacelog/shared';
import { ExerciseModel, type IExerciseDocument } from './exercise.model.js';
import { ActiveStrengthSessionModel } from './strength-session.model.js';
import { LibraryExerciseNotFoundError } from './strength-session.errors.js';
import type {
  ExerciseSearchQuery,
  CreateCustomExerciseInput,
  ExerciseSubstitutesQuery,
} from './strength-session.schemas.js';
import { cache } from '../../config/cache.js';
import { InjuryModel } from '../injuries/injury.model.js';
import {
  isHighPriorityInjury,
  mapInjuryRegionToBlockedMuscleGroups,
} from './strength-ai.service.js';
import { trustedFilter } from '../../utils/trustedFilter.js';

const SYSTEM_CATALOG_KEY = 'exercise_catalog:system';
const USER_CATALOG_PREFIX = 'exercise_catalog:user:';
const SYSTEM_TTL = 60 * 60;       // 60 min — exercícios do sistema raramente mudam
const USER_TTL = 10 * 60;         // 10 min — exercícios custom podem ser criados pelo usuário

export class ExerciseService {
  /**
   * Busca exercícios na biblioteca com filtros e paginação.
   * - Para buscas simples (limit grande, sem texto), usa o cache Redis.
   * - Para buscas com texto/filtros específicos, vai direto ao MongoDB.
   */
  async searchExercises(
    userId: string,
    query: ExerciseSearchQuery
  ): Promise<{
    items: any[];
    pagination: { total: number; page: number; limit: number; pages: number };
  }> {
    // Busca simples do catálogo completo (usado pelo frontend para cache local SWR)
    const isFullCatalogRequest =
      !query.query &&
      !query.muscleGroup &&
      !query.equipment &&
      !query.type &&
      (query.page ?? 1) === 1 &&
      (query.limit ?? 30) >= 100;

    if (isFullCatalogRequest) {
      return this.searchExercisesFromCache(userId, query);
    }

    // Busca com filtros — vai direto ao MongoDB
    return this.searchExercisesFromDB(userId, query);
  }

  /**
   * Busca o catálogo completo usando cache Redis com fallback para o MongoDB.
   */
  private async searchExercisesFromCache(
    userId: string,
    query: ExerciseSearchQuery
  ) {
    const userCacheKey = `${USER_CATALOG_PREFIX}${userId}`;
    const includeCustom = query.includeCustom !== false;

    // 1. Tenta cache Redis
    try {
      const [cachedSystem, cachedUser] = await Promise.all([
        cache.get(SYSTEM_CATALOG_KEY),
        includeCustom ? cache.get(userCacheKey) : Promise.resolve(null),
      ]);

      if (cachedSystem) {
        const systemItems = JSON.parse(cachedSystem) as any[];
        const userItems = includeCustom && cachedUser ? (JSON.parse(cachedUser) as any[]) : [];
        const allItems = [...systemItems, ...userItems];
        return this.buildPaginatedResult(allItems, query);
      }
    } catch (err) {
      // Redis indisponível — cai direto no MongoDB sem falhar
      console.warn('[ExerciseService] Falha ao ler cache Redis:', (err as Error).message);
    }

    // 2. Cache MISS — busca no MongoDB e escreve no cache
    const result = await this.searchExercisesFromDB(userId, { ...query, includeCustom: true });
    const systemItems = result.items.filter((e) => e.isSystem);
    const userItems = result.items.filter((e) => !e.isSystem);

    // Popula o cache em background (não bloqueia a resposta)
    Promise.all([
      systemItems.length > 0
        ? cache.set(SYSTEM_CATALOG_KEY, JSON.stringify(systemItems), { ex: SYSTEM_TTL })
        : null,
      userItems.length > 0
        ? cache.set(userCacheKey, JSON.stringify(userItems), { ex: USER_TTL })
        : null,
    ]).catch((err) =>
      console.warn('[ExerciseService] Falha ao gravar cache Redis:', (err as Error).message)
    );

    if (!includeCustom) {
      return this.buildPaginatedResult(systemItems, query);
    }

    return result;
  }

  /**
   * Busca direta ao MongoDB com filtros e paginação.
   */
  private async searchExercisesFromDB(
    userId: string,
    query: ExerciseSearchQuery
  ) {
    const includeCustom = query.includeCustom !== false;
    const filter: Record<string, any> = {
      isActive: true,
      ...(includeCustom
        ? { $or: [{ isSystem: true }, { ownerId: userId }] }
        : { isSystem: true }),
    };

    if (query.query) {
      filter.$text = { $search: query.query };
    }

    if (query.muscleGroup) {
      filter.primaryMuscleGroup = query.muscleGroup;
    }

    if (query.equipment) {
      filter.equipment = query.equipment;
    }

    if (query.type) {
      filter.type = query.type;
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 30;
    const skip = (page - 1) * limit;

    const sortOptions: Record<string, any> = query.query
      ? { score: { $meta: 'textScore' }, name: 1 }
      : { name: 1 };

    const [total, rawItems] = await Promise.all([
      ExerciseModel.countDocuments(trustedFilter(filter)),
      ExerciseModel.find(trustedFilter(filter))
        .sort(sortOptions)
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
    ]);

    const items = rawItems.map((doc: any) => ({
      ...doc,
      id: doc._id?.toString() ?? doc.id,
    }));

    return {
      items,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit) || 1,
      },
    };
  }

  private buildPaginatedResult(
    items: any[],
    query: ExerciseSearchQuery
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 30;
    const paginated = items.slice((page - 1) * limit, page * limit);

    return {
      items: paginated,
      pagination: {
        total: items.length,
        page,
        limit,
        pages: Math.ceil(items.length / limit) || 1,
      },
    };
  }

  async getExerciseByKey(key: string): Promise<IExerciseDocument> {
    const exercise = await ExerciseModel.findOne({ key, isActive: true });
    if (!exercise) throw new LibraryExerciseNotFoundError(key);
    return exercise;
  }

  /**
   * Retorna substitutos biomecanicamente equivalentes (custo zero de IA),
   * enriquecidos com última carga/reps do atleta e checagem de lesões ativas.
   */
  async getExerciseSubstitutes(
    userId: string,
    sourceKey: string,
    query: ExerciseSubstitutesQuery
  ): Promise<{
    sourceKey: string;
    items: ExerciseSubstituteCandidateDTO[];
  }> {
    const [catalogRes, recentSessions, activeInjuries] = await Promise.all([
      this.searchExercises(userId, { page: 1, limit: 1000, includeCustom: true }),
      ActiveStrengthSessionModel.find({ userId, status: 'completed' })
        .sort({ startedAt: -1 })
        .limit(25)
        .select('startedAt exercises.exerciseKey exercises.sets')
        .lean()
        .catch(() => []),
      InjuryModel.find(trustedFilter({ userId, status: { $in: ['active', 'recovering'] } }))
        .select('region severity category')
        .lean()
        .catch(() => []),
    ]);

    const lastPerformanceByKey = new Map<string, ExerciseSubstituteLastPerformance>();
    for (const session of recentSessions as any[]) {
      const dateStr = session.startedAt ? new Date(session.startedAt).toISOString() : undefined;
      for (const ex of session.exercises ?? []) {
        if (!ex?.exerciseKey || lastPerformanceByKey.has(ex.exerciseKey)) continue;
        const completedSets = (ex.sets ?? []).filter(
          (s: any) => s.status === 'completed' && s.type !== 'warmup' && s.type !== 'prep'
        );
        const fallbackCompleted =
          completedSets.length > 0
            ? completedSets
            : (ex.sets ?? []).filter((s: any) => s.status === 'completed');
        if (fallbackCompleted.length === 0) continue;

        // Seleciona a série válida de maior carga (ou última série válida quando sem carga numérica)
        const bestSet = fallbackCompleted.reduce((best: any, current: any) => {
          const bestLoad = Number(best?.load ?? -1);
          const curLoad = Number(current?.load ?? -1);
          return curLoad >= bestLoad ? current : best;
        }, fallbackCompleted[0]);

        lastPerformanceByKey.set(ex.exerciseKey, {
          ...(bestSet.load != null ? { load: bestSet.load } : {}),
          ...(bestSet.loadUnit ? { loadUnit: bestSet.loadUnit } : {}),
          ...(bestSet.reps != null ? { reps: bestSet.reps } : {}),
          ...(dateStr ? { date: dateStr } : {}),
        });
      }
    }

    const blockedMuscleGroups = new Set<string>(
      (activeInjuries as any[])
        .filter((injury) => isHighPriorityInjury(injury))
        .flatMap((injury) => mapInjuryRegionToBlockedMuscleGroups(String(injury.region ?? '')))
    );

    const excludeKeys = (query.excludeKeys ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const items = rankExerciseSubstitutes({
      source: {
        key: sourceKey,
        name: query.sourceName,
        primaryMuscleGroup: query.primaryMuscleGroup,
        equipment: query.avoidEquipment,
      },
      catalog: catalogRes.items.map((doc: any) => ({
        id: doc.id ?? doc._id?.toString(),
        key: doc.key,
        name: doc.name,
        primaryMuscleGroup: doc.primaryMuscleGroup,
        secondaryMuscleGroups: doc.secondaryMuscleGroups ?? [],
        equipment: doc.equipment,
        type: doc.type,
      })),
      excludeKeys,
      avoidEquipment: query.avoidEquipment,
      equipmentFilter: query.equipment,
      strictAvoidEquipment: query.strictAvoidEquipment ?? false,
      lastPerformanceByKey,
      blockedMuscleGroups,
      limit: query.limit ?? 20,
    });

    return { sourceKey, items };
  }

  /**
   * Cria um exercício personalizado para o usuário.
   * Invalida o cache do catálogo daquele usuário.
   */
  async createCustomExercise(
    userId: string,
    input: CreateCustomExerciseInput
  ): Promise<IExerciseDocument> {
    const key = `custom_${userId}_${randomUUID()}`;

    const exercise = await ExerciseModel.create({
      key,
      name: input.name,
      primaryMuscleGroup: input.primaryMuscleGroup,
      secondaryMuscleGroups: input.secondaryMuscleGroups ?? [],
      equipment: input.equipment,
      type: input.type ?? 'other',
      isSystem: false,
      ownerId: userId,
      isActive: true,
    });

    // Invalida cache do usuário para forçar recarregamento
    cache
      .del(`${USER_CATALOG_PREFIX}${userId}`)
      .catch((err) =>
        console.warn('[ExerciseService] Falha ao invalidar cache do usuário:', (err as Error).message)
      );

    return exercise;
  }

  /**
   * Seed de exercícios do sistema — chamado no bootstrap da aplicação.
   * Invalida o cache do sistema após seed para refletir atualizações.
   */
  async seedSystemExercises(
    exercises: Array<{
      key: string;
      name: string;
      primaryMuscleGroup: string;
      equipment: string;
      type?: string;
    }>
  ): Promise<void> {
    const ops = exercises.map((ex) => ({
      updateOne: {
        filter: { key: ex.key },
        update: { $set: { ...ex, isSystem: true, isActive: true } },
        upsert: true,
      },
    }));

    if (ops.length > 0) {
      await ExerciseModel.bulkWrite(ops);
      // Invalida cache do sistema após cada seed
      cache
        .del(SYSTEM_CATALOG_KEY)
        .catch((err) =>
          console.warn('[ExerciseService] Falha ao invalidar cache do sistema:', (err as Error).message)
        );
    }
  }
}

export const exerciseService = new ExerciseService();
