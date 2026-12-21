import type {
  ExerciseEntryRole,
  LoadUnit,
  StimulusGoal,
  StrengthSetType,
} from './strength.enums.js';
import type { StrengthRoutineExerciseTemplate } from './strength.types.js';

export const ROUTINE_SPLIT_TYPES = [
  'abc',
  'abcd',
  'abcde',
  'upper_lower',
  'ppl',
  'full_body',
  'custom',
] as const;
export type RoutineSplitType = (typeof ROUTINE_SPLIT_TYPES)[number];

export const ROUTINE_GOALS = [
  'hypertrophy',
  'strength',
  'hybrid',
  'conditioning',
  'recomp',
] as const;
export type RoutineGoal = (typeof ROUTINE_GOALS)[number];

export const ROUTINE_SPLIT_LABELS: Record<RoutineSplitType, string> = {
  abc: 'ABC',
  abcd: 'ABCD',
  abcde: 'ABCDE',
  upper_lower: 'Upper / Lower',
  ppl: 'Push / Pull / Legs',
  full_body: 'Full Body',
  custom: 'Livre',
};

export const ROUTINE_GOAL_LABELS: Record<RoutineGoal, string> = {
  hypertrophy: 'Hipertrofia',
  strength: 'Força',
  hybrid: 'Híbrido',
  conditioning: 'Condicionamento',
  recomp: 'Recomposição',
};

export const SPLIT_DEFAULT_TEMPLATES: Record<
  RoutineSplitType,
  Array<{ code: string; name: string }>
> = {
  abc: [
    { code: 'A', name: 'Treino A' },
    { code: 'B', name: 'Treino B' },
    { code: 'C', name: 'Treino C' },
  ],
  abcd: [
    { code: 'A', name: 'Treino A' },
    { code: 'B', name: 'Treino B' },
    { code: 'C', name: 'Treino C' },
    { code: 'D', name: 'Treino D' },
  ],
  abcde: [
    { code: 'A', name: 'Treino A' },
    { code: 'B', name: 'Treino B' },
    { code: 'C', name: 'Treino C' },
    { code: 'D', name: 'Treino D' },
    { code: 'E', name: 'Treino E' },
  ],
  upper_lower: [
    { code: 'UP1', name: 'Upper A' },
    { code: 'LL1', name: 'Lower A' },
    { code: 'UP2', name: 'Upper B' },
    { code: 'LL2', name: 'Lower B' },
  ],
  ppl: [
    { code: 'P', name: 'Push (Empurrar)' },
    { code: 'L', name: 'Pull (Puxar)' },
    { code: 'LG', name: 'Legs (Pernas)' },
  ],
  full_body: [
    { code: 'FB1', name: 'Full Body A' },
    { code: 'FB2', name: 'Full Body B' },
    { code: 'FB3', name: 'Full Body C' },
  ],
  custom: [{ code: 'A', name: 'Treino A' }],
};

export type TemplateSetPlan = {
  setNumber: number;
  type: StrengthSetType;
  reps?: number;
  targetRepsMin?: number;
  targetRepsMax?: number;
  load?: number;
  loadUnit: LoadUnit;
  targetRpe?: number | null;
  restSeconds?: number;
};

export type TemplateExerciseItem = StrengthRoutineExerciseTemplate & {
  defaultRestSeconds?: number;
  role?: ExerciseEntryRole;
  stimulusGoal?: StimulusGoal;
};

export type StrengthTemplateDTO = {
  id: string;
  userId: string;
  routinePlanId?: string | null;
  code?: string;
  name: string;
  description?: string;
  estimatedMinutes?: number;
  preferredWeekdays?: number[];
  exercises: TemplateExerciseItem[];
  lastUsedAt?: string;
  lastExecutedAt?: string | null;
  timesCompleted?: number;
  createdAt: string;
  updatedAt: string;
};

export type StrengthRoutinePlanDTO = {
  id: string;
  userId: string;
  name: string;
  description?: string;
  splitType: RoutineSplitType;
  goal?: RoutineGoal;
  isActive: boolean;
  archived: boolean;
  templateOrder: string[];
  lastCompletedTemplateId?: string | null;
  nextSuggestedTemplateId?: string | null;
  templates?: StrengthTemplateDTO[];
  createdAt: string;
  updatedAt: string;
};

export type RoutinePlansOverviewDTO = {
  activePlan: StrengthRoutinePlanDTO | null;
  plans: StrengthRoutinePlanDTO[];
  standaloneTemplates: StrengthTemplateDTO[];
};

export interface PlannedMuscleVolumeItem {
  muscleGroup: string;
  totalValidSets: number;
  primaryValidSets: number;
  stimulusValidSets: number;
}
