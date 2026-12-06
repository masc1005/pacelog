import { ProfileModel, type IProfile } from './profile.model.js';
import { SessionModel } from '../sessions/session.model.js';
import { GoalModel } from '../goals/goal.model.js';
import { GearModel } from '../gear/gear.model.js';
import { InsightModel } from '../insights/insight.model.js';
import { Notification as NotificationModel } from '../notifications/notification.model.js';
import { UserSettingsModel } from '../settings/settings.model.js';
import { UserSportModel } from '../settings/userSport.model.js';
import { SettingsService } from '../settings/settings.service.js';
import { PhysiqueAssessmentModel } from '../physique/physique.model.js';
import { WeeklyScheduleModel } from '../schedule/schedule.model.js';
import { DailyReadinessModel } from '../readiness/readiness.model.js';
import { StrengthRoutineModel } from '../strength/strength-routine.model.js';
import { ActiveStrengthSessionModel } from '../strength/strength-session.model.js';
import { ExerciseModel } from '../strength/exercise.model.js';
import { InjuryModel } from '../injuries/injury.model.js';
import { injuryService } from '../injuries/injury.service.js';
import {
  invalidateUserRankingCache,
  rankingService,
} from '../ranking/ranking.service.js';
import { scopedFilter } from '../../utils/scopedQuery.js';
import { HttpError } from '../../utils/httpError.js';
import { SPORT_KEYS, type TalentTreeDTO } from '@pacelog/shared';
import type { UpdateProfileInput, UpdateSportsInput, OnboardingInput } from './profile.schemas.js';

const settingsService = new SettingsService();

export async function getProfileByUserId(userId: string): Promise<IProfile> {
  const profile = await ProfileModel.findOne(scopedFilter(userId));
  if (!profile) {
    throw new HttpError(404, 'PROFILE_NOT_FOUND', { message: 'Perfil não encontrado' });
  }
  return profile;
}

export async function getOrCreateProfile(userId: string, defaultName = 'Atleta'): Promise<IProfile> {
  let profile = await ProfileModel.findOne(scopedFilter(userId));
  if (!profile) {
    profile = await ProfileModel.create({
      userId,
      name: defaultName,
      activeSports: ['running'],
      primarySportKey: 'running',
    });
  }
  return profile;
}

export async function updateProfile(
  userId: string,
  payload: UpdateProfileInput
): Promise<IProfile> {
  const profile = await ProfileModel.findOneAndUpdate(
    scopedFilter(userId),
    { $set: { ...payload, userId } },
    { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true }
  );

  return profile;
}

export async function updateActiveSports(
  userId: string,
  payload: UpdateSportsInput
): Promise<IProfile> {
  const updateData: Record<string, any> = {
    userId,
    activeSports: payload.activeSports,
  };

  if (payload.primarySportKey) {
    if (!payload.activeSports.includes(payload.primarySportKey)) {
      throw new HttpError(400, 'INVALID_PRIMARY_SPORT', {
        message: 'O esporte principal deve estar incluído na lista de esportes ativos',
      });
    }
    updateData.primarySportKey = payload.primarySportKey;
  } else if (payload.activeSports.length > 0) {
    const current = await ProfileModel.findOne(scopedFilter(userId));
    if (current && !payload.activeSports.includes(current.primarySportKey as any)) {
      updateData.primarySportKey = payload.activeSports[0];
    } else if (!current) {
      updateData.primarySportKey = payload.activeSports[0];
    }
  }

  const profile = await ProfileModel.findOneAndUpdate(
    scopedFilter(userId),
    { $set: updateData },
    { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true }
  );

  return profile;
}

export async function completeOnboarding(
  userId: string,
  payload: OnboardingInput
): Promise<{ profile: IProfile; talentTree: TalentTreeDTO }> {
  const primarySportKey = payload.primarySportKey ?? payload.activeSports[0];

  if (!payload.activeSports.includes(primarySportKey)) {
    throw new HttpError(400, 'INVALID_PRIMARY_SPORT', {
      message: 'O esporte principal deve estar incluído na lista de esportes ativos',
    });
  }

  // 1. Atualiza o perfil unificado do atleta (biometria + esportes + objetivo + carimbo)
  const profile = await ProfileModel.findOneAndUpdate(
    scopedFilter(userId),
    {
      $set: {
        userId,
        name: payload.name,
        activeSports: payload.activeSports,
        primarySportKey,
        weeklySessionGoal: payload.weeklySessionGoal,
        unitSystem: payload.unitSystem,
        ...(payload.heightCm !== undefined ? { heightCm: payload.heightCm } : {}),
        ...(payload.currentWeightKg !== undefined
          ? { currentWeightKg: payload.currentWeightKg }
          : {}),
        ...(payload.biologicalSex !== undefined ? { biologicalSex: payload.biologicalSex } : {}),
        ...(payload.birthDate !== undefined ? { birthDate: payload.birthDate } : {}),
        ...(payload.primaryGoal !== undefined ? { primaryGoal: payload.primaryGoal } : {}),
        ...(payload.sportExperienceLevels !== undefined
          ? { sportExperienceLevels: payload.sportExperienceLevels }
          : {}),
        onboardingCompletedAt: new Date(),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
  );

  // 2. Sincroniza UserSportModel para que a Árvore de Talentos e o Rank exibam exatamente as modalidades escolhidas
  await settingsService.getUserSports(userId);
  const selectedSet = new Set(payload.activeSports);
  await Promise.all(
    SPORT_KEYS.map((sportKey) =>
      UserSportModel.updateOne(
        { userId, sportKey },
        { $set: { isActive: selectedSet.has(sportKey) } }
      )
    )
  );

  // 3. Registra dores/lesões atuais opcionais informadas no Passo 4
  if (payload.initialInjuries && payload.initialInjuries.length > 0) {
    await Promise.all(
      payload.initialInjuries.map((inj) =>
        injuryService.create(userId, {
          region: inj.region,
          side: inj.side ?? 'center',
          severity: inj.severity,
          category: inj.category ?? 'joint_discomfort',
          notes: inj.notes ?? 'Registrado na calibração inicial do Onboarding',
        })
      )
    );
  }

  // 4. Cria meta semanal inicial de consistência caso o usuário ainda não tenha metas ativas
  const existingGoals = await GoalModel.countDocuments(scopedFilter(userId, { status: 'active' }));
  if (existingGoals === 0 && payload.weeklySessionGoal >= 1) {
    await GoalModel.create({
      userId,
      title: `Ritmo Semanal (${payload.weeklySessionGoal}x/semana)`,
      scope: payload.activeSports.length === 1 ? 'sport' : 'overall',
      sportKey: payload.activeSports.length === 1 ? payload.activeSports[0] : null,
      metricType: 'sessions_count',
      direction: 'increase',
      type: 'frequency',
      targetValue: payload.weeklySessionGoal,
      currentValue: 0,
      startValue: 0,
      progressPercent: 0,
      unit: 'sessões',
      period: 'weekly',
      startDate: new Date(),
      status: 'active',
    }).catch(() => {});
  }

  // 5. Invalida caches e retorna a Árvore de Talentos recém-forjada
  await invalidateUserRankingCache(userId);
  const talentTree = await rankingService.getTalentTree(userId, { bypassCache: true });

  return { profile, talentTree };
}

export async function deleteAccountAndData(userId: string): Promise<void> {
  await Promise.all([
    ProfileModel.deleteMany({ userId }),
    SessionModel.deleteMany({ userId }),
    GoalModel.deleteMany({ userId }),
    GearModel.deleteMany({ userId }),
    InsightModel.deleteMany({ userId }),
    NotificationModel.deleteMany({ userId }),
    UserSettingsModel.deleteMany({ userId }),
    UserSportModel.deleteMany({ userId }),
    PhysiqueAssessmentModel.deleteMany({ userId }),
    WeeklyScheduleModel.deleteMany({ userId }),
    DailyReadinessModel.deleteMany({ userId }),
    StrengthRoutineModel.deleteMany({ userId }),
    ActiveStrengthSessionModel.deleteMany({ userId }),
    ExerciseModel.deleteMany({ ownerId: userId, isSystem: false }),
    InjuryModel.deleteMany(scopedFilter(userId)),
  ]);
}
