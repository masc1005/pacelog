import { describe, it, expect } from 'vitest';
import {
  calcTemplatePlannedVolumeByMuscle,
  computeNextSuggestedTemplateId,
  createRoutinePlanSchema,
  createStrengthTemplateSchema,
  detectTemplateSessionDiff,
  estimateTemplateMinutes,
} from '@pacelog/shared';

describe('Rotinas de Treino & Fichas — Schemas e Helpers (Shared)', () => {
  it('valida criação de rotina ABC e Upper/Lower via Zod', () => {
    const validAbc = createRoutinePlanSchema.safeParse({
      name: 'Hipertrofia ABC — Ciclo Dez/26',
      splitType: 'abc',
      goal: 'hypertrophy',
      isActive: true,
      initialTemplates: [
        { code: 'A', name: 'Treino A — Ombros' },
        { code: 'B', name: 'Treino B — Costas' },
        { code: 'C', name: 'Treino C — Pernas' },
      ],
    });
    expect(validAbc.success).toBe(true);

    const validUpperLower = createRoutinePlanSchema.safeParse({
      name: 'Upper / Lower 4x + Boxe',
      splitType: 'upper_lower',
      goal: 'hybrid',
    });
    expect(validUpperLower.success).toBe(true);

    const invalidShortName = createRoutinePlanSchema.safeParse({
      name: 'A',
      splitType: 'abc',
    });
    expect(invalidShortName.success).toBe(false);
  });

  it('valida ficha com exercícios primary + stimulus e calcula séries válidas planejadas por músculo', () => {
    const templateInput = {
      name: 'Treino A — Ombros + Estímulo Braços',
      code: 'A',
      exercises: [
        {
          exerciseKey: 'desenvolvimento_halteres',
          exerciseNameSnapshot: 'Desenvolvimento com Halteres',
          primaryMuscleGroup: 'Ombros',
          order: 0,
          role: 'primary' as const,
          defaultRestSeconds: 90,
          sets: [
            { setNumber: 1, type: 'warmup' as const, reps: 12, loadUnit: 'kg' as const },
            { setNumber: 2, type: 'working' as const, targetRepsMin: 8, targetRepsMax: 12, loadUnit: 'kg' as const },
            { setNumber: 3, type: 'working' as const, targetRepsMin: 8, targetRepsMax: 12, loadUnit: 'kg' as const },
            { setNumber: 4, type: 'working' as const, targetRepsMin: 8, targetRepsMax: 12, loadUnit: 'kg' as const },
            { setNumber: 5, type: 'working' as const, targetRepsMin: 8, targetRepsMax: 12, loadUnit: 'kg' as const },
          ],
        },
        {
          exerciseKey: 'triceps_corda',
          exerciseNameSnapshot: 'Tríceps Corda',
          primaryMuscleGroup: 'Tríceps',
          order: 1,
          role: 'stimulus' as const,
          stimulusGoal: 'frequency' as const,
          defaultRestSeconds: 60,
          sets: [
            { setNumber: 1, type: 'working' as const, targetRepsMin: 10, targetRepsMax: 12, loadUnit: 'kg' as const },
            { setNumber: 2, type: 'working' as const, targetRepsMin: 10, targetRepsMax: 12, loadUnit: 'kg' as const },
            { setNumber: 3, type: 'working' as const, targetRepsMin: 10, targetRepsMax: 12, loadUnit: 'kg' as const },
            { setNumber: 4, type: 'working' as const, targetRepsMin: 10, targetRepsMax: 12, loadUnit: 'kg' as const },
          ],
        },
      ],
    };

    const parsed = createStrengthTemplateSchema.safeParse(templateInput);
    expect(parsed.success).toBe(true);

    const byMuscle = calcTemplatePlannedVolumeByMuscle(templateInput.exercises);
    expect(byMuscle).toEqual(
      expect.arrayContaining([
        {
          muscleGroup: 'Ombros',
          totalValidSets: 4,
          primaryValidSets: 4,
          stimulusValidSets: 0,
        },
        {
          muscleGroup: 'Tríceps',
          totalValidSets: 4,
          primaryValidSets: 0,
          stimulusValidSets: 4,
        },
      ])
    );

    const mins = estimateTemplateMinutes(templateInput.exercises);
    expect(mins).toBeGreaterThanOrEqual(15);
  });

  it('calcula a próxima ficha da fila com wrap-around limpo (A -> B -> C -> A)', () => {
    const order = ['tpl-a', 'tpl-b', 'tpl-c'];
    expect(computeNextSuggestedTemplateId(order, null)).toBe('tpl-a');
    expect(computeNextSuggestedTemplateId(order, 'tpl-a')).toBe('tpl-b');
    expect(computeNextSuggestedTemplateId(order, 'tpl-b')).toBe('tpl-c');
    expect(computeNextSuggestedTemplateId(order, 'tpl-c')).toBe('tpl-a');
    expect(computeNextSuggestedTemplateId([], 'tpl-a')).toBeNull();
  });

  it('detecta alterações estruturais vs adição exclusiva de estímulo ao finalizar sessão', () => {
    const templateEx = [
      {
        exerciseKey: 'desenvolvimento',
        role: 'primary' as const,
        sets: [{ type: 'working' }, { type: 'working' }],
      },
    ];

    // Sem mudanças
    expect(
      detectTemplateSessionDiff(templateEx, [
        {
          exerciseKey: 'desenvolvimento',
          role: 'primary',
          sets: [
            { status: 'completed', type: 'working' },
            { status: 'completed', type: 'working' },
          ],
        },
      ])
    ).toEqual({ hasDiff: false, addedStimulusOnly: false });

    // Adicionou estímulo pontual
    expect(
      detectTemplateSessionDiff(templateEx, [
        {
          exerciseKey: 'desenvolvimento',
          role: 'primary',
          sets: [
            { status: 'completed', type: 'working' },
            { status: 'completed', type: 'working' },
          ],
        },
        {
          exerciseKey: 'triceps_corda',
          role: 'stimulus',
          sets: [{ status: 'completed', type: 'working' }],
        },
      ])
    ).toEqual({ hasDiff: true, addedStimulusOnly: true });
  });
});
