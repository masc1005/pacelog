import {
  calculateKcalPerMinute,
  type ConfidenceLevel,
  type LoadVariationStatus,
  type ProgressComparison,
  type PeriodDescriptor,
  type MetricDirection,
  type WeekStart,
} from '@pacelog/shared';
import type { ISessionDocument } from '../sessions/session.model.js';

// ==========================================
// REGRAS DE CONFIANÇA
// Low:    < 3 sessões ou < 14 dias de histórico
// Medium: 3–7 sessões e ≥ 14 dias
// High:   ≥ 8 sessões e ≥ 28 dias com dados completos
// ==========================================

export function calculateConfidence(
  sessionsCount: number,
  daysOfHistory: number
): ConfidenceLevel {
  if (sessionsCount < 3 || daysOfHistory < 14) return 'low';
  if (sessionsCount >= 8 && daysOfHistory >= 28) return 'high';
  return 'medium';
}

// ==========================================
// CARGA SEMANAL
// ==========================================

export type WeeklyLoad = {
  weekLabel: string;
  startDate: Date;
  endDate: Date;
  totalSrpe: number;
  sessionsCount: number;
};

/**
 * Calcula o início e o fim da semana para uma data de referência,
 * respeitando a preferência `weekStart` ('monday' | 'sunday').
 */
export function getWeekBounds(
  referenceDate: Date,
  weekStart: WeekStart = 'monday',
  weekOffset = 0
): { start: Date; end: Date } {
  const start = new Date(referenceDate);
  const jsDay = start.getDay(); // 0=Dom .. 6=Sáb
  const offsetFromStart = weekStart === 'sunday' ? jsDay : (jsDay + 6) % 7;

  start.setDate(start.getDate() - offsetFromStart + weekOffset * 7);
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);

  return { start, end };
}

/**
 * Calcula a carga sRPE semanal a partir de uma lista de sessões.
 * Respeita `weekStart` ('monday' por padrão ou 'sunday').
 */
export function calculateWeeklySrpeLoad(
  sessions: ISessionDocument[],
  weekStart: WeekStart = 'monday'
): WeeklyLoad[] {
  const weekMap = new Map<string, WeeklyLoad>();

  for (const session of sessions) {
    const srpe = (session as any).load?.srpe ?? session.sessionalLoad ?? 0;
    if (srpe <= 0) continue;

    const date = new Date(session.startedAt);
    const { start: weekStartDate, end: weekEndDate } = getWeekBounds(date, weekStart, 0);

    const key = weekStartDate.toISOString().split('T')[0];
    const label = weekStartDate.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

    if (!weekMap.has(key)) {
      weekMap.set(key, {
        weekLabel: label,
        startDate: weekStartDate,
        endDate: weekEndDate,
        totalSrpe: 0,
        sessionsCount: 0,
      });
    }

    const week = weekMap.get(key)!;
    week.totalSrpe += srpe;
    week.sessionsCount += 1;
  }

  return Array.from(weekMap.values()).sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
}

// ==========================================
// BASELINE DE 4 SEMANAS
// ==========================================

/**
 * Calcula a média semanal das últimas 4 semanas como baseline.
 * Retorna `null` se não houver semanas suficientes.
 */
export function calculateFourWeekBaseline(weeklyLoads: WeeklyLoad[]): number | null {
  if (weeklyLoads.length === 0) return null;
  const last4 = weeklyLoads.slice(-4);
  const sum = last4.reduce((acc, w) => acc + w.totalSrpe, 0);
  return Math.round(sum / last4.length);
}

// ==========================================
// BASELINE POR MÉTRICA DE ESPORTE
// ==========================================

/**
 * Calcula o valor médio de uma métrica de esporte nas últimas sessões comparáveis.
 * Usa as últimas 3 sessões do mesmo esporte como baseline.
 */
export function calculateSportMetricBaseline(
  sessions: ISessionDocument[],
  extractValue: (session: ISessionDocument) => number | null
): number | null {
  const values = sessions
    .map(extractValue)
    .filter((v): v is number => v !== null && v > 0);

  if (values.length < 3) return null;

  const last3 = values.slice(-3);
  return Math.round((last3.reduce((a, b) => a + b, 0) / last3.length) * 100) / 100;
}

// ==========================================
// COMPARAÇÃO COM BASELINE
// ==========================================

/**
 * Compara um valor atual com o baseline considerando a direção da métrica.
 *
 * Para `lower_is_better` (ex: pace):
 *   improvement = ((baseline - current) / abs(baseline)) × 100
 *   Um pace menor = variação positiva = melhora.
 *
 * Para `higher_is_better` (ex: rounds, volume):
 *   variation = ((current - baseline) / abs(baseline)) × 100
 *
 * Para `neutral`:
 *   variation = ((current - baseline) / abs(baseline)) × 100
 *   Não interpreta como melhora ou piora.
 */
export function compareWithBaseline(
  currentValue: number,
  baselineValue: number,
  direction: MetricDirection,
  unit: string,
  currentPeriod: PeriodDescriptor,
  baselinePeriod: PeriodDescriptor,
  confidence: ConfidenceLevel
): ProgressComparison {
  const absoluteChange = currentValue - baselineValue;
  const absBaseline = Math.abs(baselineValue);

  let relativeChangePercent = 0;
  if (absBaseline > 0) {
    if (direction === 'lower_is_better') {
      // Pace menor = melhora = percentual positivo
      relativeChangePercent = Math.round(((baselineValue - currentValue) / absBaseline) * 1000) / 10;
    } else {
      relativeChangePercent = Math.round(((currentValue - baselineValue) / absBaseline) * 1000) / 10;
    }
  }

  return {
    currentValue,
    baselineValue,
    absoluteChange: Math.round(absoluteChange * 100) / 100,
    relativeChangePercent,
    direction,
    unit,
    currentPeriod,
    baselinePeriod,
    confidence,
  };
}

// ==========================================
// STATUS DE VARIAÇÃO DESCRITIVO
// ==========================================

/**
 * Retorna o status de variação de carga sem linguagem médica ou diagnóstica.
 * Usa comparação descritiva com o baseline.
 */
export function classifyLoadVariation(
  variationPercent: number,
  confidence: ConfidenceLevel
): LoadVariationStatus {
  if (confidence === 'low') return 'insufficient_data';
  if (Math.abs(variationPercent) <= 5) return 'stable';
  if (variationPercent > 5) return 'elevated_vs_baseline';
  return 'below_baseline';
}

export function buildLoadStatusLabel(status: LoadVariationStatus): string {
  const labels: Record<LoadVariationStatus, string> = {
    baseline: 'Dentro do seu padrão recente',
    elevated_vs_baseline: 'Acima do seu padrão recente',
    below_baseline: 'Abaixo do seu padrão recente',
    insufficient_data: 'Dados insuficientes para comparar',
    stable: 'Estável em relação ao histórico',
  };
  return labels[status] ?? status;
}

export function buildLoadStatusMessage(
  status: LoadVariationStatus,
  variationPercent: number,
  windowLabel: string
): string {
  const absVariation = Math.abs(variationPercent).toFixed(1);
  const comparisonTarget =
    windowLabel === 'semana passada' || windowLabel === 'semana anterior'
      ? `à ${windowLabel}`
      : windowLabel.startsWith('da') || windowLabel.startsWith('à')
      ? `à média ${windowLabel}`
      : `ao histórico ${windowLabel}`;

  switch (status) {
    case 'elevated_vs_baseline':
      return `Sua carga percebida está ${absVariation}% acima em relação ${comparisonTarget}.`;
    case 'below_baseline':
      return `Sua carga percebida está ${absVariation}% abaixo em relação ${comparisonTarget}.`;
    case 'stable':
      return `Sua carga percebida está estável em relação ${comparisonTarget}.`;
    case 'insufficient_data':
      return `Histórico insuficiente para comparar com um período anterior.`;
    default:
      return `Carga dentro do padrão em relação ${comparisonTarget}.`;
  }
}

/** Disclaimer padrão — presente em todas as respostas de carga */
export const LOAD_DISCLAIMER =
  'Esta é uma comparação descritiva com seu histórico de treinos, não uma avaliação médica ou diagnóstico.';

/**
 * Resumo da linha de base histórica para sessões de FitDance.
 */
export function calculateFitDanceHistoricalBaseline(sessions: ISessionDocument[]): {
  srpeLoad: number | null;
  durationMinutes: number | null;
  kcalPerMinute: number | null;
  songsCount: number | null;
  choreographyMastery: number | null;
} {
  return {
    srpeLoad: calculateSportMetricBaseline(sessions, (s) => {
      const val = (s as any).load?.srpe ?? s.sessionalLoad ?? 0;
      return val > 0 ? val : null;
    }),
    durationMinutes: calculateSportMetricBaseline(sessions, (s) =>
      s.durationSeconds > 0 ? Math.round(s.durationSeconds / 60) : null
    ),
    kcalPerMinute: calculateSportMetricBaseline(sessions, (s) => {
      const m = (s.metrics as any) ?? {};
      if (m.kcalPerMinute > 0) return Number(m.kcalPerMinute);
      const durMin = (s.durationSeconds || 0) / 60;
      if (m.caloriesBurned > 0 && durMin > 0) {
        const computed = calculateKcalPerMinute(Number(m.caloriesBurned), durMin);
        return computed > 0 ? computed : null;
      }
      return null;
    }),
    songsCount: calculateSportMetricBaseline(sessions, (s) => {
      const v = Number((s.metrics as any)?.songsCount || 0);
      return v > 0 ? v : null;
    }),
    choreographyMastery: calculateSportMetricBaseline(sessions, (s) => {
      const v = Number((s.metrics as any)?.choreographyMastery || 0);
      return v > 0 ? v : null;
    }),
  };
}
