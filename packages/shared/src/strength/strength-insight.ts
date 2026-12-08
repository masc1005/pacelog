import { z } from 'zod';

export const strengthInsightSchema = z.object({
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

export type StrengthInsight = z.infer<typeof strengthInsightSchema>;

export type ParsedStrengthInsight =
  | { kind: 'structured'; insight: StrengthInsight }
  | { kind: 'legacy'; content: string };

export function parseStrengthInsightContent(content: string): ParsedStrengthInsight {
  try {
    const parsed: unknown = JSON.parse(content);
    const result = strengthInsightSchema.safeParse(parsed);
    if (result.success) return { kind: 'structured', insight: result.data };
  } catch {
    // Older insights are plain text rather than JSON.
  }

  return { kind: 'legacy', content };
}
