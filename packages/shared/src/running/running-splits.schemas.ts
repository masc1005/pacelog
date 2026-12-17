import { z } from 'zod';
import {
  MAX_RUNNING_SPLITS_COUNT,
  MAX_SPLIT_DISTANCE_METERS,
  MAX_SPLIT_DURATION_SECONDS,
  MIN_SPLIT_DISTANCE_METERS,
  MIN_SPLIT_DURATION_SECONDS,
  calculateSplitPaceSecondsPerKm,
} from './running-splits.metrics.js';
import { RUNNING_SPLIT_TYPES, type RunningSplit } from './running-splits.types.js';

export const runningSplitTypeSchema = z.enum(RUNNING_SPLIT_TYPES);

/**
 * Schema Zod canônico de cada parcial de corrida (RunningSplit).
 * Armazena distanceMeters e durationSeconds como inteiros e deriva paceSecondsPerKm.
 */
export const RunningSplitSchema = z
  .object({
    order: z
      .number()
      .int('Ordem da parcial deve ser um número inteiro')
      .min(1, 'Ordem mínima da parcial é 1')
      .max(MAX_RUNNING_SPLITS_COUNT, `Máximo de ${MAX_RUNNING_SPLITS_COUNT} parciais`),
    distanceMeters: z
      .number()
      .int('Distância da parcial deve ser em metros inteiros')
      .min(MIN_SPLIT_DISTANCE_METERS, `Distância mínima da parcial é ${MIN_SPLIT_DISTANCE_METERS}m`)
      .max(MAX_SPLIT_DISTANCE_METERS, `Distância máxima da parcial é ${MAX_SPLIT_DISTANCE_METERS}m`),
    durationSeconds: z
      .number()
      .int('Duração da parcial deve ser em segundos inteiros')
      .min(MIN_SPLIT_DURATION_SECONDS, `Duração mínima da parcial é ${MIN_SPLIT_DURATION_SECONDS}s`)
      .max(MAX_SPLIT_DURATION_SECONDS, `Duração máxima da parcial é ${MAX_SPLIT_DURATION_SECONDS}s`),
    paceSecondsPerKm: z.number().positive().optional(),
    splitType: runningSplitTypeSchema.optional().default('normal'),
    avgHeartRate: z
      .number()
      .int('FC média deve ser um número inteiro')
      .min(60, 'FC média mínima da parcial é 60 bpm')
      .max(230, 'FC média máxima da parcial é 230 bpm')
      .optional(),
    elevationGainM: z
      .number()
      .min(-500, 'Altimetria mínima da parcial é -500 m')
      .max(2000, 'Altimetria máxima da parcial é 2000 m')
      .optional(),
    notes: z
      .string()
      .trim()
      .max(80, 'Nota da parcial deve ter até 80 caracteres')
      .optional(),
  })
  .transform((split): RunningSplit => {
    const trimmedNotes = split.notes?.trim() ?? '';
    return {
      order: split.order,
      distanceMeters: split.distanceMeters,
      durationSeconds: split.durationSeconds,
      paceSecondsPerKm: calculateSplitPaceSecondsPerKm(
        split.distanceMeters,
        split.durationSeconds
      ),
      splitType: split.splitType ?? 'normal',
      ...(split.avgHeartRate !== undefined ? { avgHeartRate: split.avgHeartRate } : {}),
      ...(split.elevationGainM !== undefined
        ? { elevationGainM: Math.round(split.elevationGainM) }
        : {}),
      ...(trimmedNotes ? { notes: trimmedNotes } : {}),
    };
  });

/**
 * Converte transparentemente parciais legadas SplitMarker ({ km, splitTimeSeconds, elevationMeters })
 * para o formato RunningSplit antes da validação, preservando 100% de retrocompatibilidade.
 */
function upgradeLegacySplitIfNeeded(raw: unknown, index: number): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const obj = raw as Record<string, unknown>;
  if (
    obj.distanceMeters === undefined &&
    typeof obj.km === 'number' &&
    typeof obj.splitTimeSeconds === 'number'
  ) {
    return {
      order: typeof obj.order === 'number' ? obj.order : index + 1,
      distanceMeters: Math.round(obj.km * 1000),
      durationSeconds: Math.round(obj.splitTimeSeconds),
      paceSecondsPerKm: obj.paceSecondsPerKm,
      splitType: 'normal',
      ...(typeof obj.elevationMeters === 'number'
        ? { elevationGainM: Math.round(obj.elevationMeters) }
        : {}),
    };
  }
  return raw;
}

export const RunningSplitsArraySchema = z.preprocess(
  (val) => {
    if (!Array.isArray(val)) return val;
    return val.map((item, idx) => upgradeLegacySplitIfNeeded(item, idx));
  },
  z
    .array(RunningSplitSchema)
    .max(
      MAX_RUNNING_SPLITS_COUNT,
      `Uma sessão pode ter no máximo ${MAX_RUNNING_SPLITS_COUNT} parciais`
    )
    .transform((splits): RunningSplit[] =>
      splits.map((split, index) => ({
        ...split,
        order: index + 1,
      }))
    )
);

export type RunningSplitInput = z.input<typeof RunningSplitSchema>;
