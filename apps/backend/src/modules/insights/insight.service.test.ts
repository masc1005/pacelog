import { describe, it, expect } from 'vitest';

import {
  getValidGeminiModel,
  PRIMARY_GEMINI_MODEL,
  aiProgressInsightSchema,
  insightService,
} from './insight.service.js';
import { parseStrengthInsightContent } from '@pacelog/shared';

describe('AI Insight Zod Schema', () => {
  it('should accept valid JSON payload with string values', () => {
    const validData = {
      headline: 'Consistência no Boxe',
      summary: 'Você aumentou seu volume de treino sem perder rendimento.',
      topProgress: [
        {
          sportKey: 'boxing',
          metric: 'Rounds',
          currentValue: '12 rounds',
          previousValue: '10 rounds',
          variation: '+20%',
          description: 'Aumento de 10% nos rounds'
        }
      ]
    };

    const parsed = aiProgressInsightSchema.parse(validData);
    expect(parsed.headline).toBe('Consistência no Boxe');
    expect(parsed.topProgress[0].currentValue).toBe('12 rounds');
  });

  it('should transform numeric metrics into strings gracefully', () => {
    const dataWithNumbers = {
      headline: 'Evolução de Cargas',
      summary: 'Seu volume de agachamento cresceu.',
      topProgress: [
        {
          sportKey: 'strength',
          metric: 'Volume Total',
          currentValue: 12000,
          previousValue: 10500,
          variation: 14.2,
          loadNote: 350,
          description: 'Progressão constante de carga.'
        }
      ]
    };

    const parsed = aiProgressInsightSchema.parse(dataWithNumbers);
    expect(parsed.topProgress[0].currentValue).toBe('12000');
    expect(parsed.topProgress[0].previousValue).toBe('10500');
    expect(parsed.topProgress[0].variation).toBe('14.2');
    expect(parsed.topProgress[0].loadNote).toBe('350');
  });

  it('should throw on missing required fields', () => {
    const invalidData = {
      headline: 'Consistência no Boxe',
      // summary missing
      topProgress: []
    };

    expect(() => aiProgressInsightSchema.parse(invalidData)).toThrow();
  });
});

describe('getValidGeminiModel', () => {
  it('should fall back to PRIMARY_GEMINI_MODEL when model is missing or blank', () => {
    expect(getValidGeminiModel(undefined)).toBe(PRIMARY_GEMINI_MODEL);
    expect(getValidGeminiModel('')).toBe(PRIMARY_GEMINI_MODEL);
    expect(getValidGeminiModel('   ')).toBe(PRIMARY_GEMINI_MODEL);
  });

  it('should preserve and trim explicit model names', () => {
    expect(getValidGeminiModel('  gemini-3.8-flash  ')).toBe('gemini-3.8-flash');
    expect(getValidGeminiModel('gemini-3.5-flash-lite')).toBe('gemini-3.5-flash-lite');
    expect(getValidGeminiModel('gemini-2.5-flash')).toBe('gemini-2.5-flash');
  });
});

describe('parseStrengthInsightContent', () => {
  const validInsight = {
    headline: 'Alta densidade com 1RM estável',
    verdictTag: 'alta_densidade',
    executiveSummary: 'O volume subiu com a densidade estável em menor duração.',
    exerciseBreakdown: [
      { exerciseName: 'Agachamento', status: 'up', detail: 'Volume +8% na última execução.' },
    ],
    physiologyAndRecovery: ['4 séries válidas e 1 AQ; RPE preenchido em todas.', 'Fadiga 72h moderada; sem lesão ativa registrada.'],
    nextSessionActions: ['Adicione 2,5 kg se completar 8 reps com RPE ≤ 8.', 'Mantenha 120 s de descanso entre séries.'],
  };

  it('parses valid structured JSON', () => {
    const parsed = parseStrengthInsightContent(JSON.stringify(validInsight));
    expect(parsed).toEqual({ kind: 'structured', insight: validInsight });
  });

  it('returns legacy text unchanged when the content is not structured JSON', () => {
    const legacy = 'Treino de pernas registrado. Continue progredindo!';
    expect(parseStrengthInsightContent(legacy)).toEqual({ kind: 'legacy', content: legacy });
  });

  it('falls back to legacy content when JSON does not match the contract', () => {
    const invalid = JSON.stringify({ ...validInsight, verdictTag: 'unknown' });
    expect(parseStrengthInsightContent(invalid)).toEqual({ kind: 'legacy', content: invalid });
  });
});

describe('Strength Session Muscle Group Matching', () => {
  it('deve identificar corretamente os grupos musculares de membros inferiores', () => {
    const session = {
      exercises: [
        { primaryMuscleGroup: 'quadriceps' },
        { primaryMuscleGroup: 'posteriores' },
        { primaryMuscleGroup: 'panturrilhas' },
      ],
    };

    const result = insightService.getMuscleGroupsFromSession(session);
    expect(result.groups).toEqual(expect.arrayContaining(['quadriceps', 'posteriores', 'panturrilhas']));
    expect(result.label).toContain('Pernas / Membros Inferiores');
  });

  it('deve identificar corretamente os grupos musculares de empurrar/peito', () => {
    const session = {
      exercises: [
        { primaryMuscleGroup: 'peito' },
        { primaryMuscleGroup: 'triceps' },
      ],
    };

    const result = insightService.getMuscleGroupsFromSession(session);
    expect(result.groups).toEqual(expect.arrayContaining(['peito', 'triceps']));
    expect(result.label).toContain('Superiores / Empurrar');
  });
});
