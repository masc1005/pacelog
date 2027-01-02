import { z } from 'zod';

// ==========================================
// MÓDULO DE MUSCULAÇÃO (SESSÃO ATIVA)
// ==========================================
export * from './strength/strength.enums.js';
export * from './strength/strength.types.js';
export * from './strength/strength.schemas.js';
export * from './strength/strength.metrics.js';
export * from './strength/strength.session.js';
export * from './strength/strength-insight.js';
export * from './strength/exercise-substitutes.js';
export * from './strength/routine.types.js';
export * from './strength/routine.schemas.js';
export * from './strength/boss-strikes.types.js';
export * from './strength/boss-strikes.schemas.js';
export * from './strength/progression.engine.js';

// ==========================================
// MÓDULO DE EXERCÍCIOS
// ==========================================
export * from './exercises/exercise.enums.js';
export * from './exercises/exercise.types.js';

// ==========================================
// MÓDULO DE LESÕES E DORES
// ==========================================
export * from './injuries/injury.types.js';
export * from './injuries/injury.schemas.js';

// ==========================================
// MÓDULO DE AVALIAÇÃO FÍSICA POR IA (PHYSIQUE)
// ==========================================
export * from './physique/physique.types.js';
export * from './physique/physique.schemas.js';

// ==========================================
// MÓDULO DE RANKEAMENTO, DOMÍNIOS & CONVERGÊNCIA
// ==========================================
export * from './ranking/domains.catalog.js';
export * from './ranking/convergence.catalog.js';
export * from './ranking/ranking.types.js';
export * from './ranking/ranking.schemas.js';
export * from './ranking/ranking-tiers.js';
export * from './ranking/talent-tree.types.js';
export * from './ranking/talent-tree.catalog.js';
export * from './ranking/talent-tree.schemas.js';
export * from './ranking/unified-class.js';
export * from './ranking/boss-gate.types.js';
export * from './ranking/boss-gate.catalog.js';
export * from './ranking/boss-gate.schemas.js';
export * from './ranking/boss-strikes-unified.types.js';
export * from './ranking/boss-strikes-unified.engine.js';
export * from './onboarding/onboarding.schemas.js';
import { ATHLETIC_DOMAINS, type AthleticDomainId } from './ranking/domains.catalog.js';

// ==========================================
// MÓDULO DE MÉTRICAS V2 (CARGA E PROGRESSO)
// ==========================================
export * from './metrics/load.types.js';
export * from './metrics/external-metrics.types.js';
export * from './metrics/performance.types.js';
export * from './metrics/progress.types.js';
export * from './metrics/metric-definitions.js';
export * from './metrics/rpe-scale.js';
export * from './swimming/swimming.types.js';
export { calculateSwimmingPace, calculateTotalLaps, calculateSwolf } from './swimming/swimming.metrics.js';
import { SwimmingMetrics } from './swimming/swimming.types.js';
export * from './cycling/cycling.types.js';
export { calculateCyclingSpeed, calculateCyclingPace } from './cycling/cycling.metrics.js';
import { CyclingMetrics } from './cycling/cycling.types.js';
export * from './jiujitsu/jiujitsu.types.js';
import { JiuJitsuMetrics } from './jiujitsu/jiujitsu.types.js';
export * from './fitdance/fitdance.types.js';
export {
  calculateKcalPerMinute,
  calculateAvgMinutesPerSong,
  calculateFitDanceIntensityIndex,
} from './fitdance/fitdance.metrics.js';
import { FitDanceMetrics } from './fitdance/fitdance.types.js';

// Tênis / Shoes Tracker
export * from './gear/index.js';

// Parciais de Corrida (Running Splits Telemetry)
export * from './running/running-splits.types.js';
export * from './running/running-splits.schemas.js';
export * from './running/running-splits.metrics.js';
import type { RunningSplit } from './running/running-splits.types.js';

// Telemetria GPS & Trajetos (Corrida e Ciclismo)
export * from './gps/gps.types.js';
export * from './gps/gps.schemas.js';
export * from './gps/gps.math.js';
export * from './gps/gps-splits.builder.js';
export * from './gps/gpx.parser.js';
import type { GpsRouteSummary } from './gps/gps.types.js';

export const SPORT_KEYS = [
  'running',
  'football',
  'futevolei',
  'boxing',
  'strength',
  'swimming',
  'cycling',
  'jiujitsu',
  'fitdance',
] as const;

export type SportKey = (typeof SPORT_KEYS)[number];

export const SESSION_STATUSES = ['completed', 'in_progress', 'discarded'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export interface BaseEntity {
  id: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

// ==========================================
// MÉTRICAS ESPECIALIZADAS POR MODALIDADE
// ==========================================

/** @deprecated Use RunningSplit from running/running-splits.types instead */
export interface SplitMarker {
  km: number;
  splitTimeSeconds: number;
  paceSecondsPerKm: number;
  elevationMeters?: number;
}

export type RunningSurface = 'road' | 'track' | 'trail' | 'treadmill' | 'mixed' | 'other';
export type RunningType = 'base' | 'interval' | 'long' | 'recovery' | 'race' | 'other';

export interface RunningMetrics {
  distanceMeters: number;
  durationSeconds: number;
  paceSecondsPerKm?: number;
  elevationGainMeters?: number;
  avgHeartRate?: number;
  maxHeartRate?: number;
  cadenceAvg?: number;
  splits?: RunningSplit[];
  /** @deprecated Use gearId. Mantido para sessões antigas. */
  shoeId?: string;
  /** Equipamento vinculado (tênis). null = nenhum. */
  gearId?: string | null;
  surface?: RunningSurface;
  runningType?: RunningType;
  elevationMeters?: number; // Alias ou complemento de elevationGainMeters para fins de histórico
  notes?: string;
}

export interface FootballMetrics {
  matchType: 'futebol_campo' | 'society_7' | 'futsal' | 'treino';
  durationSeconds: number;
  goals?: number;
  assists?: number;
  position?: 'goleiro' | 'zagueiro' | 'lateral' | 'meia' | 'atacante';
  physicalIntensity?: number; // 1 a 10
  matchResult?: 'win' | 'loss' | 'draw';
  distanceEstimatedKm?: number;
  notes?: string;
}

export interface FutevoleiSet {
  setNumber: number;
  pointsScored: number;
  pointsConceded: number;
}

export interface FutevoleiMetrics {
  setsCount: number;
  setsWon?: number;
  setsLost?: number;
  matches?: FutevoleiSet[];
  durationSeconds: number;
  aces?: number;
  attackErrors?: number;
  successfulReceptions?: number;
  successfulSets?: number;
  successfulAttacks?: number;
  serves?: number;
  partnerName?: string;
  courtType?: 'sand_beach' | 'sand_court';
  /** Fundamentos e técnicas praticadas na sessão (ex: Shark Attack, Pingifongo, Recepção de Peito) */
  techniquesFocus?: string[];
  notes?: string;
}

export interface BoxingMetrics {
  roundsCount: number;
  roundDurationSeconds: number;
  restDurationSeconds: number;
  totalDurationSeconds: number;
  punchesThrownEstimate?: number;
  sparring?: boolean;
  focusArea?: 'bag_work' | 'sparring' | 'pad_work' | 'technique' | 'conditioning';
  /** Combinações, esquivas e fundamentos praticados na sessão */
  techniquesFocus?: string[];
  /** Luvas vinculadas. null = nenhuma. */
  gearId?: string | null;
  notes?: string;
}

/** @deprecated Use StrengthSet from strength/strength.types instead */
export interface LegacyStrengthSet {
  setNumber: number;
  reps: number;
  weightKg: number;
  rpe?: number;
  isWarmup?: boolean;
  type?: 'working' | 'warmup' | 'prep' | 'drop' | 'failure' | 'amrap';
}

/** @deprecated Use StrengthExerciseEntry from strength/strength.types instead */
export interface LegacyStrengthExercise {
  exerciseName: string;
  targetMuscleGroup?: string;
  sets: LegacyStrengthSet[];
}

/** @deprecated Use CompletedStrengthSession.exercises for the new format */
export interface LegacyStrengthMetrics {
  exercises: LegacyStrengthExercise[];
  totalVolumeKg?: number;
  totalSets?: number;
  totalReps?: number;
  durationSeconds: number;
  notes?: string;
}

export type SportMetrics =
  | RunningMetrics
  | FootballMetrics
  | FutevoleiMetrics
  | BoxingMetrics
  | LegacyStrengthMetrics
  | SwimmingMetrics
  | CyclingMetrics
  | JiuJitsuMetrics
  | FitDanceMetrics;

// ==========================================
// SESSÃO DE TREINO DTO
// ==========================================

export interface SessionDTO extends BaseEntity {
  userId: string;
  clientUuid?: string;
  sportKey: SportKey;
  startedAt: Date | string;
  endedAt?: Date | string;
  durationSeconds: number;
  rpe: number; // 1 a 10 (Escala Borg CR10)
  sessionalLoad: number; // Foster TRIMP (minutos * RPE)
  status: SessionStatus;
  metrics: Record<string, any>;
  routeSummary?: GpsRouteSummary | null;
  notes?: string;
}

export interface SportSummaryStats {
  sportKey: SportKey;
  totalSessions: number;
  totalDurationSeconds: number;
  totalSessionalLoad: number;
}

export interface SessionSummaryDTO {
  totalSessions: number;
  totalDurationSeconds: number;
  totalSessionalLoad: number;
  averageRpe: number;
  streakDays: number;
  bySport: SportSummaryStats[];
}

// ==========================================
// MÓDULO DE METAS (GOALS)
// ==========================================

export const GOAL_SCOPES = ['sport', 'overall'] as const;
export type GoalScope = (typeof GOAL_SCOPES)[number];

export const GOAL_METRIC_TYPES = [
  'distance_km',
  'duration_minutes',
  'sessions_count',
  'rounds_count',
  'volume_kg',
  'weight_kg',
  'average_speed_kmh',
  'average_pace_seconds_per_km',
  'streak_days',
  'calories_kcal',
] as const;
export type GoalMetricType = (typeof GOAL_METRIC_TYPES)[number];

export const GOAL_DIRECTIONS = ['increase', 'decrease'] as const;
export type GoalDirection = (typeof GOAL_DIRECTIONS)[number];

export const GOAL_TYPES = ['frequency', 'volume', 'consistency'] as const;
export type GoalType = (typeof GOAL_TYPES)[number];

export const GOAL_PERIODS = ['weekly', 'monthly', 'custom'] as const;
export type GoalPeriod = (typeof GOAL_PERIODS)[number];

export const GOAL_STATUSES = ['active', 'paused', 'completed', 'achieved', 'expired', 'cancelled'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export interface GoalDTO extends BaseEntity {
  userId: string;
  clientUuid?: string;
  title: string;
  scope: GoalScope;
  sportKey?: SportKey | null;
  metricType: GoalMetricType;
  direction: GoalDirection;
  type?: GoalType;
  targetValue: number;
  currentValue: number;
  startValue?: number;
  progressPercent: number;
  unit: string;
  period?: GoalPeriod;
  startDate: Date | string;
  deadline?: Date | string | null;
  status: GoalStatus;
  notes?: string;
  completedAt?: Date | string | null;
  pausedAt?: Date | string | null;
  celebrationShown?: boolean;
  daysRemaining?: number;
  requiredPacePerWeek?: string;
  contributingSessionsCount?: number;
  contributingSessions?: Array<{
    id: string;
    startedAt: string;
    sportKey: SportKey;
    value: number;
    unit: string;
  }>;
}

// ==========================================
// MÓDULO DE TELEMETRIA & EVOLUÇÃO (PROGRESS)
// ==========================================

export type AcwrStatus =
  | 'baseline' // dentro do padrão histórico
  | 'below_baseline' // abaixo da média recente
  | 'elevated_vs_baseline' // acima da média recente
  | 'high_variation' // variação relevante na carga
  | 'insufficient_data'; // histórico insuficiente

export interface AcwrReadout {
  acuteLoad: number; // Soma de carga dos últimos 7 dias
  chronicLoad: number; // Média semanal de carga dos últimos 28 dias
  ratio: number; // acuteLoad / chronicLoad
  status: AcwrStatus; // Status descritivo (sem linguagem médica)
  /** @deprecated Alias legado para clientes antigos. Use `status`. */
  legacyStatus?: string; // ex: 'danger_zone' — somente se necessário para compatibilidade
  message: string; // descrição comparativa com o histórico
  disclaimer: string; // lembrete: comparação descritiva, não avaliação médica
}

export interface WeeklyTrendPoint {
  weekLabel: string; // Ex: 'Sem 32' ou '12/08'
  startDate: string;
  totalLoad: number;
  totalDurationSeconds: number;
  sessionsCount: number;
  sportVolume?: number; // km ou kg ou rounds
}

export interface TechniqueRepertoireStat {
  name: string;
  count: number;
  lastPracticedAt: string;
  daysSinceLastPractice: number;
  isNeglected: boolean; // true se > 14 dias sem praticar
}

export interface TechniqueRepertoireSummary {
  totalTaggedSessions: number;
  uniqueTechniquesCount: number;
  mostPracticed: TechniqueRepertoireStat[];
  neglected: TechniqueRepertoireStat[];
  allTechniques: TechniqueRepertoireStat[];
}

export interface SportProgressDTO {
  sportKey: SportKey;
  totalSessions: number;
  totalDurationSeconds: number;
  totalSessionalLoad: number;
  weeklyTrend: WeeklyTrendPoint[];
  sportSpecificHighlights: Record<string, any>;
  techniqueRepertoire?: TechniqueRepertoireSummary;
}

export interface PersonalRecordItem {
  id: string;
  sportKey: SportKey;
  metricLabel: string;
  value: number | string;
  unit: string;
  achievedAt: Date | string;
  sessionId?: string;
}

export interface ProgressOverviewDTO {
  acwr: AcwrReadout;
  totalActiveDaysStreak: number;
  weeklyTotalDurationSeconds: number;
  weeklyTotalSessionalLoad: number;
  weeklySessionsCount: number;
  sportsBreakdown: SportSummaryStats[];
  recentPersonalRecords: PersonalRecordItem[];
  injurySummary?: Array<{
    id: string;
    region: string;
    side: 'left' | 'right' | 'bilateral' | 'center';
    severity: number;
    category: 'soreness_doms' | 'tendon_overload' | 'joint_discomfort' | 'strain_or_pull' | 'other';
    status: 'active' | 'recovering';
    updatedAt: Date | string;
  }>;
}

// ==========================================
// MÓDULO DE NOTIFICAÇÕES & ALERTAS
// ==========================================

export const NOTIFICATION_TYPES = [
  'goal_achieved',
  'acwr_danger',
  'acwr_warning',
  'streak_broken',
  'streak_milestone',
  'pr_set',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationDTO extends BaseEntity {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  payload?: Record<string, any>;
  readAt: Date | string | null;
}

// ==========================================
// MÓDULO DE EXPORTAÇÃO
// ==========================================

export interface WeeklyReportDTO {
  weekLabel: string;
  startDate: string;
  endDate: string;
  acwr: AcwrReadout;
  totalDurationSeconds: number;
  totalSessionalLoad: number;
  sessionsCount: number;
  goalsAchieved: number;
  prsSet: number;
}

// ==========================================
// MÓDULO DE INSIGHTS COM IA (GEMINI)
// ==========================================

export interface AIInsightDTO extends BaseEntity {
  userId: string;
  content: string;
  type:
    | 'daily_coach'
    | 'daily_progress'
    | 'weekly_progress'
    | 'recovery_warning'
    | 'milestone_celebration'
    | 'session_analysis'
    | 'strength_session_analysis';
  sessionId?: string;
  modelUsed?: string;
}

// ==========================================
// MÓDULO DE CONFIGURAÇÕES & PREFERÊNCIAS (SETTINGS)
// ==========================================

export type DistanceUnit = 'km' | 'mi';
export type WeightUnit = 'kg' | 'lb';
export type TimeFormat = '24h' | '12h';
export type Language = 'pt-BR' | 'en-US';
export type Theme = 'dark' | 'light' | 'system';
export type WeekStart = 'monday' | 'sunday';

export interface TrainingReminder {
  id: string;
  weekday: number; // 0 = Domingo, 1 = Segunda, ..., 6 = Sábado
  time: string; // HH:mm
  sportKey?: string;
  enabled: boolean;
}

export interface SportMetricConfig {
  metricKey: string;
  label: string;
  visible: boolean;
  order: number;
  isDefault: boolean;
  isMandatory?: boolean;
}

export interface UserSportDTO extends BaseEntity {
  userId: string;
  sportKey: string;
  domain?: AthleticDomainId;
  isCustom: boolean;
  displayName: string;
  icon: string;
  color: string;
  isActive: boolean;
  defaultGearId?: string | null;
  metricsConfig: SportMetricConfig[];
}

export interface UserSettingsDTO extends BaseEntity {
  userId: string;
  distanceUnit: DistanceUnit;
  weightUnit: WeightUnit;
  timeFormat: TimeFormat;
  timezone: string;
  language: Language;
  theme: Theme;
  weekStart: WeekStart;
  weeklyVolumeGoalMinutes?: number;
  streakGraceDays: number;
  weeklyDigestEnabled: boolean;
  notificationsEnabled: boolean;
  trainingReminders: TrainingReminder[];
  achievementNotificationsEnabled: boolean;
}

export const trainingReminderSchema = z.object({
  id: z.string().optional(),
  weekday: z.number().int().min(0).max(6),
  time: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Horário deve estar no formato HH:mm'),
  sportKey: z.string().optional(),
  enabled: z.boolean().default(true),
});

export const updateSettingsSchema = z.object({
  distanceUnit: z.enum(['km', 'mi']).optional(),
  weightUnit: z.enum(['kg', 'lb']).optional(),
  timeFormat: z.enum(['24h', '12h']).optional(),
  timezone: z.string().optional(),
  language: z.enum(['pt-BR', 'en-US']).optional(),
  theme: z.enum(['dark', 'light', 'system']).optional(),
  weekStart: z.enum(['monday', 'sunday']).optional(),
  weeklyVolumeGoalMinutes: z.number().int().positive().optional().nullable(),
  streakGraceDays: z.number().int().min(0).max(3).optional(),
  weeklyDigestEnabled: z.boolean().optional(),
  notificationsEnabled: z.boolean().optional(),
  achievementNotificationsEnabled: z.boolean().optional(),
  trainingReminders: z.array(trainingReminderSchema).optional(),
});

export const createCustomSportSchema = z.object({
  displayName: z.string().min(2, 'Nome do esporte deve ter no mínimo 2 caracteres').max(50),
  domain: z.enum(ATHLETIC_DOMAINS).optional(),
  icon: z.string().default('Activity'),
  color: z
    .string()
    .regex(/^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/, 'Cor deve ser hexadecimal válido')
    .default('#D4F684'),
  metricsConfig: z
    .array(
      z.object({
        metricKey: z.string(),
        label: z.string(),
        visible: z.boolean(),
        order: z.number(),
        isDefault: z.boolean(),
        isMandatory: z.boolean().optional(),
      })
    )
    .optional(),
});

export const updateSportMetricsSchema = z.object({
  isActive: z.boolean().optional(),
  domain: z.enum(ATHLETIC_DOMAINS).optional(),
  defaultGearId: z.string().nullable().optional(),
  metricsConfig: z
    .array(
      z.object({
        metricKey: z.string(),
        label: z.string(),
        visible: z.boolean(),
        order: z.number(),
        isDefault: z.boolean(),
        isMandatory: z.boolean().optional(),
      })
    )
    .optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(6, 'Senha atual é obrigatória'),
    newPassword: z.string().min(6, 'Nova senha deve ter no mínimo 6 caracteres'),
    confirmPassword: z.string().min(6, 'Confirmação de senha é obrigatória'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Nova senha e confirmação não conferem',
    path: ['confirmPassword'],
  });

export const deleteAccountSchema = z.object({
  confirmation: z.literal('EXCLUIR', {
    errorMap: () => ({ message: 'Digite EXCLUIR para confirmar a exclusão' }),
  }),
});

const safeAvatarUrlSchema = z
  .string()
  .max(2048)
  .refine(
    (val) => val === '' || /^https?:\/\//i.test(val) || /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(val),
    'URL de avatar inválida'
  );

const backupSettingsSchema = z
  .object({
    distanceUnit: z.enum(['km', 'mi']).optional(),
    weightUnit: z.enum(['kg', 'lb']).optional(),
    timeFormat: z.enum(['24h', '12h']).optional(),
    timezone: z.string().max(64).optional(),
    language: z.enum(['pt-BR', 'en-US']).optional(),
    theme: z.enum(['dark', 'light', 'system']).optional(),
    weekStart: z.enum(['monday', 'sunday']).optional(),
    weeklyVolumeGoalMinutes: z.number().min(0).max(10080).optional(),
    streakGraceDays: z.number().int().min(0).max(3).optional(),
    weeklyDigestEnabled: z.boolean().optional(),
    notificationsEnabled: z.boolean().optional(),
    trainingReminders: z
      .array(
        z.object({
          id: z.string().min(1).max(64),
          weekday: z.number().int().min(0).max(6),
          time: z.string().max(10),
          sportKey: z.string().max(40).optional(),
          enabled: z.boolean().optional(),
        })
      )
      .max(50)
      .optional(),
    achievementNotificationsEnabled: z.boolean().optional(),
  })
  .strip();

const backupProfileSchema = z
  .object({
    name: z.string().min(1).max(120).optional(),
    bio: z.string().max(500).optional(),
    currentWeightKg: z.number().min(20).max(350).optional(),
    heightCm: z.number().min(100).max(250).optional(),
    biologicalSex: z.enum(['male', 'female']).optional(),
    birthDate: z.string().max(32).optional(),
    avatarUrl: safeAvatarUrlSchema.optional(),
    unitSystem: z.enum(['metric', 'imperial']).optional(),
    timezone: z.string().max(64).optional(),
    firstDayOfWeek: z.union([z.literal(0), z.literal(1)]).optional(),
    theme: z.enum(['dark', 'light', 'system']).optional(),
    weeklySessionGoal: z.number().int().min(0).max(30).optional(),
    streakEnabled: z.boolean().optional(),
    aiInsightsEnabled: z.boolean().optional(),
    activeSports: z.array(z.string().max(40)).max(30).optional(),
  })
  .strip();

export const importBackupSchema = z.object({
  mode: z.enum(['merge', 'replace']).default('merge'),
  data: z.object({
    sessions: z.array(z.record(z.any())).max(5000).optional().nullable(),
    goals: z.array(z.record(z.any())).max(500).optional().nullable(),
    shoes: z.array(z.record(z.any())).max(200).optional().nullable(),
    physiqueAssessments: z.array(z.record(z.any())).max(200).optional().nullable(),
    settings: backupSettingsSchema.optional().nullable(),
    profile: backupProfileSchema.optional().nullable(),
    userSports: z.array(z.record(z.any())).max(50).optional().nullable(),
    weeklySchedule: z.record(z.any()).optional().nullable(),
    dailyReadiness: z.array(z.record(z.any())).max(2000).optional().nullable(),
    strengthRoutines: z.array(z.record(z.any())).max(200).optional().nullable(),
    strengthSessions: z.array(z.record(z.any())).max(5000).optional().nullable(),
    injuries: z.array(z.record(z.any())).max(200).optional().nullable(),
  }),
});

export const createGoalSchema = z.object({
  title: z.string().min(1, 'Título é obrigatório').max(120, 'Título deve ter no máximo 120 caracteres').optional(),
  scope: z.enum(GOAL_SCOPES).default('sport'),
  sportKey: z.enum(SPORT_KEYS).optional().nullable(),
  metricType: z.enum(GOAL_METRIC_TYPES).optional(),
  type: z.enum(GOAL_TYPES).optional(),
  direction: z.enum(GOAL_DIRECTIONS).default('increase'),
  targetValue: z.number().positive('Valor alvo deve ser positivo'),
  startValue: z.number().optional().nullable(),
  unit: z.string().optional(),
  period: z.enum(GOAL_PERIODS).optional().default('weekly'),
  startDate: z.string().or(z.date()).optional(),
  deadline: z.string().or(z.date()).optional().nullable(),
  notes: z.string().max(500, 'Notas devem ter no máximo 500 caracteres').optional().nullable(),
  clientUuid: z.string().optional(),
});

export const updateGoalSchema = z.object({
  title: z.string().min(1).max(120).optional(),
  targetValue: z.number().positive().optional(),
  deadline: z.string().or(z.date()).optional().nullable(),
  status: z.enum(GOAL_STATUSES).optional(),
  notes: z.string().max(500).optional().nullable(),
  celebrationShown: z.boolean().optional(),
});

// ==========================================
// MÓDULO DE CRONOGRAMA SEMANAL (WEEKLY SCHEDULE)
// ==========================================

export interface WeeklyScheduleWorkoutItem {
  id: string;
  sportKey: SportKey;
  title?: string;
  routineId?: string;
  routineName?: string;
  targetDurationMinutes?: number;
  plannedTime?: string; // HH:mm
  notes?: string;
  volumeMultiplier?: number;
  targetRpe?: number;
}

export interface WeeklyScheduleDayPlan {
  weekday: number; // 0 = Segunda-feira, 1 = Terça-feira, ..., 5 = Sábado, 6 = Domingo
  isRestDay: boolean;
  workouts: WeeklyScheduleWorkoutItem[];
}

export interface WeeklyScheduleDTO extends BaseEntity {
  userId: string;
  days: WeeklyScheduleDayPlan[];
}

export const weeklyScheduleWorkoutItemSchema = z.object({
  id: z.string().optional(),
  sportKey: z.enum(SPORT_KEYS),
  title: z.string().max(100).optional(),
  routineId: z.string().optional(),
  routineName: z.string().max(100).optional(),
  targetDurationMinutes: z.number().int().min(5).max(600).optional(),
  plannedTime: z.string().max(10).optional(),
  notes: z.string().max(300).optional(),
  volumeMultiplier: z.number().min(0.1).max(1).optional(),
  targetRpe: z.number().min(1).max(10).optional(),
});

export const updateWeeklyScheduleDaySchema = z.object({
  weekday: z.number().int().min(0).max(6),
  isRestDay: z.boolean().default(false),
  workouts: z.array(weeklyScheduleWorkoutItemSchema).default([]),
});
export type UpdateWeeklyScheduleDayInput = z.infer<typeof updateWeeklyScheduleDaySchema>;

export const updateWeeklyScheduleSchema = z.object({
  days: z.array(updateWeeklyScheduleDaySchema).min(1).max(7),
});
export type UpdateWeeklyScheduleInput = z.infer<typeof updateWeeklyScheduleSchema>;

// ==========================================
// GERADOR DE CRONOGRAMA SEMANAL COM IA
// ==========================================

export const aiScheduleActivityPreferenceSchema = z.object({
  sportKey: z.enum(SPORT_KEYS),
  sessionsPerWeek: z.number().int().min(1).max(14),
  fixedWeekdays: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  targetDurationMinutes: z.number().int().min(10).max(360).optional(),
  plannedTime: z.string().max(10).optional(),
});
export type AIScheduleActivityPreference = z.infer<typeof aiScheduleActivityPreferenceSchema>;

export const generateAIScheduleSchema = z.object({
  activities: z
    .array(aiScheduleActivityPreferenceSchema)
    .min(1, 'Selecione pelo menos uma atividade para a semana')
    .max(12),
  restWeekdays: z.array(z.number().int().min(0).max(6)).max(6).default([]),
  allowDoubleSessions: z.boolean().default(true),
  notes: z.string().max(300).optional(),
});
export type GenerateAIScheduleInput = z.infer<typeof generateAIScheduleSchema>;

export interface GeneratedWeeklyScheduleDTO {
  rationale: string;
  modelUsed?: string;
  days: WeeklyScheduleDayPlan[];
}

// ==========================================
// MÓDULO DE CHECK-IN DIÁRIO DE PRONTIDÃO (DAILY READINESS)
// ==========================================

export const READINESS_STATUSES = ['prime', 'ready', 'moderate', 'recover'] as const;
export type ReadinessStatus = (typeof READINESS_STATUSES)[number];
export const TRAINING_RECOMMENDATION_STATUSES = ['optimal', 'moderate', 'recovery'] as const;
export type TrainingRecommendationStatus = (typeof TRAINING_RECOMMENDATION_STATUSES)[number];

export interface TrainingRecommendation {
  status: TrainingRecommendationStatus;
  volumeMultiplier: number;
  advice: string;
}

export interface DailyReadinessDTO extends BaseEntity {
  userId: string;
  dateKey: string; // YYYY-MM-DD
  sleepQuality: number; // 1 a 5 (1 = Ruim, 5 = Excelente)
  sleepHours?: number;
  muscleRecovery: number; // 1 a 5 (1 = Muita dor/DOMS, 5 = 100% recuperado)
  energyLevel: number; // 1 a 5 (1 = Exausto, 5 = Energia máxima)
  focusLevel: number; // 1 a 5 (1 = Alto estresse, 5 = Focado/Calmo)
  bodyWeightKg?: number;
  weightKg?: number;
  soreRegions?: string[];
  readinessScore: number; // 0 a 100
  readinessStatus: ReadinessStatus;
  recommendation: string;
  trainingRecommendation?: TrainingRecommendation;
  notes?: string;
}

export interface DailyReadinessOverviewDTO {
  today: DailyReadinessDTO | null;
  history: DailyReadinessDTO[];
}

export const upsertDailyReadinessSchema = z.object({
  dateKey: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD')
    .optional(),
  sleepQuality: z.number().int().min(1).max(5),
  sleepHours: z.number().min(0).max(24).optional(),
  muscleRecovery: z.number().int().min(1).max(5),
  energyLevel: z.number().int().min(1).max(5),
  focusLevel: z.number().int().min(1).max(5).default(3),
  bodyWeightKg: z.number().positive().max(350).optional(),
  weightKg: z.number().positive().max(350).optional(),
  soreRegions: z.array(z.string().min(1).max(40)).max(20).optional(),
  notes: z.string().max(300).optional(),
});
export type UpsertDailyReadinessInput = z.infer<typeof upsertDailyReadinessSchema>;

export * from './metrics/session-metrics.builder.js';
