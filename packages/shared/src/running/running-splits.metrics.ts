import {
  PACE_CONSISTENCY_LABELS,
  RUNNING_SPLIT_TYPES,
  type PaceConsistencyLevel,
  type ParseSplitsBatchResult,
  type RunningSplit,
  type RunningSplitStrategy,
  type RunningSplitsReconciliation,
  type RunningSplitsSummary,
  type RunningSplitType,
} from './running-splits.types.js';

export const MIN_SPLIT_DISTANCE_METERS = 50;
export const MAX_SPLIT_DISTANCE_METERS = 50_000;
export const MIN_SPLIT_DURATION_SECONDS = 5;
export const MAX_SPLIT_DURATION_SECONDS = 36_000;
export const MAX_RUNNING_SPLITS_COUNT = 100;
export const MIN_ELIGIBLE_BEST_SPLIT_METERS = 300;

const NON_ACTIVE_SPLIT_TYPES: ReadonlySet<RunningSplitType> = new Set([
  'warmup',
  'recovery',
  'cooldown',
]);

/**
 * Calcula deterministicamente o pace da parcial em segundos por quilômetro:
 * pace = durationSeconds / (distanceMeters / 1000)
 */
export function calculateSplitPaceSecondsPerKm(
  distanceMeters: number,
  durationSeconds: number
): number {
  if (!Number.isFinite(distanceMeters) || !Number.isFinite(durationSeconds)) return 0;
  if (distanceMeters <= 0 || durationSeconds <= 0) return 0;
  return Math.round((durationSeconds * 1000) / distanceMeters);
}

/**
 * Formata segundos em mm:ss (ou hh:mm:ss se >= 1 hora quando allowHours = true).
 */
export function formatSplitDuration(
  totalSeconds: number,
  options?: { allowHours?: boolean }
): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0:00';
  const rounded = Math.round(totalSeconds);
  if (options?.allowHours && rounded >= 3600) {
    const h = Math.floor(rounded / 3600);
    const m = Math.floor((rounded % 3600) / 60);
    const s = rounded % 60;
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  const minutes = Math.floor(rounded / 60);
  const seconds = rounded % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Formata pace em segundos/km no padrão mm:ss/km (ou apenas mm:ss se withUnit = false).
 */
export function formatSplitPace(paceSecondsPerKm: number, withUnit = true): string {
  if (!Number.isFinite(paceSecondsPerKm) || paceSecondsPerKm <= 0) {
    return withUnit ? '--:--/km' : '--:--';
  }
  const base = formatSplitDuration(paceSecondsPerKm);
  return withUnit ? `${base}/km` : base;
}

/**
 * Formata distância da parcial para exibição compacta (ex.: "1,0 km", "0,25 km", "400 m").
 */
export function formatSplitDistanceLabel(
  distanceMeters: number,
  style: 'auto' | 'km' = 'auto'
): string {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) return '0 m';
  const rounded = Math.round(distanceMeters);
  if (style === 'auto' && rounded < 1000 && rounded % 50 === 0 && rounded % 100 === 0 && rounded <= 800) {
    return `${rounded} m`;
  }
  if (style === 'auto' && rounded < 1000 && (rounded === 250 || rounded === 150 || rounded === 50)) {
    return `${rounded} m`;
  }
  const km = rounded / 1000;
  const decimals = rounded % 1000 === 0 ? 1 : rounded % 100 === 0 ? 1 : 2;
  return `${km.toFixed(decimals).replace('.', ',')} km`;
}

/**
 * Interpreta entrada flexível de tempo (ex.: "4:55", "04:55", "455", "12:30", "1230", "1:02:15", "45")
 * e retorna o total em segundos inteiros, ou null se inválido.
 */
export function parseFlexibleDurationToSeconds(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/\s*(?:\/km|min\/km|min|s)\s*$/i, '')
    .trim();

  if (!cleaned) return null;

  if (cleaned.includes(':')) {
    const parts = cleaned.split(':').map((p) => p.trim());
    if (parts.some((p) => p === '' || !/^\d+$/.test(p))) return null;

    if (parts.length === 2) {
      const minutes = Number(parts[0]);
      const seconds = Number(parts[1]);
      if (seconds >= 60) return null;
      const total = minutes * 60 + seconds;
      return total > 0 ? total : null;
    }

    if (parts.length === 3) {
      const hours = Number(parts[0]);
      const minutes = Number(parts[1]);
      const seconds = Number(parts[2]);
      if (minutes >= 60 || seconds >= 60) return null;
      const total = hours * 3600 + minutes * 60 + seconds;
      return total > 0 ? total : null;
    }

    return null;
  }

  // Sem dois-pontos: dígitos puros (ex.: "512" -> 5:12, "0455" -> 4:55, "1230" -> 12:30, "45" -> 0:45)
  if (!/^\d+$/.test(cleaned)) return null;

  if (cleaned.length <= 2) {
    const sec = Number(cleaned);
    return sec > 0 ? sec : null;
  }

  if (cleaned.length <= 4) {
    const secPart = Number(cleaned.slice(-2));
    const minPart = Number(cleaned.slice(0, -2));
    if (secPart >= 60) return null;
    const total = minPart * 60 + secPart;
    return total > 0 ? total : null;
  }

  if (cleaned.length <= 6) {
    const secPart = Number(cleaned.slice(-2));
    const minPart = Number(cleaned.slice(-4, -2));
    const hourPart = Number(cleaned.slice(0, -4));
    if (minPart >= 60 || secPart >= 60) return null;
    const total = hourPart * 3600 + minPart * 60 + secPart;
    return total > 0 ? total : null;
  }

  return null;
}

/**
 * Máscara inteligente de digitação para inputs mobile com inputMode="numeric".
 * - Digitar "512" vira "5:12" automaticamente sem exigir ":" no teclado numérico.
 * - Digitar "1230" vira "12:30".
 * - Evita armadilha de Backspace sobre ":": apagar o ":" de "5:12" apaga também o dígito anterior ("12" / "51").
 */
export function applyFlexibleDurationMask(nextRaw: string, prevRaw = ''): string {
  if (!nextRaw) return '';

  // Permite ao usuário em teclado físico digitar "4:" e continuar com os segundos
  if (/^\d{1,3}:$/.test(nextRaw)) {
    return nextRaw;
  }

  // Se o usuário já digitou ":" explicitamente com 1 dígito de segundo (ex.: "4:5"), preserva durante a digitação
  if (/^\d{1,3}:\d$/.test(nextRaw) && prevRaw.endsWith(':')) {
    return nextRaw;
  }

  let effectiveRaw = nextRaw;
  // Proteção contra trava de Backspace quando o cursor estava logo após ":"
  if (prevRaw.includes(':') && !nextRaw.includes(':')) {
    const prevWithoutColon = prevRaw.replace(/:/g, '');
    if (nextRaw === prevWithoutColon && prevRaw.indexOf(':') > 0) {
      const colonIdx = prevRaw.indexOf(':');
      effectiveRaw = (prevRaw.slice(0, colonIdx - 1) + prevRaw.slice(colonIdx + 1)).replace(/\D/g, '');
    }
  }

  const digits = effectiveRaw.replace(/\D/g, '').slice(0, 6);
  if (!digits) return '';

  if (digits.length <= 2) {
    return digits;
  }

  if (digits.length <= 4) {
    const mins = digits.slice(0, -2);
    const secs = digits.slice(-2);
    return `${mins}:${secs}`;
  }

  const hours = digits.slice(0, -4);
  const mins = digits.slice(-4, -2);
  const secs = digits.slice(-2);
  return `${hours}:${mins}:${secs}`;
}

function isValidSplitType(val: unknown): val is RunningSplitType {
  return typeof val === 'string' && (RUNNING_SPLIT_TYPES as readonly string[]).includes(val);
}

/**
 * Normaliza, renumera (order: 1..N), arredonda inteiros e recalcula paceSecondsPerKm.
 * Aceita também objetos legados SplitMarker ({ km, splitTimeSeconds, elevationMeters }).
 */
export function normalizeRunningSplits(rawSplits: unknown): RunningSplit[] {
  if (!Array.isArray(rawSplits) || rawSplits.length === 0) return [];

  const normalized: RunningSplit[] = [];

  for (const item of rawSplits) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, unknown>;

    let distanceMeters: number;
    let durationSeconds: number;

    if (
      raw.distanceMeters === undefined &&
      typeof raw.km === 'number' &&
      typeof raw.splitTimeSeconds === 'number'
    ) {
      distanceMeters = Math.round(raw.km * 1000);
      durationSeconds = Math.round(raw.splitTimeSeconds);
    } else {
      distanceMeters = Math.round(Number(raw.distanceMeters));
      durationSeconds = Math.round(Number(raw.durationSeconds));
    }

    if (
      !Number.isFinite(distanceMeters) ||
      distanceMeters < MIN_SPLIT_DISTANCE_METERS ||
      distanceMeters > MAX_SPLIT_DISTANCE_METERS ||
      !Number.isFinite(durationSeconds) ||
      durationSeconds < MIN_SPLIT_DURATION_SECONDS ||
      durationSeconds > MAX_SPLIT_DURATION_SECONDS
    ) {
      continue;
    }

    const splitType: RunningSplitType = isValidSplitType(raw.splitType)
      ? raw.splitType
      : 'normal';

    const rawHr = raw.avgHeartRate !== undefined && raw.avgHeartRate !== null && raw.avgHeartRate !== ''
      ? Math.round(Number(raw.avgHeartRate))
      : undefined;
    const avgHeartRate =
      rawHr !== undefined && Number.isFinite(rawHr) && rawHr >= 60 && rawHr <= 230
        ? rawHr
        : undefined;

    const rawElevSource =
      raw.elevationGainM !== undefined && raw.elevationGainM !== null && raw.elevationGainM !== ''
        ? raw.elevationGainM
        : raw.elevationMeters;
    const rawElev =
      rawElevSource !== undefined && rawElevSource !== null && rawElevSource !== ''
        ? Math.round(Number(rawElevSource))
        : undefined;
    const elevationGainM =
      rawElev !== undefined && Number.isFinite(rawElev) && rawElev >= -500 && rawElev <= 2000
        ? rawElev
        : undefined;

    const trimmedNotes =
      typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 80) : '';

    normalized.push({
      order: normalized.length + 1,
      distanceMeters,
      durationSeconds,
      paceSecondsPerKm: calculateSplitPaceSecondsPerKm(distanceMeters, durationSeconds),
      splitType,
      ...(avgHeartRate !== undefined ? { avgHeartRate } : {}),
      ...(elevationGainM !== undefined ? { elevationGainM } : {}),
      ...(trimmedNotes ? { notes: trimmedNotes } : {}),
    });

    if (normalized.length >= MAX_RUNNING_SPLITS_COUNT) break;
  }

  return normalized;
}

/**
 * Renumera sequencialmente um array de RunningSplit (order = 1..N) e recalcula paceSecondsPerKm.
 */
export function renumberRunningSplits(splits: RunningSplit[]): RunningSplit[] {
  return splits.slice(0, MAX_RUNNING_SPLITS_COUNT).map((split, index) => {
    const distanceMeters = Math.round(split.distanceMeters);
    const durationSeconds = Math.round(split.durationSeconds);
    return {
      ...split,
      order: index + 1,
      distanceMeters,
      durationSeconds,
      paceSecondsPerKm: calculateSplitPaceSecondsPerKm(distanceMeters, durationSeconds),
      splitType: split.splitType ?? 'normal',
    };
  });
}

/**
 * Descreve o plano de geração automática por distância para o botão 1-toque.
 * Ex.: 5200 m -> { count: 6, label: "Gerar 6 parciais (5×1km + 0,2km)" }
 */
export function describeAutoSplitsPlan(
  totalDistanceMeters: number,
  stepMeters = 1000
): { count: number; label: string } | null {
  const dist = Math.round(totalDistanceMeters);
  if (!Number.isFinite(dist) || dist < MIN_SPLIT_DISTANCE_METERS) return null;
  if (dist > stepMeters * MAX_RUNNING_SPLITS_COUNT) return null;

  if (dist < stepMeters) {
    const fracKm = (dist / 1000).toFixed(dist % 100 === 0 ? 1 : 2).replace('.', ',');
    return {
      count: 1,
      label: `Gerar 1 parcial (${fracKm}km)`,
    };
  }

  const fullCount = Math.floor(dist / stepMeters);
  const remainder = dist % stepMeters;

  // Se sobrar menos de 50m (mínimo de uma parcial), absorve na última parcial de 1km
  if (remainder < MIN_SPLIT_DISTANCE_METERS) {
    if (fullCount > MAX_RUNNING_SPLITS_COUNT) return null;
    return {
      count: fullCount,
      label: `Gerar ${fullCount} ${fullCount === 1 ? 'parcial' : 'parciais'} (${fullCount}×1km)`,
    };
  }

  const totalCount = fullCount + 1;
  if (totalCount > MAX_RUNNING_SPLITS_COUNT) return null;

  const remKm = (remainder / 1000).toFixed(remainder % 100 === 0 ? 1 : 2).replace('.', ',');
  return {
    count: totalCount,
    label: `Gerar ${totalCount} parciais (${fullCount}×1km + ${remKm}km)`,
  };
}

/**
 * Gera automaticamente as parciais pela distância e duração total da sessão,
 * pré-preenchendo com o pace médio constante e garantindo soma exata.
 */
export function generateSplitsFromSessionTotals(
  totalDistanceMeters: number,
  totalDurationSeconds: number,
  stepMeters = 1000
): RunningSplit[] {
  const dist = Math.round(totalDistanceMeters);
  const dur = Math.round(totalDurationSeconds);
  if (
    !Number.isFinite(dist) ||
    !Number.isFinite(dur) ||
    dist < MIN_SPLIT_DISTANCE_METERS ||
    dur < MIN_SPLIT_DURATION_SECONDS
  ) {
    return [];
  }

  const distances: number[] = [];
  if (dist < stepMeters) {
    distances.push(dist);
  } else {
    const fullCount = Math.floor(dist / stepMeters);
    const remainder = dist % stepMeters;
    if (fullCount > MAX_RUNNING_SPLITS_COUNT) return [];

    for (let i = 0; i < fullCount; i++) {
      distances.push(stepMeters);
    }

    if (remainder >= MIN_SPLIT_DISTANCE_METERS) {
      if (distances.length >= MAX_RUNNING_SPLITS_COUNT) {
        distances[distances.length - 1] += remainder;
      } else {
        distances.push(remainder);
      }
    } else if (remainder > 0 && distances.length > 0) {
      distances[distances.length - 1] += remainder;
    }
  }

  let allocatedSeconds = 0;
  return distances.map((d, idx) => {
    const isLast = idx === distances.length - 1;
    const rawDuration = isLast
      ? dur - allocatedSeconds
      : Math.round((dur * d) / dist);
    const clampedDuration = Math.max(
      MIN_SPLIT_DURATION_SECONDS,
      Math.min(MAX_SPLIT_DURATION_SECONDS, rawDuration)
    );
    allocatedSeconds += clampedDuration;

    return {
      order: idx + 1,
      distanceMeters: d,
      durationSeconds: clampedDuration,
      paceSecondsPerKm: calculateSplitPaceSecondsPerKm(d, clampedDuration),
      splitType: 'normal' as const,
    };
  });
}

function parseDistanceTokenToMeters(token: string): number | null {
  const match = /^(\d+(?:[.,]\d+)?)(km|m)$/i.exec(token.trim());
  if (!match) return null;
  const value = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(value) || value <= 0) return null;
  const unit = match[2].toLowerCase();
  const meters = unit === 'km' ? Math.round(value * 1000) : Math.round(value);
  if (meters < MIN_SPLIT_DISTANCE_METERS || meters > MAX_SPLIT_DISTANCE_METERS) {
    return null;
  }
  return meters;
}

function parseSplitTypeKeyword(token: string): RunningSplitType | null {
  const normalized = token
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (normalized === 'tiro' || normalized === 'interval' || normalized === 'intervalo') {
    return 'interval';
  }
  if (
    normalized === 'recup' ||
    normalized === 'recuperacao' ||
    normalized === 'recovery' ||
    normalized === 'descanso'
  ) {
    return 'recovery';
  }
  if (normalized === 'aquec' || normalized === 'aquecimento' || normalized === 'warmup') {
    return 'warmup';
  }
  if (
    normalized === 'desaq' ||
    normalized === 'desaquecimento' ||
    normalized === 'cooldown'
  ) {
    return 'cooldown';
  }
  if (normalized === 'normal') {
    return 'normal';
  }
  return null;
}

/**
 * Parser rápido para colagem em lote:
 * - "5:12, 5:06, 4:59, 4:55, 4:48" (separado por vírgula, espaço ou quebra de linha)
 * - "400m 1:35, 400m 1:34, 400m 1:36" (com distância customizada e/ou tag opcional como "tiro", "recup")
 */
export function parseSplitsBatchText(
  text: string,
  defaultDistanceMeters = 1000
): ParseSplitsBatchResult {
  if (!text || !text.trim()) {
    return { splits: [], invalidTokens: [] };
  }

  const safeDefaultDist = Math.min(
    MAX_SPLIT_DISTANCE_METERS,
    Math.max(MIN_SPLIT_DISTANCE_METERS, Math.round(defaultDistanceMeters))
  );

  // Une número separado de unidade ("400 m" -> "400m", "0,25 km" -> "0,25km") e remove sufixo "/km"
  const preNormalized = text
    .replace(/(\d+(?:[.,]\d+)?)\s+(km|m)\b/gi, '$1$2')
    .replace(/\/km\b/gi, '');

  const segments = preNormalized
    .split(/[,;\n\r|]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const splits: RunningSplit[] = [];
  const invalidTokens: string[] = [];

  for (const segment of segments) {
    // Remove marcadores iniciais comuns de lista como "Km 1:" ou "1)" sem afetar "400m 1:35" ou "455"
    const cleanedSegment = segment
      .replace(/^\s*(?:km\s*\d+\s*[:\-–]\s*|#\d+\s*[:\-–]?\s*|\d+[.)]\s+)/i, '')
      .trim();

    if (!cleanedSegment) continue;

    const rawTokens = cleanedSegment
      .split(/\s+/)
      .map((tok) => tok.replace(/^[\-–:]+|[\-–:]+$/g, '').trim())
      .filter(Boolean);

    let pendingDistanceMeters: number | null = null;

    for (let i = 0; i < rawTokens.length; i++) {
      const tok = rawTokens[i];

      const distMeters = parseDistanceTokenToMeters(tok);
      if (distMeters !== null) {
        if (pendingDistanceMeters !== null) {
          invalidTokens.push(tok);
        }
        pendingDistanceMeters = distMeters;
        continue;
      }

      const typeKeyword = parseSplitTypeKeyword(tok);
      if (typeKeyword !== null && splits.length > 0 && pendingDistanceMeters === null) {
        const last = splits[splits.length - 1];
        last.splitType = typeKeyword;
        continue;
      }

      // Em modo batch sem ":", aceita apenas 3 a 6 dígitos (ex.: "512" -> 5:12) ou tokens com ":"
      const isTimeCandidate = tok.includes(':') || /^\d{3,6}$/.test(tok);
      const durationSec = isTimeCandidate ? parseFlexibleDurationToSeconds(tok) : null;

      if (
        durationSec !== null &&
        durationSec >= MIN_SPLIT_DURATION_SECONDS &&
        durationSec <= MAX_SPLIT_DURATION_SECONDS
      ) {
        if (splits.length < MAX_RUNNING_SPLITS_COUNT) {
          const distanceMeters = pendingDistanceMeters ?? safeDefaultDist;
          splits.push({
            order: splits.length + 1,
            distanceMeters,
            durationSeconds: Math.round(durationSec),
            paceSecondsPerKm: calculateSplitPaceSecondsPerKm(
              distanceMeters,
              Math.round(durationSec)
            ),
            splitType: 'normal',
          });
        }
        pendingDistanceMeters = null;
        continue;
      }

      invalidTokens.push(tok);
      pendingDistanceMeters = null;
    }

    if (pendingDistanceMeters !== null) {
      invalidTokens.push(`${pendingDistanceMeters}m`);
    }
  }

  return { splits, invalidTokens };
}

export function classifyPaceConsistency(stdDevSeconds: number): PaceConsistencyLevel {
  if (stdDevSeconds <= 6) return 'high';
  if (stdDevSeconds <= 14) return 'moderate';
  return 'variable';
}

export function getPaceConsistencyLabel(level: PaceConsistencyLevel): string {
  return PACE_CONSISTENCY_LABELS[level];
}

/**
 * Calcula toda a telemetria derivada determinística de um array de parciais:
 * - Soma e conferência com totais da sessão (reconciliation)
 * - Estratégia de ritmo ponderada por distância (1ª metade vs 2ª metade das parciais ativas)
 * - Melhor e pior parcial válida (distanceMeters >= 300m)
 * - Desvio padrão / consistência de pace
 */
export function calculateRunningSplitsSummary(
  rawSplits: RunningSplit[] | undefined | null,
  sessionTotals?: {
    distanceMeters?: number | null;
    durationSeconds?: number | null;
  }
): RunningSplitsSummary {
  const splits = normalizeRunningSplits(rawSplits ?? []);
  const totalSplits = splits.length;
  const totalDistanceMeters = splits.reduce((sum, s) => sum + s.distanceMeters, 0);
  const totalDurationSeconds = splits.reduce((sum, s) => sum + s.durationSeconds, 0);
  const avgPaceSecondsPerKm = calculateSplitPaceSecondsPerKm(
    totalDistanceMeters,
    totalDurationSeconds
  );

  const sessionDistanceMeters =
    sessionTotals?.distanceMeters != null && Number(sessionTotals.distanceMeters) > 0
      ? Math.round(Number(sessionTotals.distanceMeters))
      : null;
  const sessionDurationSeconds =
    sessionTotals?.durationSeconds != null && Number(sessionTotals.durationSeconds) > 0
      ? Math.round(Number(sessionTotals.durationSeconds))
      : null;

  const distanceDiffMeters =
    totalSplits > 0 && sessionDistanceMeters !== null
      ? totalDistanceMeters - sessionDistanceMeters
      : null;
  const durationDiffSeconds =
    totalSplits > 0 && sessionDurationSeconds !== null
      ? totalDurationSeconds - sessionDurationSeconds
      : null;

  const hasDistanceMismatch =
    distanceDiffMeters !== null && Math.abs(distanceDiffMeters) >= 10;
  const hasDurationMismatch =
    durationDiffSeconds !== null && Math.abs(durationDiffSeconds) >= 2;

  const reconciliation: RunningSplitsReconciliation = {
    splitsDistanceMeters: totalDistanceMeters,
    splitsDurationSeconds: totalDurationSeconds,
    splitsAvgPaceSecondsPerKm: avgPaceSecondsPerKm,
    sessionDistanceMeters,
    sessionDurationSeconds,
    distanceDiffMeters,
    durationDiffSeconds,
    hasDistanceMismatch,
    hasDurationMismatch,
    isReconciled: !hasDistanceMismatch && !hasDurationMismatch,
  };

  const activeSplits = splits.filter(
    (s) => !NON_ACTIVE_SPLIT_TYPES.has(s.splitType ?? 'normal')
  );
  const activeSplitsCount = activeSplits.length;
  const activeDistanceMeters = activeSplits.reduce((sum, s) => sum + s.distanceMeters, 0);
  const activeDurationSeconds = activeSplits.reduce((sum, s) => sum + s.durationSeconds, 0);
  const activeAvgPaceSecondsPerKm =
    activeDistanceMeters > 0
      ? calculateSplitPaceSecondsPerKm(activeDistanceMeters, activeDurationSeconds)
      : null;

  // Estratégia de ritmo: pace médio ponderado da 1ª metade da distância ativa vs 2ª metade
  let splitStrategy: RunningSplitStrategy | null = null;
  let firstHalfPaceSecondsPerKm: number | null = null;
  let secondHalfPaceSecondsPerKm: number | null = null;
  let splitDeltaSecondsPerKm: number | null = null;
  let isSeverePositiveSplit = false;

  if (activeSplits.length >= 2 && activeDistanceMeters > 0) {
    const halfDistance = activeDistanceMeters / 2;
    let firstHalfDuration = 0;
    let secondHalfDuration = 0;
    let cursor = 0;

    for (const split of activeSplits) {
      const segStart = cursor;
      const segEnd = cursor + split.distanceMeters;
      const firstOverlap = Math.max(0, Math.min(segEnd, halfDistance) - segStart);
      const secondOverlap = split.distanceMeters - firstOverlap;

      firstHalfDuration += split.durationSeconds * (firstOverlap / split.distanceMeters);
      secondHalfDuration += split.durationSeconds * (secondOverlap / split.distanceMeters);
      cursor = segEnd;
    }

    const halfDistanceKm = halfDistance / 1000;
    const firstPaceExact = firstHalfDuration / halfDistanceKm;
    const secondPaceExact = secondHalfDuration / halfDistanceKm;
    const deltaExact = secondPaceExact - firstPaceExact;

    firstHalfPaceSecondsPerKm = Math.round(firstPaceExact);
    secondHalfPaceSecondsPerKm = Math.round(secondPaceExact);
    splitDeltaSecondsPerKm = Math.round(deltaExact);

    if (splitDeltaSecondsPerKm <= -3) {
      splitStrategy = 'negative_split';
    } else if (splitDeltaSecondsPerKm > 3) {
      splitStrategy = 'positive_split';
      isSeverePositiveSplit = splitDeltaSecondsPerKm > 15;
    } else {
      splitStrategy = 'even_split';
    }
  }

  // Melhor/Pior parcial e consistência: parciais válidas com distanceMeters >= 300m
  const candidateBase = activeSplits.length > 0 ? activeSplits : splits;
  const eligibleSplits = candidateBase.filter(
    (s) => s.distanceMeters >= MIN_ELIGIBLE_BEST_SPLIT_METERS
  );

  let fastestSplit: RunningSplit | null = null;
  let slowestSplit: RunningSplit | null = null;

  for (const split of eligibleSplits) {
    if (
      !fastestSplit ||
      split.paceSecondsPerKm < fastestSplit.paceSecondsPerKm ||
      (split.paceSecondsPerKm === fastestSplit.paceSecondsPerKm &&
        split.distanceMeters > fastestSplit.distanceMeters)
    ) {
      fastestSplit = split;
    }

    if (!slowestSplit || split.paceSecondsPerKm > slowestSplit.paceSecondsPerKm) {
      slowestSplit = split;
    }
  }

  let paceStdDevSeconds: number | null = null;
  let consistencyLevel: PaceConsistencyLevel | null = null;

  if (eligibleSplits.length >= 2) {
    const meanPace =
      eligibleSplits.reduce((sum, s) => sum + s.paceSecondsPerKm, 0) /
      eligibleSplits.length;
    const variance =
      eligibleSplits.reduce((sum, s) => {
        const diff = s.paceSecondsPerKm - meanPace;
        return sum + diff * diff;
      }, 0) / eligibleSplits.length;

    paceStdDevSeconds = Math.round(Math.sqrt(variance));
    consistencyLevel = classifyPaceConsistency(paceStdDevSeconds);
  }

  return {
    totalSplits,
    activeSplitsCount,
    totalDistanceMeters,
    totalDurationSeconds,
    avgPaceSecondsPerKm,
    activeAvgPaceSecondsPerKm,
    splitStrategy,
    firstHalfPaceSecondsPerKm,
    secondHalfPaceSecondsPerKm,
    splitDeltaSecondsPerKm,
    isSeverePositiveSplit,
    fastestSplit,
    slowestSplit,
    paceStdDevSeconds,
    consistencyLevel,
    reconciliation,
  };
}
