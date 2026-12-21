import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { RoutinePlansOverviewDTO } from '@pacelog/shared';
import { ActiveRoutineSection } from './ActiveRoutineSection';
import { TemplateEditorPage } from '../pages/TemplateEditorPage';

vi.mock('../../../services/strength.api', () => ({
  strengthApi: {
    getRoutinePlansOverview: vi.fn().mockResolvedValue({
      activePlan: null,
      plans: [],
      standaloneTemplates: [],
    }),
    getTemplateById: vi.fn(),
    createTemplate: vi.fn(),
    updateTemplate: vi.fn(),
  },
}));

vi.mock('../../../contexts/ToastContext', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));

describe('Rotinas de Treino & Editor de Ficha — Frontend', () => {
  it('renderiza a Rotina Ativa com badge ATIVA, destaque PRÓXIMO, contagem de estímulos e Fichas Avulsas', () => {
    const overview: RoutinePlansOverviewDTO = {
      activePlan: {
        id: 'plan-1',
        userId: 'u1',
        name: 'Hipertrofia ABCDE',
        splitType: 'abcde',
        isActive: true,
        archived: false,
        templateOrder: ['tpl-a', 'tpl-b'],
        lastCompletedTemplateId: 'tpl-a',
        nextSuggestedTemplateId: 'tpl-b',
        createdAt: '2026-12-21T10:00:00.000Z',
        updatedAt: '2026-12-21T10:00:00.000Z',
        templates: [
          {
            id: 'tpl-a',
            userId: 'u1',
            routinePlanId: 'plan-1',
            code: 'A',
            name: 'Ombros + Estímulo Braços',
            estimatedMinutes: 50,
            exercises: [
              {
                exerciseKey: 'desenvolvimento',
                exerciseNameSnapshot: 'Desenvolvimento',
                primaryMuscleGroup: 'ombros',
                order: 0,
                role: 'primary',
                sets: [
                  { setNumber: 1, type: 'working', reps: 10, loadUnit: 'kg' },
                  { setNumber: 2, type: 'working', reps: 10, loadUnit: 'kg' },
                ],
              },
              {
                exerciseKey: 'triceps_corda',
                exerciseNameSnapshot: 'Tríceps Corda',
                primaryMuscleGroup: 'triceps',
                order: 1,
                role: 'stimulus',
                sets: [{ setNumber: 1, type: 'working', reps: 12, loadUnit: 'kg' }],
              },
            ],
            createdAt: '2026-12-21T10:00:00.000Z',
            updatedAt: '2026-12-21T10:00:00.000Z',
          },
          {
            id: 'tpl-b',
            userId: 'u1',
            routinePlanId: 'plan-1',
            code: 'B',
            name: 'Costas & Posterior',
            estimatedMinutes: 55,
            exercises: [
              {
                exerciseKey: 'puxada_frente',
                exerciseNameSnapshot: 'Puxada Frente',
                primaryMuscleGroup: 'costas',
                order: 0,
                role: 'primary',
                sets: [{ setNumber: 1, type: 'working', reps: 10, loadUnit: 'kg' }],
              },
            ],
            createdAt: '2026-12-21T10:00:00.000Z',
            updatedAt: '2026-12-21T10:00:00.000Z',
          },
        ],
      },
      plans: [],
      standaloneTemplates: [
        {
          id: 'tpl-solo',
          userId: 'u1',
          routinePlanId: null,
          name: 'Treino Rápido de Casa',
          exercises: [],
          createdAt: '2026-12-21T10:00:00.000Z',
          updatedAt: '2026-12-21T10:00:00.000Z',
        },
      ],
    };

    const html = renderToStaticMarkup(
      <ActiveRoutineSection
        overview={overview}
        isLoading={false}
        startingTemplateId={null}
        isGlobalStarting={false}
        onStartTemplate={vi.fn()}
        onEditTemplate={vi.fn()}
        onCreateTemplate={vi.fn()}
        onDuplicateTemplate={vi.fn()}
        onDeleteTemplate={vi.fn()}
        onMoveTemplateToPlan={vi.fn()}
        onCreatePlan={vi.fn()}
        onManagePlan={vi.fn()}
        onActivatePlan={vi.fn()}
      />
    );

    expect(html).toContain('Hipertrofia ABCDE');
    expect(html).toContain('ATIVA');
    expect(html).toContain('PRÓXIMO');
    expect(html).toContain('Ombros + Estímulo Braços');
    expect(html).toContain('1 princ.');
    expect(html).toContain('1 estím.');
    expect(html).toContain('Costas &amp; Posterior');
    expect(html).toContain('Fichas Avulsas (1)');
    expect(html).toContain('Treino Rápido de Casa');
  });

  it('renderiza o TemplateEditorPage no modo criação com controles de exercício principal e estímulo', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/strength/templates/new']}>
        <Routes>
          <Route path="/strength/templates/new" element={<TemplateEditorPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(html).toContain('Salvar Ficha');
    expect(html).toContain('Adicionar Exercício');
    expect(html).toContain('+ Estímulo');
    expect(html).toContain('Fichas Avulsas');
  });
});
