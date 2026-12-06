import { z } from 'zod';
import { BIOLOGICAL_SEX_VALUES } from '../physique/physique.schemas.js';
import { INJURY_CATEGORIES, INJURY_REGIONS, INJURY_SIDES } from '../injuries/injury.types.js';
import { ATHLETIC_DOMAINS } from '../ranking/domains.catalog.js';

const ONBOARDING_SPORT_KEYS = [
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

export const PRIMARY_GOALS = [
  'hypertrophy',
  'performance_endurance',
  'definition_recomp',
  'hybrid_athlete',
  'health_consistency',
] as const;
export type PrimaryAthleteGoal = (typeof PRIMARY_GOALS)[number];

export const PRIMARY_GOAL_LABELS: Record<
  PrimaryAthleteGoal,
  { label: string; subtitle: string }
> = {
  hypertrophy: {
    label: 'Hipertrofia & Força',
    subtitle: 'Ganho de massa muscular, progressão de cargas e densidade',
  },
  performance_endurance: {
    label: 'Performance & Fôlego',
    subtitle: 'Pace mais rápido, maior VO2 e resistência nos rounds/jogos',
  },
  definition_recomp: {
    label: 'Definição / Recomposição',
    subtitle: 'Reduzir percentual de gordura preservando massa magra e potência',
  },
  hybrid_athlete: {
    label: 'Atleta Híbrido',
    subtitle: 'Evoluir força e condicionamento multiesportivo em equilíbrio',
  },
  health_consistency: {
    label: 'Saúde & Constância',
    subtitle: 'Criar hábito sólido semanal com energia e longevidade articular',
  },
};

export const SPORT_EXPERIENCE_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export type SportExperienceLevel = (typeof SPORT_EXPERIENCE_LEVELS)[number];

export const SPORT_EXPERIENCE_LABELS: Record<SportExperienceLevel, string> = {
  beginner: 'Iniciante',
  intermediate: 'Intermediário',
  advanced: 'Avançado',
};

export const onboardingInitialInjurySchema = z.object({
  region: z.enum(INJURY_REGIONS),
  side: z.enum(INJURY_SIDES).default('center'),
  severity: z.number().int().min(1).max(10),
  category: z.enum(INJURY_CATEGORIES).default('joint_discomfort'),
  notes: z.string().max(240).optional(),
});

export type OnboardingInitialInjuryInput = z.infer<typeof onboardingInitialInjurySchema>;

export const completeOnboardingPayloadSchema = z.object({
  name: z.string().trim().min(2, 'Nome é obrigatório').max(100),
  activeSports: z
    .array(z.enum(ONBOARDING_SPORT_KEYS))
    .min(1, 'Selecione pelo menos 1 esporte'),
  primarySportKey: z.enum(ONBOARDING_SPORT_KEYS).optional(),
  weeklySessionGoal: z.number().int().min(1).max(30).default(4),
  unitSystem: z.enum(['metric', 'imperial']).default('metric'),
  heightCm: z.number().min(100, 'Altura mínima é 100 cm').max(250, 'Altura máxima é 250 cm').optional(),
  currentWeightKg: z.number().min(20, 'Peso mínimo é 20 kg').max(350, 'Peso máximo é 350 kg').optional(),
  biologicalSex: z.enum(BIOLOGICAL_SEX_VALUES).optional(),
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data de nascimento inválida (YYYY-MM-DD)')
    .optional(),
  primaryGoal: z.enum(PRIMARY_GOALS).optional(),
  sportExperienceLevels: z
    .record(z.enum(ONBOARDING_SPORT_KEYS), z.enum(SPORT_EXPERIENCE_LEVELS))
    .optional(),
  convergenceFocusDomains: z.array(z.enum(ATHLETIC_DOMAINS)).max(2).optional(),
  initialInjuries: z.array(onboardingInitialInjurySchema).max(6).optional(),
});

export type CompleteOnboardingPayload = z.infer<typeof completeOnboardingPayloadSchema>;
