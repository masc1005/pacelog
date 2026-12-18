import {
  calculateRunningSplitsSummary,
  RUNNING_SPLIT_STRATEGY_LABELS,
  type ProgressMetric,
} from '@pacelog/shared';
import type { ISessionDocument } from '../../sessions/session.model.js';
import { calculateSportMetricBaseline } from './calculate-baseline.js';
import { compareMetric } from './compare-metric.js';

// Simple pace formatter for backend evidence strings
function formatPaceStr(secondsPerKm: number): string {
  const m = Math.floor(secondsPerKm / 60);
  const s = Math.floor(secondsPerKm % 60);
  return `${m}:${s.toString().padStart(2, '0')}/km`;
}

export function compareRunning(
  currentSessions: ISessionDocument[],
  baselineSessions: ISessionDocument[]
): {
  primaryMetric: ProgressMetric | null;
  secondaryMetrics: ProgressMetric[];
  evidence: string[];
} {
  const evidence: string[] = [];
  const secondaryMetrics: ProgressMetric[] = [];

  // Primary: Pace
  const extractPace = (s: ISessionDocument) => {
    const m = s.metrics as any;
    if (m?.paceSecondsPerKm && m.paceSecondsPerKm > 0) return Number(m.paceSecondsPerKm);
    const distMeters = Number(m?.distanceMeters || (m?.distanceKm ? m.distanceKm * 1000 : 0));
    if (distMeters > 0 && s.durationSeconds > 0) {
      return Math.round(s.durationSeconds / (distMeters / 1000));
    }
    return null;
  };
  const currentPace = calculateSportMetricBaseline(currentSessions, extractPace) ?? (currentSessions[0] ? extractPace(currentSessions[0]) : null);
  const baselinePace = calculateSportMetricBaseline(baselineSessions, extractPace);

  let primaryMetric: ProgressMetric | null = null;

  if (currentPace && baselinePace) {
    primaryMetric = compareMetric('paceSecondsPerKm', 'Pace médio', 's/km', 'lower_is_better', currentPace, baselinePace);
    
    if (primaryMetric.status === 'improved') {
      evidence.push(`Seu pace médio caiu de ${formatPaceStr(baselinePace)} para ${formatPaceStr(currentPace)}.`);
    } else if (primaryMetric.status === 'declined') {
      evidence.push(`Seu pace médio subiu de ${formatPaceStr(baselinePace)} para ${formatPaceStr(currentPace)}.`);
    }
  }

  // Secondary: Distance
  const extractDistance = (s: ISessionDocument) => {
    const m = s.metrics as any;
    if (m?.distanceKm && m.distanceKm > 0) return Number(m.distanceKm);
    if (m?.distanceMeters && m.distanceMeters > 0) {
      return Math.round((Number(m.distanceMeters) / 1000) * 100) / 100;
    }
    return null;
  };
  const currentDist = calculateSportMetricBaseline(currentSessions, extractDistance) ?? (currentSessions[0] ? extractDistance(currentSessions[0]) : null);
  const baselineDist = calculateSportMetricBaseline(baselineSessions, extractDistance);

  if (currentDist && baselineDist) {
    const distMetric = compareMetric('distanceKm', 'Distância', 'km', 'higher_is_better', currentDist, baselineDist);
    secondaryMetrics.push(distMetric);

    if (distMetric.status === 'improved' && distMetric.relativeChangePercent > 10) {
      evidence.push(`Sua distância média por sessão aumentou de ${baselineDist}km para ${currentDist}km.`);
    }
  }

  // Optional Splits Telemetry (100% retrocompatível com sessões sem splits)
  const extractSplitsSummary = (s: ISessionDocument) => {
    const m = s.metrics as any;
    if (!Array.isArray(m?.splits) || m.splits.length === 0) return null;
    return calculateRunningSplitsSummary(m.splits, {
      distanceMeters: m.distanceMeters,
      durationSeconds: s.durationSeconds,
    });
  };

  const extractStdDev = (s: ISessionDocument) => {
    const summary = extractSplitsSummary(s);
    return summary?.paceStdDevSeconds ?? null;
  };

  const currentStdDev =
    calculateSportMetricBaseline(currentSessions, extractStdDev) ??
    (currentSessions[0] ? extractStdDev(currentSessions[0]) : null);
  const baselineStdDev = calculateSportMetricBaseline(baselineSessions, extractStdDev);

  if (currentStdDev !== null && baselineStdDev !== null) {
    const consistencyMetric = compareMetric(
      'paceStdDevSeconds',
      'Consistência de pace',
      's/km',
      'lower_is_better',
      currentStdDev,
      baselineStdDev
    );
    secondaryMetrics.push(consistencyMetric);
  }

  // Destaque de splitStrategy da sessão recente com parciais (quando disponível)
  const latestWithSplits = currentSessions
    .map((s) => extractSplitsSummary(s))
    .find((summary) => summary !== null && summary.splitStrategy !== null);

  if (latestWithSplits && latestWithSplits.splitStrategy) {
    const strategyLabel = RUNNING_SPLIT_STRATEGY_LABELS[latestWithSplits.splitStrategy];
    const delta = latestWithSplits.splitDeltaSecondsPerKm ?? 0;
    const signedDelta = `${delta > 0 ? '+' : ''}${delta}s/km`;
    const bestInfo = latestWithSplits.fastestSplit
      ? `, melhor parcial #${latestWithSplits.fastestSplit.order} em ${formatPaceStr(latestWithSplits.fastestSplit.paceSecondsPerKm)}`
      : '';

    if (latestWithSplits.splitStrategy === 'negative_split') {
      evidence.push(
        `Estratégia ${strategyLabel} (${signedDelta} na 2ª metade${bestInfo}).`
      );
    } else if (latestWithSplits.splitStrategy === 'even_split') {
      evidence.push(
        `Ritmo controlado em ${strategyLabel} (${signedDelta} entre metades${bestInfo}).`
      );
    } else {
      evidence.push(
        `Estratégia ${strategyLabel} (${signedDelta} na 2ª metade${bestInfo}).`
      );
    }
  }

  return { primaryMetric, secondaryMetrics, evidence };
}
