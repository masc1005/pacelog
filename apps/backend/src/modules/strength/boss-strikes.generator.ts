import type { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  BOSS_STRIKE_CONDITION_TYPES,
  GeneratedBossStrikesAIResponseSchema,
  type BossStrike,
  type BossStrikeConditionType,
  type BossStrikeMode,
  type ExerciseProgressionGuide,
  type SessionBattleSnapshot,
} from '@pacelog/shared';
import { env } from '../../config/env.js';
import {
  DEFAULT_GEMINI_PRIMARY_MODEL,
  generateGeminiWithFallback,
  getSharedGeminiClient,
} from '../../config/gemini.js';
import { HttpError } from '../../utils/httpError.js';
import { logger } from '../../utils/logger.js';
import { ActiveStrengthSessionModel } from './strength-session.model.js';

const inflightBySessionId = new Map<string, Promise<SessionBattleSnapshot>>();

export interface EligibleStrikeExercise {
  exerciseEntryId: string;
  exerciseKey: string;
  exerciseName: string;
  guide: ExerciseProgressionGuide;
  bounds: {
    minWeightKg: number;
    maxWeightKg: number;
    minReps: number;
    maxReps: number;
    minVolumeKg: number;
    maxVolumeKg: number;
  };
}

function toPlainObject<T>(value: T): T {
  if (value && typeof (value as any).toObject === 'function') {
    return (value as any).toObject({ depopulate: true, virtuals: false }) as T;
  }
  return value;
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function roundToHalf(val: number): number {
  return Math.round(val * 2) / 2;
}

function sanitizeNonMedicalCopy(text: string, maxLen: number): string {
  const cleaned = text
    .replace(
      /\b(risco de les[aã]o|zona de perigo|overtraining|diagn[oó]stico|prescri[cç][aã]o cl[ií]nica)\b/gi,
      'ajuste de carga'
    )
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, maxLen);
}

function parseJsonResponseText(rawText: string): unknown {
  const trimmed = rawText.trim();
  if (!trimmed) throw new Error('Empty Gemini response');
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

const BOSS_STRIKES_RESPONSE_JSON_SCHEMA = {
  type: 'object',
  required: ['strikes'],
  properties: {
    strikes: {
      type: 'array',
      minItems: 1,
      maxItems: 4,
      items: {
        type: 'object',
        required: ['exerciseEntryId', 'conditionType', 'title', 'taunt'],
        properties: {
          exerciseEntryId: { type: 'string' },
          conditionType: {
            type: 'string',
            enum: [...BOSS_STRIKE_CONDITION_TYPES],
          },
          title: { type: 'string' },
          taunt: { type: 'string' },
          targetWeightKg: { type: 'number', nullable: true },
          targetReps: { type: 'integer', nullable: true },
          maxRpe: { type: 'number', nullable: true },
          targetVolumeKg: { type: 'number', nullable: true },
          damagePct: { type: 'number' },
          bonusXp: { type: 'integer' },
        },
      },
    },
  },
};

export function selectEligibleStrikeExercises(
  exercises: readonly any[],
  guides: readonly ExerciseProgressionGuide[]
): EligibleStrikeExercise[] {
  const guideById = new Map<string, ExerciseProgressionGuide>();
  const guideByKey = new Map<string, ExerciseProgressionGuide>();
  for (const g of guides) {
    const plain = toPlainObject(g);
    guideById.set(plain.exerciseId, plain);
    if (plain.exerciseKey) guideByKey.set(plain.exerciseKey, plain);
  }

  const eligible: EligibleStrikeExercise[] = [];
  for (const rawEx of exercises) {
    const ex = toPlainObject(rawEx);
    // Nunca gera Boss Strikes para exercícios de estímulo
    if (ex.role === 'stimulus') continue;

    const guide = guideById.get(ex.id) ?? guideByKey.get(ex.exerciseKey);
    if (!guide) continue;

    // Exclui exercícios sem histórico (baseline) ou com proteção de região sensível (severity >= 4)
    if (guide.action === 'establish_baseline' || guide.blockedByInjury) continue;
    if (guide.lastBestWeightKg == null || guide.lastBestWeightKg <= 0) continue;

    const minWeightKg = roundToHalf(guide.lastBestWeightKg);
    const maxWeightKg = roundToHalf(
      Math.max(minWeightKg, guide.safeMaxWeightKg ?? guide.suggestedWeightKg ?? minWeightKg)
    );
    const baseReps = Math.max(1, Math.round(guide.lastAvgReps ?? guide.suggestedRepsMin ?? 8));
    const minReps = Math.max(1, Math.min(baseReps, guide.suggestedRepsMin ?? Math.max(4, baseReps - 2)));
    const maxReps = Math.max(
      minReps,
      Math.min(30, guide.safeMaxReps ?? Math.max(baseReps + 2, guide.suggestedRepsMax ?? baseReps + 2))
    );
    const lastVol = Math.max(1, Math.round(guide.lastValidVolumeKg || minWeightKg * baseReps * 3));
    const minVolumeKg = Math.max(1, Math.round(lastVol * 0.98));
    const maxVolumeKg = Math.max(minVolumeKg, Math.round(guide.safeTargetVolumeKg ?? lastVol * 1.08));

    eligible.push({
      exerciseEntryId: ex.id,
      exerciseKey: ex.exerciseKey,
      exerciseName: ex.exerciseNameSnapshot,
      guide,
      bounds: {
        minWeightKg,
        maxWeightKg,
        minReps,
        maxReps,
        minVolumeKg,
        maxVolumeKg,
      },
    });
  }

  return eligible;
}

function clampSingleStrike(params: {
  raw: {
    exerciseEntryId: string;
    conditionType: BossStrikeConditionType;
    title: string;
    taunt: string;
    targetWeightKg?: number | null;
    targetReps?: number | null;
    maxRpe?: number | null;
    targetVolumeKg?: number | null;
    damagePct?: number;
    bonusXp?: number;
  };
  eligible: EligibleStrikeExercise;
  mode: BossStrikeMode;
  index: number;
}): BossStrike {
  const { raw, eligible, mode, index } = params;
  const { bounds, guide } = eligible;

  const damagePct =
    mode === 'direct'
      ? Math.round(clamp(raw.damagePct ?? 8, 5, 10))
      : mode === 'flank'
        ? Math.round(clamp(raw.damagePct ?? 4, 3, 5))
        : 0;

  const bonusXp = mode === 'xp_shadow' ? Math.round(clamp(raw.bonusXp ?? 12, 10, 15)) : 0;

  let targetWeightKg: number | null = null;
  let targetReps: number | null = null;
  let maxRpe: number | null = null;
  let targetVolumeKg: number | null = null;

  if (raw.conditionType === 'EXERCISE_VOLUME_TARGET') {
    const defaultVol = Math.round((bounds.minVolumeKg + bounds.maxVolumeKg) / 2);
    targetVolumeKg = Math.round(clamp(raw.targetVolumeKg ?? defaultVol, bounds.minVolumeKg, bounds.maxVolumeKg));
  } else if (raw.conditionType === 'SET_REP_BREAKTHROUGH') {
    targetWeightKg = roundToHalf(
      clamp(raw.targetWeightKg ?? bounds.minWeightKg, bounds.minWeightKg, bounds.minWeightKg)
    );
    const defaultReps = Math.min(
      bounds.maxReps,
      Math.max(bounds.minReps, Math.round((guide.lastAvgReps ?? bounds.minReps) + 1))
    );
    targetReps = Math.round(clamp(raw.targetReps ?? defaultReps, bounds.minReps, bounds.maxReps));
  } else if (raw.conditionType === 'SET_CONTROLLED_RPE') {
    const defaultW = guide.suggestedWeightKg ?? bounds.minWeightKg;
    targetWeightKg = roundToHalf(clamp(raw.targetWeightKg ?? defaultW, bounds.minWeightKg, bounds.maxWeightKg));
    const defaultR = Math.round(guide.lastAvgReps ?? bounds.minReps);
    targetReps = Math.round(clamp(raw.targetReps ?? defaultR, bounds.minReps, bounds.maxReps));
    maxRpe = Math.round(clamp(raw.maxRpe ?? 8.5, 7, 9.5) * 2) / 2;
  } else {
    // SET_LOAD_AND_REPS
    const defaultW = guide.suggestedWeightKg ?? bounds.maxWeightKg;
    targetWeightKg = roundToHalf(clamp(raw.targetWeightKg ?? defaultW, bounds.minWeightKg, bounds.maxWeightKg));
    const defaultR = guide.suggestedRepsMin ?? bounds.minReps;
    targetReps = Math.round(clamp(raw.targetReps ?? defaultR, bounds.minReps, bounds.maxReps));
  }

  return {
    id: `strike_${index + 1}_${eligible.exerciseEntryId.slice(0, 8)}`,
    exerciseEntryId: eligible.exerciseEntryId,
    exerciseId: eligible.exerciseEntryId,
    exerciseKey: eligible.exerciseKey,
    exerciseName: eligible.exerciseName,
    conditionType: raw.conditionType,
    title: sanitizeNonMedicalCopy(raw.title, 90) || `Golpe em ${eligible.exerciseName}`,
    taunt: sanitizeNonMedicalCopy(raw.taunt, 140) || 'Prove consistência nesta série válida.',
    targetWeightKg,
    targetReps,
    maxRpe,
    targetVolumeKg,
    damagePct,
    bonusXp,
  };
}

function assertStrikeUsesCandidateBounds(
  strike: {
    exerciseEntryId: string;
    conditionType: BossStrikeConditionType;
    targetWeightKg?: number | null;
    targetReps?: number | null;
    maxRpe?: number | null;
    targetVolumeKg?: number | null;
    damagePct?: number;
    bonusXp?: number;
  },
  eligible: EligibleStrikeExercise,
  mode: BossStrikeMode
): void {
  const { bounds } = eligible;
  const isInBounds = (value: number | null | undefined, min: number, max: number) =>
    value != null && Number.isFinite(value) && value >= min && value <= max;

  if (strike.conditionType === 'EXERCISE_VOLUME_TARGET') {
    if (
      !isInBounds(strike.targetVolumeKg, bounds.minVolumeKg, bounds.maxVolumeKg) ||
      !Number.isInteger(strike.targetVolumeKg)
    ) {
      throw new Error('IA retornou volume fora dos limites do desafio');
    }
  } else if (
    !isInBounds(strike.targetWeightKg, bounds.minWeightKg, bounds.maxWeightKg) ||
    !Number.isInteger(strike.targetWeightKg! * 2) ||
    !isInBounds(strike.targetReps, bounds.minReps, bounds.maxReps)
  ) {
    throw new Error('IA retornou carga ou repetições fora dos limites do desafio');
  }

  if (
    strike.conditionType === 'SET_CONTROLLED_RPE' &&
    (!isInBounds(strike.maxRpe, 7, 9.5) || !Number.isInteger(strike.maxRpe! * 2))
  ) {
    throw new Error('IA retornou esforço fora dos limites do desafio');
  }

  const validDamage =
    mode === 'direct'
      ? isInBounds(strike.damagePct, 5, 10)
      : mode === 'flank'
        ? isInBounds(strike.damagePct, 3, 5)
        : strike.damagePct === 0;
  const validXp =
    mode === 'xp_shadow'
      ? isInBounds(strike.bonusXp, 10, 15) && Number.isInteger(strike.bonusXp)
      : strike.bonusXp === undefined || strike.bonusXp === 0;
  if (!validDamage || !validXp) {
    throw new Error('IA retornou impacto fora dos limites do desafio');
  }
}

export function validateGeneratedBossStrikeSelection(
  response: unknown,
  eligible: readonly EligibleStrikeExercise[],
  mode: BossStrikeMode
) {
  const eligibleMap = new Map(eligible.map((item) => [item.exerciseEntryId, item]));
  return GeneratedBossStrikesAIResponseSchema.superRefine((parsed, ctx) => {
    const usedExerciseIds = new Set<string>();
    parsed.strikes.forEach((strike, index) => {
      const match = eligibleMap.get(strike.exerciseEntryId);
      if (!match || usedExerciseIds.has(strike.exerciseEntryId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['strikes', index, 'exerciseEntryId'],
          message: 'Desafio fora do cardápio fechado',
        });
        return;
      }
      usedExerciseIds.add(strike.exerciseEntryId);
      try {
        assertStrikeUsesCandidateBounds(strike, match, mode);
      } catch (error) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['strikes', index],
          message: (error as Error).message,
        });
      }
    });
  }).parse(response);
}

/**
 * Gera de 2 a 4 (ou 1 se só houver 1 elegível) Boss Strikes táticos em 1 única chamada ao Gemini.
 * - Idempotente por sessão (cacheado em `session.battleSnapshot`)
 * - Single-flight lock por `sessionId`
 * - Clamp rígido pós-IA garantindo que nenhum valor ultrapassa os limites determinísticos do backend
 * - Falha graciosa marcando `strikesStatus = 'unavailable'` sem quebrar o treino
 */
export async function generateBossStrikesForSession(
  userId: string,
  sessionId: string,
  options?: {
    geminiClient?: GoogleGenAI | null;
    ensureBattleSnapshot?: (userId: string, sessionId: string) => Promise<void>;
  }
): Promise<SessionBattleSnapshot> {
  const existingInflight = inflightBySessionId.get(sessionId);
  if (existingInflight) {
    return existingInflight;
  }

  const task = (async (): Promise<SessionBattleSnapshot> => {
    if (options?.ensureBattleSnapshot) {
      await options.ensureBattleSnapshot(userId, sessionId);
    }

    const session = await ActiveStrengthSessionModel.findOne({
      _id: sessionId,
      userId,
    });
    if (!session) {
      throw new HttpError(404, 'STRENGTH_SESSION_NOT_FOUND', {
        message: 'Sessão de musculação não encontrada.',
      });
    }

    if (!['active', 'paused', 'finishing'].includes(session.status)) {
      throw new HttpError(409, 'STRENGTH_SESSION_NOT_ACTIVE', {
        message: 'Desafios táticos só podem ser gerados em sessões ativas.',
      });
    }

    const existingSnapshot = session.battleSnapshot ? toPlainObject(session.battleSnapshot) : null;

    if (!existingSnapshot) {
      throw new HttpError(400, 'BATTLE_SNAPSHOT_MISSING', {
        message: 'Snapshot de batalha indisponível para esta sessão.',
      });
    }

    // Idempotência: se já está pronto com strikes, devolve do cache sem chamar Gemini
    if (existingSnapshot.strikesStatus === 'ready' && existingSnapshot.strikes.length > 0) {
      return existingSnapshot;
    }

    const plainExercises = (session.exercises ?? []).map((e) => toPlainObject(e));
    const plainGuides = (session.progressionGuides ?? []).map((g) => toPlainObject(g));
    const eligible = selectEligibleStrikeExercises(plainExercises, plainGuides);

    // Se houver menos de 1 exercício elegível, mantém idle sem gastar chamada de IA
    if (eligible.length === 0) {
      session.battleSnapshot = {
        ...existingSnapshot,
        strikesStatus: 'idle',
        strikes: [],
      };
      session.markModified('battleSnapshot');
      await session.save();
      return toPlainObject(session.battleSnapshot);
    }

    const desiredCount = eligible.length === 1 ? 1 : Math.min(4, Math.max(2, eligible.length));
    const mode = existingSnapshot.mode;
    const damageRule =
      mode === 'direct'
        ? 'damagePct entre 5 e 10 (bonusXp = 0)'
        : mode === 'flank'
          ? 'damagePct entre 3 e 5 (bonusXp = 0)'
          : 'damagePct = 0 e bonusXp entre 10 e 15';

    const compactEligiblePayload = eligible.slice(0, 8).map((item) => ({
      exerciseEntryId: item.exerciseEntryId,
      exerciseName: item.exerciseName,
      action: item.guide.action,
      lastSummary: item.guide.lastSummary,
      targetSummary: item.guide.targetSummary,
      bounds: item.bounds,
    }));

    const prompt = `Você é o narrador tático do Guardião "${existingSnapshot.bossName}" (${existingSnapshot.bossSubtitle}${existingSnapshot.bossUniverse ? `, universo ${existingSnapshot.bossUniverse}` : ''}) no app Pacelog.
Gere exatamente ${desiredCount} desafio(s) tático(s) de série (Boss Strikes) para esta sessão de musculação (modo: ${mode}).

Regras obrigatórias:
- Escolha exercícios distintos usando exclusivamente os "exerciseEntryId" fornecidos abaixo (1 desafio por exercício).
- Nunca invente números fora de "bounds" (minWeightKg..maxWeightKg, minReps..maxReps, minVolumeKg..maxVolumeKg).
- Use apenas conditionType do cardápio fechado:
  * SET_LOAD_AND_REPS: preencher targetWeightKg e targetReps
  * SET_REP_BREAKTHROUGH: manter minWeightKg e bater novo teto em targetReps
  * SET_CONTROLLED_RPE: preencher targetWeightKg, targetReps e maxRpe (7.0..9.5)
  * EXERCISE_VOLUME_TARGET: preencher targetVolumeKg
- Calibre impacto: ${damageRule}.
- title: curto e objetivo (até 70 caracteres).
- taunt: provocação curta e motivadora do Guardião em português do Brasil (1 frase, até 120 caracteres).
- PROIBIDO usar linguagem médica (nunca escreva "risco de lesão", "zona de perigo", "overtraining", diagnóstico ou prescrição clínica).
- Retorne exclusivamente JSON válido no formato {"strikes":[...]}.

Exercícios elegíveis:
${JSON.stringify(compactEligiblePayload)}`;

    const client = options?.geminiClient !== undefined ? options.geminiClient : getSharedGeminiClient();

    try {
      const { response } = await generateGeminiWithFallback(client, {
        primaryModel: env.GEMINI_MODEL || DEFAULT_GEMINI_PRIMARY_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseJsonSchema: BOSS_STRIKES_RESPONSE_JSON_SCHEMA,
          temperature: 0.45,
          maxOutputTokens: 900,
        },
        timeoutMs: 18_000,
        traceLabel: 'strength:boss-strikes',
      });

      const rawText = typeof response?.text === 'string' ? response.text : '';
      const parsedJson = parseJsonResponseText(rawText);
      const validated = validateGeneratedBossStrikeSelection(parsedJson, eligible, mode);

      const eligibleMap = new Map(eligible.map((item) => [item.exerciseEntryId, item]));
      const usedIds = new Set<string>();
      const finalStrikes: BossStrike[] = [];

      for (const rawStrike of validated.strikes) {
        const match = eligibleMap.get(rawStrike.exerciseEntryId);
        if (!match || usedIds.has(match.exerciseEntryId)) {
          throw new Error('IA retornou exercício fora do cardápio de desafios');
        }
        assertStrikeUsesCandidateBounds(rawStrike, match, mode);
        usedIds.add(match.exerciseEntryId);
        finalStrikes.push(
          clampSingleStrike({
            raw: rawStrike,
            eligible: match,
            mode,
            index: finalStrikes.length,
          })
        );
        if (finalStrikes.length >= 4) break;
      }

      if (finalStrikes.length === 0) {
        throw new Error('AI returned no valid eligible exerciseEntryId strikes');
      }

      session.battleSnapshot = {
        ...existingSnapshot,
        strikesStatus: 'ready',
        generatedAt: new Date().toISOString(),
        strikes: finalStrikes,
      };
      session.markModified('battleSnapshot');
      await session.save();
      return toPlainObject(session.battleSnapshot);
    } catch (err) {
      logger.warn(
        '[BossStrikesGenerator] Falha ao gerar desafios IA — mantendo sessão limpa:',
        (err as Error)?.message
      );
      session.battleSnapshot = {
        ...existingSnapshot,
        strikesStatus: 'unavailable',
        strikes: [],
      };
      session.markModified('battleSnapshot');
      await session.save();
      return toPlainObject(session.battleSnapshot);
    }
  })();

  inflightBySessionId.set(sessionId, task);
  try {
    return await task;
  } finally {
    if (inflightBySessionId.get(sessionId) === task) {
      inflightBySessionId.delete(sessionId);
    }
  }
}
