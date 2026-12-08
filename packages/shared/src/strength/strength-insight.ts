import { z } from 'zod';

export const AI_VERDICT_TAGS = [
  'progressao',
  'alta_densidade',
  'volume_alto',
  'tecnica',
  'manutencao',
  'fadiga_alta',
  'retorno',
  'pronto_para_intensidade',
  'ajuste_tecnico',
  'atencao_fadiga',
  'protecao_lesao',
  'recuperacao_ativa',
] as const;

const highlightSchema = z.object({
  label: z.string().min(1),
  status: z.enum(['up', 'stable', 'down']),
  detail: z.string().min(1),
});

export const telemetryInsightSchema = z.object({
  headline: z.string().min(1).max(52),
  verdictTag: z.enum(AI_VERDICT_TAGS),
  executiveSummary: z.string().min(1),
  highlights: z.array(highlightSchema).min(2).max(4),
  physiologyAndRecovery: z.array(z.string().min(1)).length(2),
  actions: z.array(z.string().min(1)).min(2).max(3),
});

export type TelemetryInsight = z.infer<typeof telemetryInsightSchema>;

const strengthInsightSchema = z.object({
  headline: z.string().min(1).max(45),
  verdictTag: z.enum(['progressao', 'alta_densidade', 'manutencao', 'fadiga_alta', 'retorno']),
  executiveSummary: z.string().min(1),
  exerciseBreakdown: z
    .array(
      z.object({
        exerciseName: z.string().min(1),
        status: z.enum(['up', 'stable', 'down']),
        detail: z.string().min(1),
      })
    )
    .min(1)
    .max(4),
  physiologyAndRecovery: z.array(z.string().min(1)).length(2),
  nextSessionActions: z.array(z.string().min(1)).min(2).max(3),
});

const progressInsightSchema = z.object({
  headline: z.string().min(1),
  summary: z.string().min(1),
  topProgress: z.array(
    z.object({
      sportKey: z.string(),
      metric: z.string(),
      previousValue: z.string().nullable().optional(),
      currentValue: z.string().nullable().optional(),
      variation: z.string().nullable().optional(),
      description: z.string(),
    })
  ),
});

export type ParsedTelemetryInsight =
  | { kind: 'structured'; insight: TelemetryInsight }
  | { kind: 'legacy'; content: string; needsRefresh: boolean };

export function parseStrengthInsightContent(
  content: string
): { kind: 'structured'; insight: z.infer<typeof strengthInsightSchema> } | { kind: 'legacy'; content: string } {
  try {
    const parsed: unknown = JSON.parse(cleanJsonFences(content));
    const validated = strengthInsightSchema.safeParse(parsed);
    if (validated.success) return { kind: 'structured', insight: validated.data };
  } catch {
    // Keep the original text for legacy callers.
  }
  return { kind: 'legacy', content };
}

function cleanJsonFences(content: string): string {
  return content
    .trim()
    .replace(/^\uFEFF/, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}

function normalizePreviousStrengthInsight(value: unknown): TelemetryInsight | null {
  const parsed = strengthInsightSchema.safeParse(value);
  if (!parsed.success) return null;

  const highlights = parsed.data.exerciseBreakdown.map((exercise) => ({
    label: exercise.exerciseName,
    status: exercise.status,
    detail: exercise.detail,
  }));
  while (highlights.length < 2) {
    highlights.push({
      label: 'Comparativo',
      status: 'stable',
      detail: 'Ainda não há outro exercício relevante registrado para comparar.',
    });
  }

  return telemetryInsightSchema.parse({
    headline: parsed.data.headline,
    verdictTag: parsed.data.verdictTag,
    executiveSummary: parsed.data.executiveSummary,
    highlights: highlights.slice(0, 4),
    physiologyAndRecovery: parsed.data.physiologyAndRecovery,
    actions: parsed.data.nextSessionActions,
  });
}

function normalizePreviousProgressInsight(value: unknown): TelemetryInsight | null {
  const parsed = progressInsightSchema.safeParse(value);
  if (!parsed.success) return null;

  const highlights = parsed.data.topProgress.slice(0, 4).map((item) => ({
    label: `${item.sportKey} • ${item.metric}`,
    status: 'stable' as const,
    detail:
      item.description ||
      `${item.previousValue ?? '—'} → ${item.currentValue ?? '—'}${item.variation ? ` (${item.variation})` : ''}`,
  }));
  while (highlights.length < 2) {
    highlights.push({
      label: 'Tendência',
      status: 'stable',
      detail: 'Os dados anteriores não incluíam comparativos estruturados suficientes.',
    });
  }

  return telemetryInsightSchema.parse({
    headline: parsed.data.headline.slice(0, 52),
    verdictTag: 'manutencao',
    executiveSummary: parsed.data.summary,
    highlights,
    physiologyAndRecovery: [
      'A análise anterior não registrava dados de recuperação estruturados.',
      'Revise a carga semanal e a prontidão antes de aumentar o volume.',
    ],
    actions: [
      'Continue registrando sessões e métricas para ampliar o baseline.',
      'Compare volume e esforço percebido ao planejar a próxima semana.',
    ],
  });
}

export function parseTelemetryInsightContent(content: string): ParsedTelemetryInsight {
  const cleaned = cleanJsonFences(content);
  if (cleaned.startsWith('{')) {
    try {
      const value: unknown = JSON.parse(cleaned);
      const current = telemetryInsightSchema.safeParse(value);
      if (current.success) return { kind: 'structured', insight: current.data };

      const oldStrength = normalizePreviousStrengthInsight(value);
      if (oldStrength) return { kind: 'structured', insight: oldStrength };

      const oldProgress = normalizePreviousProgressInsight(value);
      if (oldProgress) return { kind: 'structured', insight: oldProgress };
    } catch {
      // Invalid historical JSON is shown as a refresh hint rather than raw JSON.
    }

    return {
      kind: 'legacy',
      content: 'Esta análise antiga não pôde ser interpretada.',
      needsRefresh: true,
    };
  }

  const legacyText = cleaned.replace(/^["']|["']$/g, '').trim();
  return {
    kind: 'legacy',
    content: legacyText || 'Análise indisponível.',
    needsRefresh: true,
  };
}

export function getAiModelMetadata(rawModel: string): { modelLabel: string; isFallback: boolean } {
  const withoutFallback = rawModel
    .replace(/\s*\[(?:fallback|primary)\]\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const isFallback = /\bfallback\b/i.test(rawModel);
  const duplicateVersion = withoutFallback.match(/^(.*?)\s+\((.*?)\)$/);
  const modelName =
    duplicateVersion &&
    duplicateVersion[1].replace(/[^a-z0-9.]/gi, '').toLowerCase() ===
      duplicateVersion[2].replace(/[^a-z0-9.]/gi, '').toLowerCase()
      ? duplicateVersion[1]
      : withoutFallback;
  const modelLabel = modelName
    .replace(/^gemini-/i, 'Gemini ')
    .replace(/-/g, ' ')
    .toUpperCase();

  return { modelLabel, isFallback };
}

export function formatAiModelLabel(rawModel: string): string {
  return getAiModelMetadata(rawModel).modelLabel;
}
