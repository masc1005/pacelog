import { calculateKcalPerMinute, type ProgressMetric } from '@pacelog/shared';
import type { ISessionDocument } from '../../sessions/session.model.js';
import { calculateSportMetricBaseline } from './calculate-baseline.js';
import { compareMetric } from './compare-metric.js';

export function compareFitDance(
  currentSessions: ISessionDocument[],
  baselineSessions: ISessionDocument[]
): {
  primaryMetric: ProgressMetric | null;
  secondaryMetrics: ProgressMetric[];
  evidence: string[];
} {
  const evidence: string[] = [];
  const computedMetrics: ProgressMetric[] = [];

  const extractKcalPerMin = (s: ISessionDocument) => {
    const m = (s.metrics as any) ?? {};
    if (m.kcalPerMinute != null && Number(m.kcalPerMinute) > 0) {
      return Number(m.kcalPerMinute);
    }
    const durationMin = (s.durationSeconds || Number(m.durationSeconds) || 0) / 60;
    if (m.caloriesBurned != null && Number(m.caloriesBurned) > 0 && durationMin > 0) {
      const val = calculateKcalPerMinute(Number(m.caloriesBurned), durationMin);
      return val > 0 ? val : null;
    }
    return null;
  };

  const extractSongs = (s: ISessionDocument) => {
    const m = (s.metrics as any) ?? {};
    return m.songsCount != null && Number(m.songsCount) > 0 ? Number(m.songsCount) : null;
  };

  const extractMastery = (s: ISessionDocument) => {
    const m = (s.metrics as any) ?? {};
    return m.choreographyMastery != null && Number(m.choreographyMastery) > 0
      ? Number(m.choreographyMastery)
      : null;
  };

  const extractDurationMin = (s: ISessionDocument) => {
    const durSec = s.durationSeconds || Number((s.metrics as any)?.durationSeconds) || 0;
    return durSec > 0 ? Math.round(durSec / 60) : null;
  };

  const extractSrpe = (s: ISessionDocument) => {
    const srpe =
      (s as any).load?.srpe ??
      s.sessionalLoad ??
      Math.round(((s.durationSeconds || 0) / 60) * (s.rpe || 0));
    return srpe > 0 ? Math.round(srpe) : null;
  };

  const currentKcal =
    calculateSportMetricBaseline(currentSessions, extractKcalPerMin) ??
    (currentSessions[0] ? extractKcalPerMin(currentSessions[0]) : null);
  const baselineKcal = calculateSportMetricBaseline(baselineSessions, extractKcalPerMin);

  if (currentKcal != null && baselineKcal != null) {
    const kcalMetric = compareMetric(
      'kcalPerMinute',
      'Densidade calórica',
      'kcal/min',
      'higher_is_better',
      currentKcal,
      baselineKcal
    );
    computedMetrics.push(kcalMetric);
    if (kcalMetric.status === 'improved') {
      evidence.push(
        `Sua densidade calórica subiu de ${baselineKcal} para ${currentKcal} kcal/min.`
      );
    } else if (kcalMetric.status === 'declined') {
      evidence.push(
        `Sua densidade calórica reduziu de ${baselineKcal} para ${currentKcal} kcal/min.`
      );
    }
  }

  const currentSongs =
    calculateSportMetricBaseline(currentSessions, extractSongs) ??
    (currentSessions[0] ? extractSongs(currentSessions[0]) : null);
  const baselineSongs = calculateSportMetricBaseline(baselineSessions, extractSongs);

  if (currentSongs != null && baselineSongs != null) {
    const songsMetric = compareMetric(
      'songsCount',
      'Músicas dançadas',
      'músicas',
      'higher_is_better',
      currentSongs,
      baselineSongs
    );
    computedMetrics.push(songsMetric);
    if (songsMetric.status === 'improved') {
      evidence.push(
        `Seu volume médio de coreografias subiu de ${baselineSongs} para ${currentSongs} músicas por aula.`
      );
    }
  }

  const currentMastery =
    calculateSportMetricBaseline(currentSessions, extractMastery) ??
    (currentSessions[0] ? extractMastery(currentSessions[0]) : null);
  const baselineMastery = calculateSportMetricBaseline(baselineSessions, extractMastery);

  if (currentMastery != null && baselineMastery != null) {
    const masteryMetric = compareMetric(
      'choreographyMastery',
      'Domínio de coreografia',
      '/5',
      'higher_is_better',
      currentMastery,
      baselineMastery
    );
    computedMetrics.push(masteryMetric);
    if (masteryMetric.status === 'improved') {
      evidence.push(
        `Sua percepção de domínio das coreografias evoluiu de ${baselineMastery}/5 para ${currentMastery}/5.`
      );
    }
  }

  const currentDur =
    calculateSportMetricBaseline(currentSessions, extractDurationMin) ??
    (currentSessions[0] ? extractDurationMin(currentSessions[0]) : null);
  const baselineDur = calculateSportMetricBaseline(baselineSessions, extractDurationMin);

  if (currentDur != null && baselineDur != null) {
    const durMetric = compareMetric(
      'durationMinutes',
      'Duração da aula',
      'min',
      'higher_is_better',
      currentDur,
      baselineDur
    );
    computedMetrics.push(durMetric);
    if (durMetric.status === 'improved' && durMetric.relativeChangePercent >= 10) {
      evidence.push(
        `Seu tempo ativo por aula aumentou de ${baselineDur} min para ${currentDur} min.`
      );
    }
  }

  const currentSrpe =
    calculateSportMetricBaseline(currentSessions, extractSrpe) ??
    (currentSessions[0] ? extractSrpe(currentSessions[0]) : null);
  const baselineSrpe = calculateSportMetricBaseline(baselineSessions, extractSrpe);

  if (currentSrpe != null && baselineSrpe != null) {
    const srpeMetric = compareMetric(
      'srpeLoad',
      'Carga sRPE',
      'AU',
      'neutral',
      currentSrpe,
      baselineSrpe
    );
    computedMetrics.push(srpeMetric);
  }

  const [primaryMetric = null, ...secondaryMetrics] = computedMetrics;

  return { primaryMetric, secondaryMetrics, evidence };
}
