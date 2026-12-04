export const FITDANCE_CLASS_FORMATS = [
  'academy_class',
  'home_video',
  'masterclass_event',
  'choreography_practice',
] as const;

export type FitDanceClassFormat = (typeof FITDANCE_CLASS_FORMATS)[number];

export const FITDANCE_CHOREOGRAPHY_MASTERY_LEVELS = [1, 2, 3, 4, 5] as const;
export type FitDanceChoreographyMastery = (typeof FITDANCE_CHOREOGRAPHY_MASTERY_LEVELS)[number];

export const FITDANCE_INTENSITY_LEVELS = ['Leve', 'Moderada', 'Intensa'] as const;
export type FitDanceIntensityLabel = (typeof FITDANCE_INTENSITY_LEVELS)[number];

export const FITDANCE_CLASS_FORMAT_LABELS: Record<FitDanceClassFormat, string> = {
  academy_class: 'Aula na Academia',
  home_video: 'Vídeo em Casa',
  masterclass_event: 'Aulão / Evento',
  choreography_practice: 'Ensaio Técnico',
};

export const FITDANCE_MASTERY_LABELS: Record<FitDanceChoreographyMastery, string> = {
  1: 'Aprendendo os passos',
  2: 'Pegando o ritmo',
  3: 'Fluindo bem',
  4: 'Dominando',
  5: 'Cravou tudo',
};

export interface FitDanceMetrics {
  classFormat: FitDanceClassFormat;
  durationSeconds?: number;
  songsCount?: number;
  caloriesBurned?: number;
  avgHeartRate?: number;
  averageHeartRate?: number;
  maxHeartRate?: number;
  stepsCount?: number;
  choreographyMastery?: FitDanceChoreographyMastery;
  /** Derivada: caloriesBurned / durationMinutes */
  kcalPerMinute?: number;
  /** Derivada: durationMinutes / songsCount */
  avgMinutesPerSong?: number;
  /** Derivada: classificação combinada de avgHeartRate + RPE */
  intensityIndex?: FitDanceIntensityLabel;
  /** Tênis de treino/dança vinculado. null = nenhum. */
  gearId?: string | null;
  title?: string;
  notes?: string;
}
