export const RUNNING_SPLIT_TYPES = [
  'normal',
  'warmup',
  'interval',
  'recovery',
  'cooldown',
] as const;

export type RunningSplitType = (typeof RUNNING_SPLIT_TYPES)[number];

export const RUNNING_SPLIT_TYPE_LABELS: Record<RunningSplitType, string> = {
  normal: 'Normal',
  warmup: 'Aquecimento',
  interval: 'Tiro',
  recovery: 'Recuperação',
  cooldown: 'Desaquecimento',
};

export const RUNNING_SPLIT_TYPE_SHORT_LABELS: Record<RunningSplitType, string> = {
  normal: 'KM',
  warmup: 'AQUEC',
  interval: 'TIRO',
  recovery: 'RECUP',
  cooldown: 'DESAQ',
};

export interface RunningSplit {
  /** Número sequencial da parcial (1..100) */
  order: number;
  /** Distância da parcial em metros inteiros (50..50000) */
  distanceMeters: number;
  /** Tempo gasto na parcial em segundos inteiros (5..36000) */
  durationSeconds: number;
  /** Pace derivado automaticamente em segundos por km */
  paceSecondsPerKm: number;
  /** Tipo da parcial para diferenciar tiros de aquecimento/recuperação */
  splitType?: RunningSplitType;
  /** FC média da parcial em bpm (60..230) */
  avgHeartRate?: number;
  /** Ganho/perda de altimetria na parcial em metros (-500..2000) */
  elevationGainM?: number;
  /** Nota curta opcional (até 80 caracteres) */
  notes?: string;
}

export type RunningSplitStrategy = 'negative_split' | 'even_split' | 'positive_split';

export type PaceConsistencyLevel = 'high' | 'moderate' | 'variable';

export const RUNNING_SPLIT_STRATEGY_LABELS: Record<RunningSplitStrategy, string> = {
  negative_split: 'Negative Split',
  even_split: 'Even Split',
  positive_split: 'Positive Split',
};

export const PACE_CONSISTENCY_LABELS: Record<PaceConsistencyLevel, string> = {
  high: 'Alta constância',
  moderate: 'Moderada',
  variable: 'Oscilação alta',
};

export interface RunningSplitsReconciliation {
  splitsDistanceMeters: number;
  splitsDurationSeconds: number;
  splitsAvgPaceSecondsPerKm: number;
  sessionDistanceMeters: number | null;
  sessionDurationSeconds: number | null;
  /** Diferença em metros (soma das parciais - distância da sessão) */
  distanceDiffMeters: number | null;
  /** Diferença em segundos (soma das parciais - duração da sessão) */
  durationDiffSeconds: number | null;
  hasDistanceMismatch: boolean;
  hasDurationMismatch: boolean;
  isReconciled: boolean;
}

export interface RunningSplitsSummary {
  totalSplits: number;
  activeSplitsCount: number;
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  avgPaceSecondsPerKm: number;
  activeAvgPaceSecondsPerKm: number | null;
  splitStrategy: RunningSplitStrategy | null;
  firstHalfPaceSecondsPerKm: number | null;
  secondHalfPaceSecondsPerKm: number | null;
  /** Diferença em s/km (2ª metade - 1ª metade; negativo = 2ª metade mais rápida) */
  splitDeltaSecondsPerKm: number | null;
  /** Verdadeiro quando a desaceleração na 2ª metade ultrapassa +15 s/km */
  isSeverePositiveSplit: boolean;
  /** Melhor parcial válida (ativa e com distanceMeters >= 300m) */
  fastestSplit: RunningSplit | null;
  /** Pior parcial válida (ativa e com distanceMeters >= 300m) */
  slowestSplit: RunningSplit | null;
  /** Desvio padrão dos paces das parciais válidas (>= 300m) em s/km */
  paceStdDevSeconds: number | null;
  consistencyLevel: PaceConsistencyLevel | null;
  reconciliation: RunningSplitsReconciliation;
}

export interface ParseSplitsBatchResult {
  splits: RunningSplit[];
  invalidTokens: string[];
}
