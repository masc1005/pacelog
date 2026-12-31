import type {
  LoadUnit,
  SetStatus,
  StrengthSetType,
  ActiveSessionStatus,
  StrengthSessionStatus,
  ExerciseEntryRole,
  StimulusGoal,
  StrengthRpeSource,
  ExerciseSubstitutionReason,
  ExerciseMovementPattern,
} from './strength.enums.js';
import type {
  ExerciseProgressionGuide,
  SessionBattleResultSummary,
  SessionBattleSnapshot,
} from './boss-strikes.types.js';

// ==========================================
// SÉRIE DE MUSCULAÇÃO
// ==========================================

export type StrengthSet = {
  id: string;
  setNumber: number;
  status: SetStatus;
  type: StrengthSetType;

  reps?: number;
  load?: number;
  loadUnit: LoadUnit;

  /** Duração total da série em segundos (para exercícios isométricos, etc.) */
  durationSeconds?: number;
  /** Tempo de descanso planejado em segundos */
  restSeconds?: number;
  /** Reps In Reserve */
  rir?: number;
  /** Rate of Perceived Exertion (1–10, Borg CR10) */
  rpe?: number;

  notes?: string;
  completedAt?: string;
};

// ==========================================
// EXERCÍCIO DENTRO DA SESSÃO
// ==========================================

export type ExerciseSubstitutionMeta = {
  exerciseKey: string;
  exerciseNameSnapshot: string;
  reason?: ExerciseSubstitutionReason;
};

export type StrengthExerciseEntry = {
  id: string;
  /** Chave estável do exercício na biblioteca */
  exerciseKey: string;
  /** Nome do exercício no momento em que foi adicionado à sessão */
  exerciseNameSnapshot: string;
  primaryMuscleGroup?: string;
  equipment?: string;
  order: number;
  /** Papel do exercício na sessão: foco principal ou estímulo complementar (padrão 'primary') */
  role?: ExerciseEntryRole;
  /** Tag opcional para enriquecer a Análise IA em exercícios de estímulo */
  stimulusGoal?: StimulusGoal;
  /** Metadado de rastreabilidade quando este exercício substituiu outro na sessão */
  substitutedFrom?: ExerciseSubstitutionMeta;
  notes?: string;
  sets: StrengthSet[];
};

export type ExerciseSubstituteLastPerformance = {
  load?: number;
  loadUnit?: LoadUnit;
  reps?: number;
  date?: string;
};

export type ExerciseSubstituteCandidateDTO = {
  exercise: {
    id?: string;
    key: string;
    name: string;
    primaryMuscleGroup: string;
    secondaryMuscleGroups?: string[];
    equipment: string;
    type: string;
  };
  matchTier: 'direct' | 'same_muscle';
  movementPattern: ExerciseMovementPattern | null;
  score: number;
  reasonLabel: string;
  lastPerformance?: ExerciseSubstituteLastPerformance | null;
  hasInjuryConflict?: boolean;
};

// ==========================================
// SESSÃO ATIVA (estado transitório)
// ==========================================

export type ActiveStrengthSession = {
  id: string;
  userId: string;
  sportKey: 'strength';
  status: ActiveSessionStatus;

  startedAt: string;
  /** Timestamp de quando a sessão foi pausada pela última vez */
  pausedAt?: string;
  /** Total de segundos acumulados em pausa */
  totalPausedSeconds: number;
  lastActivityAt: string;

  exercises: StrengthExerciseEntry[];
  /** Micro-metas determinísticas de Sobrecarga Progressiva (snapshot da sessão) */
  progressionGuides?: ExerciseProgressionGuide[];
  /** Snapshot do Modo Sombra + Boss Strikes (batalha ao vivo) */
  battleSnapshot?: SessionBattleSnapshot | null;
  notes?: string;
  templateId?: string;
  routinePlanId?: string;

  /**
   * Número monotônico de versão da sessão no cliente.
   * Incrementado a cada mutação para detecção de conflito.
   */
  clientVersion: number;
  rpe?: number;
  rpeSource?: StrengthRpeSource;
  createdAt: string;
  updatedAt: string;
};

// ==========================================
// SESSÃO CONCLUÍDA (estado persistido)
// ==========================================

export type CompletedStrengthSession = {
  id: string;
  userId: string;
  sportKey: 'strength';
  status: 'completed';

  startedAt: string;
  finishedAt: string;
  durationSeconds: number;
  totalPausedSeconds: number;

  exercises: StrengthExerciseEntry[];
  progressionGuides?: ExerciseProgressionGuide[];
  battleSnapshot?: SessionBattleSnapshot | null;
  battleResult?: SessionBattleResultSummary | null;
  totalSets: number;
  completedSets: number;
  totalReps: number;
  /** Volume total em kg (null para sessões sem carga numérica real) */
  totalVolumeKg?: number | null;
  /** Volume em kg apenas dos exercícios de foco principal */
  primaryVolumeKg?: number | null;
  /** Volume em kg apenas dos exercícios de estímulo complementar */
  stimulusVolumeKg?: number | null;
  /** Séries válidas (não-AQ/PR) concluídas no foco principal */
  primaryValidSets?: number;
  /** Séries válidas (não-AQ/PR) concluídas em estímulos complementares */
  stimulusValidSets?: number;
  /** Grupos musculares do foco principal (ignora estímulos, com fallback se 100% estímulo) */
  primaryMuscleGroups?: string[];
  /** 1RM estimado mais alto da sessão */
  estimatedOneRepMax?: number;
  rpe?: number;
  rpeSource?: StrengthRpeSource;
  sRPE?: number | null;

  notes?: string;
  templateId?: string;
  routinePlanId?: string;
  createdAt: string;
  updatedAt: string;
};

// ==========================================
// TIMER DE DESCANSO (estado local no cliente)
// ==========================================

export type RestTimer = {
  isRunning: boolean;
  /** Timestamp em que o timer foi iniciado (ISO 8601) */
  startedAt?: string;
  durationSeconds: number;
  remainingSeconds: number;
  exerciseId?: string;
  setId?: string;
};

// ==========================================
// ROTINAS / FICHAS DE TREINO (TEMPLATES)
// ==========================================

export type StrengthRoutineSetTemplate = {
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

export type StrengthRoutineExerciseTemplate = {
  exerciseKey: string;
  exerciseNameSnapshot: string;
  primaryMuscleGroup?: string;
  equipment?: string;
  order: number;
  role?: ExerciseEntryRole;
  stimulusGoal?: StimulusGoal;
  defaultRestSeconds?: number;
  notes?: string;
  sets: StrengthRoutineSetTemplate[];
};

export type StrengthRoutineDTO = {
  id: string;
  userId: string;
  routinePlanId?: string | null;
  code?: string;
  name: string;
  description?: string;
  estimatedMinutes?: number;
  preferredWeekdays?: number[];
  exercises: StrengthRoutineExerciseTemplate[];
  lastUsedAt?: string;
  lastExecutedAt?: string | null;
  timesCompleted?: number;
  createdAt: string;
  updatedAt: string;
};

export type StrengthRoutine = StrengthRoutineDTO;

// ==========================================
// IA PERSONAL TRAINER (GERADOR DE TREINO)
// ==========================================

export type StrengthWorkoutGoal = 'hypertrophy' | 'strength' | 'endurance' | 'full_body';

export type GeneratedStrengthWorkoutDTO = {
  name: string;
  description: string;
  rationale: string;
  exercises: StrengthRoutineExerciseTemplate[];
  modelUsed?: string;
};

// ==========================================
// TIPOS DE RESPOSTA DA API
// ==========================================

export interface StrengthSessionConflictError {
  code: 'STRENGTH_SESSION_VERSION_CONFLICT';
  message: string;
  serverVersion: number;
}
