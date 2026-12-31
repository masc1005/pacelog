import { SessionModel } from './session.model.js';
import { SessionRouteModel, type ISessionRouteDocument } from './session-route.model.js';
import {
  enrichSportMetrics,
} from './sport.rules.js';
import { fitDanceMetricsSchema } from './session.schemas.js';
import { buildSessionLoad } from '../progress/load/load.service.js';
import type {
  CreateSessionInput,
  UpdateSessionInput,
  ListSessionsQuery,
  SessionSummaryQuery,
} from './session.schemas.js';
import { scopedFilter } from '../../utils/scopedQuery.js';
import { HttpError } from '../../utils/httpError.js';
import { logger } from '../../utils/logger.js';
import { cache } from '../../config/cache.js';
import { notificationService } from '../notifications/notification.service.js';
import { progressService } from '../progress/progress.service.js';
import { gearService } from '../gear/gear.service.js';
import { calculateActiveStreak } from '../progress/streak.service.js';
import { invalidateUserDomainCaches } from '../../utils/userDomainCache.js';
import {
  compactStreamPoints,
  getGearImpact,
  MAX_GPS_STREAM_POINTS,
  RunningSplitsArraySchema,
  type GpsRouteData,
  type GpsRouteSummary,
  type SessionSummaryDTO,
  type SportKey,
  type SportSummaryStats,
} from '@pacelog/shared';
import { UserSportModel } from '../settings/userSport.model.js';
import { UserSettingsModel } from '../settings/settings.model.js';
import type { ISessionDocument } from './session.model.js';

export class SessionService {
  /**
   * Cria ou atualiza (upsert) uma sessão de treino com idempotência offline via clientUuid.
   */
  async createOrUpsertSession(
    userId: string,
    input: CreateSessionInput
  ): Promise<ISessionDocument> {
    // 1. Determinar a duração total preliminar em segundos
    const rawMetrics = input.metrics as Record<string, any> | undefined;
    const prelimDuration: number =
      Number(input.durationSeconds) ||
      Number(rawMetrics?.durationSeconds) ||
      Number(rawMetrics?.totalDurationSeconds) ||
      0;

    // 2. Enriquecer métricas de acordo com o esporte (pace de corrida, volume de musculação, rounds de boxe, velocidade de ciclismo, densidade de fitdance)
    const enrichedMetrics = enrichSportMetrics(
      input.sportKey,
      input.metrics,
      prelimDuration || undefined,
      input.rpe
    );
    if (!enrichedMetrics.gearId && !enrichedMetrics.shoeId) {
      const sport = await UserSportModel.findOne({
        userId,
        sportKey: input.sportKey,
        isActive: true,
      })
        .select('defaultGearId')
        .lean();
      if (sport?.defaultGearId) enrichedMetrics.gearId = sport.defaultGearId;
    }

    // 3. Determinar a duração total final em segundos da sessão
    let durationSeconds: number = Number(input.durationSeconds) || 0;
    if (durationSeconds <= 0) {
      if (enrichedMetrics.durationSeconds) {
        durationSeconds = Number(enrichedMetrics.durationSeconds) || 60;
      } else if (enrichedMetrics.totalDurationSeconds) {
        durationSeconds = Number(enrichedMetrics.totalDurationSeconds) || 60;
      } else {
        durationSeconds = 60; // Fallback mínimo seguro
      }
    }

    // 4. Calcular carga da sessão via helper unificado
    // sessionalLoad (legado) e load.srpe (oficial) sempre têm o mesmo valor
    const loadPayload = buildSessionLoad(input.rpe, durationSeconds, 'completed');

    const isGpsEligibleSport = input.sportKey === 'running' || input.sportKey === 'cycling';
    const rawRouteData =
      isGpsEligibleSport && 'routeData' in input
        ? (input.routeData as GpsRouteData | undefined)
        : undefined;
    const rawRouteSummary =
      isGpsEligibleSport && 'routeSummary' in input
        ? (input.routeSummary as GpsRouteSummary | undefined)
        : undefined;
    const effectiveRouteSummary = rawRouteData?.summary ?? rawRouteSummary;

    const sessionPayload: Record<string, any> = {
      userId,
      sportKey: input.sportKey,
      startedAt: input.startedAt || new Date(),
      endedAt: input.endedAt,
      durationSeconds,
      rpe: input.rpe,
      sessionalLoad: loadPayload.sessionalLoad ?? 0,
      load: loadPayload.load,
      status: 'completed' as const,
      metrics: enrichedMetrics,
      notes: input.notes,
    };

    if (effectiveRouteSummary) {
      sessionPayload.routeSummary = effectiveRouteSummary;
    }

    if (input.clientUuid) {
      sessionPayload.clientUuid = input.clientUuid;
    }

    // 5. Se clientUuid estiver presente, fazer Upsert Idempotente para prevenir duplicidade offline
    if (input.clientUuid) {
      const filter = scopedFilter(userId, { clientUuid: input.clientUuid });
      // new:false devolve o estado ANTERIOR de forma atômica (null se foi inserção),
      // o que torna a contabilização de equipamento idempotente em retries offline.
      let preImage: any;
      try {
        preImage = await SessionModel.findOneAndUpdate(
          filter,
          { $set: sessionPayload },
          {
            new: false,
            upsert: true,
            setDefaultsOnInsert: true,
            runValidators: true,
          }
        ).lean();
      } catch (err: any) {
        // Race condition de dois upserts simultâneos com o mesmo (userId, clientUuid):
        // tenta uma única atualização sobre o documento já inserido pela requisição vencedora.
        if (err?.code === 11000) {
          preImage = await SessionModel.findOneAndUpdate(
            filter,
            { $set: sessionPayload },
            {
              new: false,
              upsert: false,
              runValidators: true,
            }
          ).lean();
        } else {
          throw err;
        }
      }

      const session = await SessionModel.findOne(filter);
      if (!session) {
        throw new HttpError(500, 'SESSION_UPSERT_FAILED');
      }

      if (rawRouteData) {
        await this.upsertSessionRoute(userId, session._id.toString(), rawRouteData);
      }

      await this.applyGearUsage(
        userId,
        preImage ? getGearImpact(preImage.sportKey as SportKey, preImage.metrics as any) : null,
        getGearImpact(session.sportKey as SportKey, session.metrics as any)
      );

      await this.invalidateUserCache(userId);

      // Disparar hooks assíncronos
      setImmediate(() => {
        this.dispatchAlerts(userId);
      });

      return session;
    }

    // 6. Caso contrário, criar nova sessão
    const newSession = await SessionModel.create(sessionPayload);

    if (rawRouteData) {
      await this.upsertSessionRoute(userId, newSession._id.toString(), rawRouteData);
    }

    // 7. Atualizar equipamento vinculado (se houver)
    await this.applyGearUsage(
      userId,
      null,
      getGearImpact(newSession.sportKey as SportKey, newSession.metrics as any)
    );

    await this.invalidateUserCache(userId);

    // Disparar hooks assíncronos
    setImmediate(() => {
      this.dispatchAlerts(userId);
    });

    return newSession;
  }

  private async upsertSessionRoute(
    userId: string,
    sessionId: string,
    routeData: GpsRouteData
  ): Promise<void> {
    const compactedStream = compactStreamPoints(routeData.stream ?? [], MAX_GPS_STREAM_POINTS);
    await SessionRouteModel.findOneAndUpdate(
      scopedFilter(userId, { sessionId }),
      {
        $set: {
          userId,
          sessionId,
          summary: routeData.summary,
          stream: compactedStream,
        },
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
        runValidators: true,
      }
    );
  }

  /**
   * Aplica o delta de uso de equipamento. Falhas são apenas logadas para nunca
   * derrubar o registro do treino.
   */
  private async applyGearUsage(
    userId: string,
    prev: ReturnType<typeof getGearImpact>,
    next: ReturnType<typeof getGearImpact>
  ): Promise<void> {
    try {
      await gearService.applyUsageDelta(userId, prev, next);
    } catch (err) {
      logger.error('[SessionService] Failed to apply gear usage:', err);
    }
  }

  private async invalidateUserCache(userId: string): Promise<void> {
    // Invalidação determinística O(1) de ranking, progress e goals + caches de sessão/fadiga/insights
    try {
      await invalidateUserDomainCaches(userId);
      const extraKeys = await Promise.all([
        cache.keys(`user:${userId}:sessions*`).catch(() => []),
        cache.keys(`user:${userId}:fatigue*`).catch(() => []),
        cache.keys(`user:${userId}:insights*`).catch(() => []),
      ]);
      const flatKeys = extraKeys.flat();
      if (flatKeys.length > 0) {
        await cache.delMany(flatKeys);
      }
    } catch (err) {
      logger.warn('[SessionService] Falha ao invalidar cache do usuário:', (err as Error)?.message);
    }
  }

  private async dispatchAlerts(userId: string) {
    try {
      await notificationService.checkAndDispatchGoalAlerts(userId);
      const overview = await progressService.getOverview(userId);
      await notificationService.checkAndDispatchAcwrAlerts(userId, overview.acwr);
    } catch (error) {
      logger.error('[SessionService] Error dispatching alerts:', error);
    }
  }

  /**
   * Lista sessões de treino com paginação e filtros opcionais por modalidade e data.
   */
  async listSessions(
    userId: string,
    query: ListSessionsQuery
  ): Promise<{
    items: ISessionDocument[];
    pagination: {
      total: number;
      page: number;
      limit: number;
      pages: number;
    };
  }> {
    const { page, limit, sportKey, startDate, endDate } = query;

    const baseFilter: Record<string, any> = {};

    if (sportKey) {
      baseFilter.sportKey = sportKey;
    }

    if (startDate || endDate) {
      baseFilter.startedAt = {};
      if (startDate) {
        baseFilter.startedAt.$gte = new Date(startDate);
      }
      if (endDate) {
        baseFilter.startedAt.$lte = new Date(endDate);
      }
    }

    const filter = scopedFilter(userId, baseFilter);
    const skip = (page - 1) * limit;

    const [total, items] = await Promise.all([
      SessionModel.countDocuments(filter),
      SessionModel.find(filter)
        .sort({ startedAt: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
    ]);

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

  /**
   * Busca uma sessão individual garantindo isolamento multi-tenant.
   */
  async getSessionById(userId: string, sessionId: string): Promise<ISessionDocument> {
    const filter = scopedFilter(userId, { _id: sessionId });
    const session = await SessionModel.findOne(filter);

    if (!session) {
      throw new HttpError(404, 'SESSION_NOT_FOUND', { sessionId });
    }

    return session;
  }

  /**
   * Busca o stream detalhado de rota GPS de uma sessão (isolado por userId).
   */
  async getSessionRoute(userId: string, sessionId: string): Promise<Record<string, any>> {
    const route = await SessionRouteModel.findOne(
      scopedFilter(userId, { sessionId })
    ).exec();

    if (!route) {
      throw new HttpError(404, 'SESSION_ROUTE_NOT_FOUND', { sessionId });
    }

    const plain = route.toObject({ depopulate: true, virtuals: false }) as ISessionRouteDocument & {
      _id?: unknown;
      __v?: unknown;
    };
    const { _id, __v, ...rest } = plain;
    return {
      ...rest,
      id: route._id.toString(),
    };
  }

  /**
   * Atualiza uma sessão existente recalculando sessionalLoad e métricas enriquecidas.
   */
  async updateSession(
    userId: string,
    sessionId: string,
    input: UpdateSessionInput
  ): Promise<ISessionDocument> {
    const existingSession = await this.getSessionById(userId, sessionId);
    const oldMetrics = { ...existingSession.metrics };

    // O schema de update aceita metrics genérico: valida aqui as métricas do FitDance (faixas e FC máx >= média)
    if (existingSession.sportKey === 'fitdance' && input.metrics) {
      const parsed = fitDanceMetricsSchema.safeParse({ ...existingSession.metrics, ...input.metrics });
      if (!parsed.success) {
        throw new HttpError(400, 'VALIDATION_ERROR', parsed.error.flatten());
      }
    }

    // Valida parciais de corrida (splits) quando enviadas em atualização de sessão
    if (
      existingSession.sportKey === 'running' &&
      input.metrics &&
      'splits' in input.metrics &&
      input.metrics.splits !== undefined &&
      input.metrics.splits !== null
    ) {
      const parsedSplits = RunningSplitsArraySchema.safeParse(input.metrics.splits);
      if (!parsedSplits.success) {
        throw new HttpError(400, 'VALIDATION_ERROR', parsedSplits.error.flatten());
      }
    }

    if (input.startedAt) existingSession.startedAt = input.startedAt;
    if (input.endedAt !== undefined) existingSession.endedAt = input.endedAt;
    if (input.durationSeconds) existingSession.durationSeconds = input.durationSeconds;
    if (input.rpe) existingSession.rpe = input.rpe;
    if (input.notes !== undefined) existingSession.notes = input.notes;

    const isGpsSport =
      existingSession.sportKey === 'running' || existingSession.sportKey === 'cycling';
    if (isGpsSport && (input.routeData?.summary || input.routeSummary)) {
      existingSession.routeSummary = input.routeData?.summary ?? input.routeSummary;
      existingSession.markModified('routeSummary');
    }

    if (input.metrics || existingSession.sportKey === 'fitdance' || existingSession.sportKey === 'running') {
      existingSession.metrics = enrichSportMetrics(
        existingSession.sportKey,
        { ...existingSession.metrics, ...(input.metrics ?? {}) },
        existingSession.durationSeconds,
        existingSession.rpe
      );
      existingSession.markModified('metrics');
    }

    // Recalcular carga via helper unificado
    const loadPayload = buildSessionLoad(
      existingSession.rpe,
      existingSession.durationSeconds,
      'completed'
    );
    existingSession.sessionalLoad = loadPayload.sessionalLoad ?? 0;
    (existingSession as any).load = loadPayload.load;

    await existingSession.save();

    if (isGpsSport && input.routeData) {
      await this.upsertSessionRoute(userId, existingSession._id.toString(), input.routeData);
    }

    await this.applyGearUsage(
      userId,
      getGearImpact(existingSession.sportKey as SportKey, oldMetrics as any),
      getGearImpact(existingSession.sportKey as SportKey, existingSession.metrics as any)
    );

    await this.invalidateUserCache(userId);

    // Disparar hooks assíncronos
    setImmediate(() => {
      this.dispatchAlerts(userId);
    });

    return existingSession;
  }

  /**
   * Exclui uma sessão atomicamente garantindo isolamento multi-tenant
   * e evitando duplo decremento de equipamento sob requisições concorrentes.
   */
  async deleteSession(userId: string, sessionId: string): Promise<void> {
    const filter = scopedFilter(userId, { _id: sessionId });
    const session = await SessionModel.findOneAndDelete(filter);

    if (!session) {
      throw new HttpError(404, 'SESSION_NOT_FOUND', { sessionId });
    }

    await this.applyGearUsage(
      userId,
      getGearImpact(session.sportKey as SportKey, session.metrics as any),
      null
    );

    if (session.sportKey === 'strength') {
      try {
        const { ActiveStrengthSessionModel } = await import('../strength/strength-session.model.js');
        await ActiveStrengthSessionModel.deleteOne(scopedFilter(userId, { _id: sessionId }));
      } catch (err) {
        logger.error('[SessionService] Failed to delete active strength session:', err);
      }
    }

    if (session.routeSummary) {
      try {
        await SessionRouteModel.deleteOne(scopedFilter(userId, { sessionId }));
      } catch (err) {
        logger.error('[SessionService] Failed to delete session route:', err);
      }
    }

    try {
      const { InsightModel } = await import('../insights/insight.model.js');
      await InsightModel.deleteMany(scopedFilter(userId, { sessionId }));
    } catch {
      // Silencioso se não houver insights
    }

    await this.invalidateUserCache(userId);
  }

  /**
   * Gera resumo agregado da telemetria de treinos para o Dashboard e Telas de Progresso.
   */
  async getSessionSummary(
    userId: string,
    query: SessionSummaryQuery
  ): Promise<SessionSummaryDTO> {
    const { timeframe } = query;
    const now = new Date();
    let startDate: Date | null = null;

    if (timeframe === 'week') {
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (timeframe === 'month') {
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    } else if (timeframe === 'year') {
      startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
    }

    const matchStage: Record<string, any> = { userId, status: 'completed' };
    if (startDate) {
      matchStage.startedAt = { $gte: startDate };
    }

    const aggregation = await SessionModel.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$sportKey',
          totalSessions: { $sum: 1 },
          totalDurationSeconds: { $sum: '$durationSeconds' },
          totalSessionalLoad: { $sum: '$sessionalLoad' },
          totalRpe: { $sum: '$rpe' },
        },
      },
    ]);

    let totalSessions = 0;
    let totalDurationSeconds = 0;
    let totalSessionalLoad = 0;
    let totalRpeSum = 0;

    const bySport: SportSummaryStats[] = aggregation.map((item) => {
      totalSessions += item.totalSessions;
      totalDurationSeconds += item.totalDurationSeconds;
      totalSessionalLoad += item.totalSessionalLoad;
      totalRpeSum += item.totalRpe;

      return {
        sportKey: item._id as SportKey,
        totalSessions: item.totalSessions,
        totalDurationSeconds: item.totalDurationSeconds,
        totalSessionalLoad: item.totalSessionalLoad,
      };
    });

    const averageRpe =
      totalSessions > 0 ? Math.round((totalRpeSum / totalSessions) * 10) / 10 : 0;

    // Streak de dias consecutivos ativos (sem truncamento em 60 sessões; usa índice { userId, status, startedAt })
    const [completedSessions, userSettings] = await Promise.all([
      SessionModel.find(scopedFilter(userId, { status: 'completed' }))
        .sort({ startedAt: -1 })
        .select('startedAt -_id')
        .lean(),
      UserSettingsModel.findOne(scopedFilter(userId)).select('timezone streakGraceDays').lean(),
    ]);
    const streakDays = calculateActiveStreak(
      completedSessions.map((s) => s.startedAt),
      new Date(),
      userSettings?.timezone,
      userSettings?.streakGraceDays ?? 0
    );

    return {
      totalSessions,
      totalDurationSeconds,
      totalSessionalLoad,
      averageRpe,
      streakDays,
      bySport,
    };
  }
}

export const sessionService = new SessionService();
