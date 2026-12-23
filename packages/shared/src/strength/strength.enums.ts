export const LOAD_UNITS = ['kg', 'lb', 'bodyweight', 'assisted', 'none'] as const;
export type LoadUnit = (typeof LOAD_UNITS)[number];

export const SET_STATUSES = ['planned', 'completed', 'skipped'] as const;
export type SetStatus = (typeof SET_STATUSES)[number];

export const STRENGTH_SET_TYPES = ['working', 'warmup', 'prep', 'drop', 'failure', 'amrap'] as const;
export type StrengthSetType = (typeof STRENGTH_SET_TYPES)[number];

export const ACTIVE_SESSION_STATUSES = ['active', 'paused', 'finishing'] as const;
export type ActiveSessionStatus = (typeof ACTIVE_SESSION_STATUSES)[number];

export const STRENGTH_SESSION_STATUSES = [
  'planned',
  'active',
  'paused',
  'finishing',
  'completed',
  'cancelled',
  'abandoned',
] as const;
export type StrengthSessionStatus = (typeof STRENGTH_SESSION_STATUSES)[number];

export const EXERCISE_ENTRY_ROLES = ['primary', 'stimulus'] as const;
export const ExerciseEntryRole = {
  PRIMARY: 'primary',
  STIMULUS: 'stimulus',
} as const;
export type ExerciseEntryRole = (typeof EXERCISE_ENTRY_ROLES)[number];

export const STIMULUS_GOALS = ['weak_point', 'frequency', 'pump_finisher', 'rehab'] as const;
export type StimulusGoal = (typeof STIMULUS_GOALS)[number];

export const STRENGTH_RPE_SOURCES = ['valid_sets_avg', 'manual_fallback', 'none'] as const;
export type StrengthRpeSource = (typeof STRENGTH_RPE_SOURCES)[number];
