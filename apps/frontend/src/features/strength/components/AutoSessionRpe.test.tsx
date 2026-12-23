import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ActiveStrengthSession, CompletedStrengthSession } from '@pacelog/shared';
import { SessionSummary } from './SessionSummary';
import { ActiveSessionHeader } from './ActiveSessionHeader';
import { SetRow } from './SetRow';

vi.mock('../../../services/strength.api', () => ({
  strengthApi: {
    getRoutinePlansOverview: vi.fn().mockResolvedValue({
      activePlan: null,
      plans: [],
      standaloneTemplates: [],
    }),
    getTemplateById: vi.fn(),
    createTemplate: vi.fn(),
    createRoutine: vi.fn(),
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

vi.mock('../../../hooks/useSettings', () => ({
  useSettings: () => ({
    formatWeight: (v: number) => `${Math.round(v)} kg`,
    formatTime: () => '18:00',
  }),
}));

function makeSession(withValidSetRpe: boolean): CompletedStrengthSession {
  return {
    id: 'session-auto-rpe',
    userId: 'u1',
    sportKey: 'strength',
    status: 'completed',
    startedAt: '2026-12-22T18:00:00.000Z',
    finishedAt: '2026-12-22T18:48:00.000Z',
    durationSeconds: 48 * 60,
    totalPausedSeconds: 0,
    totalSets: 5,
    completedSets: 5,
    totalReps: 50,
    totalVolumeKg: 2500,
    rpe: withValidSetRpe ? 8.4 : undefined,
    rpeSource: withValidSetRpe ? 'valid_sets_avg' : 'none',
    sRPE: withValidSetRpe ? 403 : null,
    createdAt: '2026-12-22T18:00:00.000Z',
    updatedAt: '2026-12-22T18:48:00.000Z',
    exercises: [
      {
        id: 'ex-1',
        exerciseKey: 'supino_reto',
        exerciseNameSnapshot: 'Supino Reto',
        primaryMuscleGroup: 'peito',
        order: 0,
        sets: [
          {
            id: 's-aq',
            setNumber: 1,
            status: 'completed',
            type: 'warmup',
            reps: 12,
            load: 40,
            loadUnit: 'kg',
            rpe: 5,
          },
          {
            id: 's-1',
            setNumber: 2,
            status: 'completed',
            type: 'working',
            reps: 10,
            load: 80,
            loadUnit: 'kg',
            rpe: withValidSetRpe ? 8 : undefined,
          },
          {
            id: 's-2',
            setNumber: 3,
            status: 'completed',
            type: 'working',
            reps: 10,
            load: 80,
            loadUnit: 'kg',
            rpe: withValidSetRpe ? 8.5 : undefined,
          },
          {
            id: 's-3',
            setNumber: 4,
            status: 'completed',
            type: 'working',
            reps: 10,
            load: 80,
            loadUnit: 'kg',
            rpe: withValidSetRpe ? 8.5 : undefined,
          },
          {
            id: 's-4',
            setNumber: 5,
            status: 'completed',
            type: 'working',
            reps: 10,
            load: 80,
            loadUnit: 'kg',
            rpe: withValidSetRpe ? 8.5 : undefined,
          },
        ],
      },
    ],
  };
}

describe('RPE Automático da Sessão — Frontend Components', () => {
  it('não renderiza seletor manual na revisão quando há RPE nas séries VL e exibe fórmula travada + CTA com AU', () => {
    const html = renderToStaticMarkup(
      <SessionSummary session={makeSession(true)} onSave={vi.fn()} onEdit={vi.fn()} />
    );

    expect(html).toContain('session-rpe-automatic-card');
    expect(html).toContain('AUTOMÁTICO');
    expect(html).toContain('8,4');
    expect(html).toContain('4 de 4 séries VL');
    expect(html).toContain('Ignoradas (AQ / PR):');
    expect(html).toContain('403 AU');
    expect(html).toContain('Salvar Sessão • 403 AU (RPE 8,4)');
    expect(html).not.toContain('session-rpe-fallback-card');
    expect(html).not.toContain('Sem RPE nas séries válidas');
  });

  it('renderiza fallback 1–10 e atalho para séries quando 0 séries VL têm RPE', () => {
    const html = renderToStaticMarkup(
      <SessionSummary session={makeSession(false)} onSave={vi.fn()} onEdit={vi.fn()} />
    );

    expect(html).toContain('session-rpe-fallback-card');
    expect(html).toContain('Sem RPE nas séries válidas');
    expect(html).toContain('Anotar RPE nas séries');
    expect(html).not.toContain('session-rpe-automatic-card');
  });

  it('renderiza preview em tempo real de Média RPE (VL) e sRPE no ActiveSessionHeader e pílula de RPE no SetRow', () => {
    const activeSession: ActiveStrengthSession = {
      id: 'active-1',
      userId: 'u1',
      sportKey: 'strength',
      status: 'active',
      startedAt: '2026-12-22T18:00:00.000Z',
      totalPausedSeconds: 0,
      lastActivityAt: '2026-12-22T18:30:00.000Z',
      clientVersion: 1,
      createdAt: '2026-12-22T18:00:00.000Z',
      updatedAt: '2026-12-22T18:30:00.000Z',
      exercises: makeSession(true).exercises,
    };

    const headerHtml = renderToStaticMarkup(
      <ActiveSessionHeader
        session={activeSession}
        elapsedSeconds={48 * 60}
        onPause={vi.fn()}
        onResume={vi.fn()}
        onFinish={vi.fn()}
      />
    );
    expect(headerHtml).toContain('Média RPE (VL):');
    expect(headerHtml).toContain('8,4');
    expect(headerHtml).toContain('403 AU');

    const rowHtml = renderToStaticMarkup(
      <SetRow
        set={activeSession.exercises[0].sets[2]}
        exerciseId="ex-1"
        onComplete={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
        onOpenRpePicker={vi.fn()}
      />
    );
    expect(rowHtml).toContain('8,5');
    expect(rowHtml).toContain('btn-rpe-s-2');
  });
});
