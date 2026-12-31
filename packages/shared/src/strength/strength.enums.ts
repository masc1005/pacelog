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

export const EXERCISE_SUBSTITUTION_REASONS = [
  'equipment_busy',
  'equipment_unavailable',
  'discomfort',
  'preference',
  'other',
] as const;
export type ExerciseSubstitutionReason = (typeof EXERCISE_SUBSTITUTION_REASONS)[number];

export const EXERCISE_MOVEMENT_PATTERNS = [
  'horizontal_press_flat',
  'horizontal_press_incline',
  'horizontal_press_decline',
  'chest_fly',
  'vertical_pull',
  'horizontal_row',
  'lat_pullover',
  'traps_shrug',
  'lower_back_extension',
  'vertical_press',
  'lateral_raise',
  'front_raise',
  'rear_delt',
  'upright_row',
  'biceps_curl',
  'biceps_hammer',
  'biceps_preacher',
  'forearm',
  'triceps_pushdown',
  'triceps_extension_lying',
  'triceps_overhead',
  'triceps_kickback',
  'triceps_compound',
  'quad_squat',
  'quad_lunge',
  'quad_leg_press',
  'quad_extension',
  'hip_adduction',
  'hamstring_curl',
  'hip_hinge',
  'glute_thrust',
  'glute_abduction',
  'glute_isolation',
  'calf_standing',
  'calf_seated',
  'ab_flexion_upper',
  'ab_flexion_lower',
  'ab_isometric',
  'ab_rotation',
  'full_body_conditioning',
] as const;
export type ExerciseMovementPattern = (typeof EXERCISE_MOVEMENT_PATTERNS)[number];
