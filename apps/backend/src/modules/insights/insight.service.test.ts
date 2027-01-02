import { afterEach, describe, it, expect, vi } from 'vitest';
import mongoose from 'mongoose';

import {
  computeStrengthExerciseMetrics,
  getLocalDayStartUtc,
  getLocalWeekStartUtc,
  getUpcomingWorkouts,
  getValidGeminiModel,
  InsightService,
  PRIMARY_GEMINI_MODEL,
  aiProgressInsightSchema,
  insightService,
} from './insight.service.js';
import { InsightModel } from './insight.model.js';
import { UserSettingsModel } from '../settings/settings.model.js';
import { ActiveStrengthSessionModel } from '../strength/strength-session.model.js';
import {
  formatAiModelLabel,
  getAiModelMetadata,
  parseStrengthInsightContent,
  parseTelemetryInsightContent,
  telemetryInsightSchema,
} from '@pacelog/shared';
import { progressService } from '../progress/progress.service.js';
import { DailyReadinessModel } from '../readiness/readiness.model.js';
import { WeeklyScheduleModel } from '../schedule/schedule.model.js';
import { InjuryModel } from '../injuries/injury.model.js';
import { SessionModel } from '../sessions/session.model.js';
import { compareSportSessions } from '../progress/comparison/compare-sport-sessions.js';

afterEach(() => {
  vi.restoreAllMocks();
});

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
    expect(PRIMARY_GEMINI_MODEL).toBe('gemini-4-helium');
    expect(getValidGeminiModel(undefined)).toBe(PRIMARY_GEMINI_MODEL);
    expect(getValidGeminiModel('')).toBe(PRIMARY_GEMINI_MODEL);
    expect(getValidGeminiModel('   ')).toBe(PRIMARY_GEMINI_MODEL);
  });

  it('should preserve and trim explicit model names', () => {
    expect(getValidGeminiModel('  gemini-4-helium  ')).toBe('gemini-4-helium');
    expect(getValidGeminiModel('gemini-4-hydrogen')).toBe('gemini-4-hydrogen');
    expect(getValidGeminiModel('gemini-3.8-flash')).toBe('gemini-3.8-flash');
    expect(getValidGeminiModel('gemini-3.5-flash-lite')).toBe('gemini-3.5-flash-lite');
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

describe('shared telemetry insight contract', () => {
  const validInsight = {
    headline: 'Rounds em alta com esforço estável',
    verdictTag: 'progressao',
    executiveSummary: 'A duração aumentou mantendo a carga interna estável.',
    highlights: [
      { label: 'Rounds', status: 'up', detail: '12 vs 10 rounds no comparativo.' },
      { label: 'Duração', status: 'stable', detail: 'A duração média permaneceu estável.' },
    ],
    physiologyAndRecovery: ['Carga de 420 AU; fadiga moderada nas próximas 72h.', 'Sem lesões ativas registradas.'],
    actions: ['Mantenha 12 rounds com RPE até 7.', 'Descanse 90 s entre blocos técnicos.'],
  };

  it('parses structured JSON and fenced JSON without exposing the source JSON as legacy text', () => {
    expect(parseTelemetryInsightContent(JSON.stringify(validInsight))).toEqual({
      kind: 'structured',
      insight: telemetryInsightSchema.parse(validInsight),
    });
    expect(parseTelemetryInsightContent(`\`\`\`json\n${JSON.stringify(validInsight)}\n\`\`\``).kind)
      .toBe('structured');
    expect(parseTelemetryInsightContent('{"headline":"broken" }')).toEqual({
      kind: 'legacy',
      content: 'Esta análise antiga não pôde ser interpretada.',
      needsRefresh: true,
    });
  });

  it('preserves plain-text legacy insights and asks for refresh', () => {
    expect(parseTelemetryInsightContent('Sessão registrada. Continue acompanhando sua carga.')).toEqual({
      kind: 'legacy',
      content: 'Sessão registrada. Continue acompanhando sua carga.',
      needsRefresh: true,
    });
  });

  it('normalizes duplicate model names and hides fallback markers from visible labels', () => {
    const raw = 'GEMINI-3.5-FLASH-LITE (GEMINI-3.5-FLASH-LITE) [FALLBACK]';
    const label = formatAiModelLabel(raw);
    expect(label).toBe('GEMINI 3.5 FLASH LITE');
    expect(label).not.toContain('FALLBACK');
    expect(getAiModelMetadata(raw).isFallback).toBe(true);
  });

  it('accepts structured session, coach, and weekly output through the shared contract', () => {
    for (const verdictTag of ['progressao', 'pronto_para_intensidade', 'fadiga_alta'] as const) {
      expect(
        telemetryInsightSchema.parse({ ...validInsight, verdictTag }).verdictTag
      ).toBe(verdictTag);
    }
  });

  it('normaliza suavemente variações leves do Gemini (headline > 52, status warn e 3 itens em physiologyAndRecovery)', () => {
    const slightlyOffPayload = {
      headline: 'Progressão de +5.6% em ombros com alerta importante no tríceps amanhã',
      verdictTag: 'progressao',
      executiveSummary: 'Volume principal de ombros subiu 5.6% com RPE médio 8.4.',
      highlights: [
        { label: 'Ombros', status: 'up', detail: '4120 kg (+5.6%)' },
        { label: 'Fadiga', status: 'warn', detail: 'Tríceps 45%' },
      ],
      physiologyAndRecovery: [
        'Fadiga acumulada em 72h nos ombros e tríceps.',
        'Treino de Peito amanhã exige atenção ao tríceps.',
        'Terceiro bullet extra que antes quebrava o schema.',
      ],
      actions: [
        'Reduzir volume de tríceps amanhã.',
        'Priorizar sono e hidratação nas próximas 24h.',
      ],
    };

    const parsed = parseTelemetryInsightContent(JSON.stringify(slightlyOffPayload));
    expect(parsed.kind).toBe('structured');
    if (parsed.kind === 'structured') {
      expect(parsed.insight.headline.length).toBeLessThanOrEqual(52);
      expect(parsed.insight.highlights[1].status).toBe('down');
      expect(parsed.insight.physiologyAndRecovery).toHaveLength(2);
    }
  });
});

describe('sport session comparisons', () => {
  it('uses the boxing comparator and compares numeric custom-sport metrics neutrally', () => {
    const previous = {
      startedAt: new Date('2025-01-01'),
      metrics: { roundsCount: 8, punchesThrownEstimate: 300 },
    } as any;
    const current = {
      startedAt: new Date('2025-01-08'),
      metrics: { roundsCount: 10, punchesThrownEstimate: 350 },
    } as any;
    const boxing = compareSportSessions('boxing', [current], [previous]);
    expect(boxing.find((metric) => metric.key === 'roundsCount')?.status).toBe('improved');

    const custom = compareSportSessions(
      'custom_boxing_drills',
      [{ metrics: { drillCount: 6 } } as any],
      [{ metrics: { drillCount: 4 } } as any]
    );
    expect(custom).toEqual([
      expect.objectContaining({
        label: 'drill Count',
        currentValue: 6,
        baselineValue: 4,
        direction: 'neutral',
        status: 'changed',
      }),
    ]);
  });
});

describe('structured insight generation', () => {
  it('returns a parsed structured model response and records a clean model label', async () => {
    const service = new InsightService();
    const response = { text: JSON.stringify({
      headline: 'Rounds em alta com esforço estável',
      verdictTag: 'progressao',
      executiveSummary: 'A duração aumentou mantendo a carga interna estável.',
      highlights: [
        { label: 'Rounds', status: 'up', detail: '12 vs 10 rounds.' },
        { label: 'Duração', status: 'stable', detail: '45 min vs 45 min.' },
      ],
      physiologyAndRecovery: ['Carga interna de 420 AU.', 'Sem lesões ativas registradas.'],
      actions: ['Mantenha 12 rounds com RPE até 7.', 'Descanse 90 s entre blocos técnicos.'],
    }) };
    Object.assign(service, {
      ai: { models: { generateContent: vi.fn().mockResolvedValue(response) } },
    });
    const generate = (service as any).generateStructuredInsight.bind(service);
    const fallback = telemetryInsightSchema.parse({
      headline: 'Treino estável',
      verdictTag: 'manutencao',
      executiveSummary: 'A sessão manteve métricas estáveis.',
      highlights: [
        { label: 'Rounds', status: 'stable', detail: '12 rounds.' },
        { label: 'Duração', status: 'stable', detail: '45 min.' },
      ],
      physiologyAndRecovery: ['Carga interna controlada.', 'Sem lesões registradas.'],
      actions: ['Mantenha a técnica.', 'Registre o RPE no próximo treino.'],
    });
    const result = await generate('Boxe: comparar rounds e duração', fallback, 'Boxe test');
    expect(JSON.parse(result.content).headline).toBe('Rounds em alta com esforço estável');
  });

  it('builds a structured daily coach insight from readiness, schedule, fatigue, and injuries', async () => {
    const leanQuery = (value: unknown) => ({
      sort: () => ({ lean: async () => value }),
      lean: async () => value,
    });
    const findQuery = (value: unknown) => ({
      select: () => ({ lean: async () => value }),
    });
    vi.spyOn(DailyReadinessModel, 'findOne').mockReturnValue(leanQuery({
      readinessScore: 82,
      sleepHours: 8,
      energyLevel: 4,
      muscleRecovery: 4,
      bodyWeightKg: 72,
    }) as any);
    vi.spyOn(WeeklyScheduleModel, 'findOne').mockReturnValue(leanQuery({
      days: [],
    }) as any);
    vi.spyOn(InjuryModel, 'find').mockReturnValue(findQuery([]) as any);
    vi.spyOn(progressService, 'getMuscleFatigueMap').mockResolvedValue({
      generatedAt: new Date().toISOString(),
      regions: [{ region: 'ombros', fatigueScore: 20 }],
    } as any);
    vi.spyOn(progressService, 'getLoadTimeline').mockResolvedValue({
      current: { srpe: 800, sessionsCount: 4 },
      baseline: { fourWeekAvg: 700, lastWeek: 650 },
      weekly: [],
    } as any);
    vi.spyOn(SessionModel, 'find').mockReturnValue({
      sort: () => ({
        limit: () => ({
          select: () => ({ lean: async () => [] }),
        }),
      }),
    } as any);
    const service = new InsightService();
    Object.assign(service, { ai: null });
    const generate = (service as any).generateDailyCoachInsight.bind(service);

    const result = await generate('athlete-1');
    const parsed = telemetryInsightSchema.parse(JSON.parse(result.content));
    expect(parsed.highlights).toHaveLength(3);
    expect(parsed.executiveSummary).toContain('800 AU');
  });

  it('builds a structured weekly progress insight with load and sport comparisons', async () => {
    vi.spyOn(progressService, 'getComparison').mockResolvedValue({
      sports: [{
        sportKey: 'boxing',
        sportLabel: 'Boxe',
        primaryMetric: {
          label: 'Rounds',
          currentValue: 12,
          baselineValue: 10,
          status: 'improved',
        },
      }],
    } as any);
    vi.spyOn(progressService, 'getLoadTimeline').mockResolvedValue({
      current: { srpe: 900, sessionsCount: 5 },
      baseline: { fourWeekAvg: 700, lastWeek: 680 },
      weekly: [],
    } as any);
    vi.spyOn(progressService, 'getMuscleFatigueMap').mockResolvedValue({
      generatedAt: new Date().toISOString(),
      regions: [{ region: 'pernas', fatigueScore: 35 }],
    } as any);
    vi.spyOn(progressService, 'checkDeloadNeed').mockResolvedValue({
      needed: false,
      reasons: [],
      score: 0,
    });
    vi.spyOn(SessionModel, 'find').mockReturnValue({
      sort: () => ({
        limit: () => ({
          select: () => ({
            lean: async () => [{ sportKey: 'boxing' }, { sportKey: 'running' }],
          }),
        }),
      }),
    } as any);
    const service = new InsightService();
    Object.assign(service, { ai: null });
    const generate = (service as any).generateWeeklyProgressInsight.bind(service);

    const result = await generate('athlete-1');
    const parsed = telemetryInsightSchema.parse(JSON.parse(result.content));
    expect(parsed.highlights.some((item) => item.label.includes('Rounds'))).toBe(true);
    expect(parsed.executiveSummary).toContain('900 AU');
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

describe('InsightService — fuso horário, concorrência, fallback e séries em lb', () => {
  it('mantém o dia local correto às 22h BRT (01h UTC seguinte) no cache diário e em getUpcomingWorkouts', () => {
    // 2026-12-18T01:00:00.000Z = Quinta-feira 2026-12-17 22:00 em America/Sao_Paulo (UTC-3)
    const lateBrt = new Date('2026-12-18T01:00:00.000Z');
    const dayStartUtc = getLocalDayStartUtc('America/Sao_Paulo', lateBrt);
    expect(dayStartUtc.toISOString()).toBe('2026-12-17T03:00:00.000Z');

    // Quinta-feira = weekday 3 (0=seg..6=dom); Sexta = weekday 4
    const schedule = {
      days: [
        { weekday: 3, isRestDay: false, workouts: [{ sportKey: 'running', title: 'Corrida de Quinta' }] },
        { weekday: 4, isRestDay: false, workouts: [{ sportKey: 'boxing', title: 'Boxe de Sexta' }] },
      ],
    };
    const upcoming = getUpcomingWorkouts(schedule, 2, 'America/Sao_Paulo', lateBrt);
    expect(upcoming[0]).toMatchObject({ daysUntil: 0, title: 'Corrida de Quinta' });
    expect(upcoming[1]).toMatchObject({ daysUntil: 1, title: 'Boxe de Sexta' });
  });

  it('force=true em getDailyInsight apaga apenas registros do dia local atual preservando histórico de dias anteriores', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-18T01:00:00.000Z')); // 22:00 BRT de 17/12

    vi.spyOn(UserSettingsModel, 'findOne').mockReturnValue({
      select: () => ({ lean: async () => ({ timezone: 'America/Sao_Paulo' }) }),
    } as any);
    const deleteManySpy = vi.spyOn(InsightModel, 'deleteMany').mockResolvedValue({ deletedCount: 1 } as any);
    const findOneSpy = vi.spyOn(InsightModel, 'findOne').mockReturnValue({
      sort: async () => null,
    } as any);
    vi.spyOn(InsightModel, 'create').mockImplementation(async (doc: any) => ({
      _id: 'ins-1',
      ...doc,
      createdAt: new Date(),
      updatedAt: new Date(),
    }) as any);

    const service = new InsightService();
    vi.spyOn(service as any, 'generateDailyCoachInsight').mockResolvedValue({
      content: JSON.stringify({ ok: true }),
      modelUsed: undefined,
    });

    try {
      await service.getDailyInsight('u-tz', true);
      expect(deleteManySpy).toHaveBeenCalledTimes(1);
      const filter = deleteManySpy.mock.calls[0][0] as any;
      expect(filter.type).toBe('daily_coach');
      expect(filter.createdAt?.$gte).toBeInstanceOf(Date);
      expect(filter.createdAt.$gte.toISOString()).toBe('2026-12-17T03:00:00.000Z');
      expect(mongoose.sanitizeFilter(filter).createdAt.$gte).toEqual(filter.createdAt.$gte);
      const lookupFilter = mongoose.sanitizeFilter(findOneSpy.mock.calls[0][0] as any);
      expect(lookupFilter.createdAt.$gte).toBeInstanceOf(Date);
      expect(lookupFilter.createdAt.$gte.toISOString()).toBe('2026-12-17T03:00:00.000Z');
    } finally {
      vi.useRealTimers();
    }
  });

  it('deduplica chamadas concorrentes ao mesmo insight disparando apenas 1 chamada ao Gemini', async () => {
    vi.spyOn(UserSettingsModel, 'findOne').mockReturnValue({
      select: () => ({ lean: async () => ({ timezone: 'America/Sao_Paulo' }) }),
    } as any);
    vi.spyOn(InsightModel, 'findOne').mockReturnValue({
      sort: async () => null,
    } as any);
    vi.spyOn(InsightModel, 'create').mockImplementation(async (doc: any) => ({
      _id: 'ins-concurrent',
      ...doc,
      createdAt: new Date(),
      updatedAt: new Date(),
    }) as any);

    const service = new InsightService();
    const generateSpy = vi.spyOn(service as any, 'generateDailyCoachInsight').mockImplementation(
      async () => {
        await new Promise((r) => setTimeout(r, 20));
        return { content: '{"ok":true}', modelUsed: 'gemini-3.8-flash' };
      }
    );

    const [a, b] = await Promise.all([
      service.getDailyInsight('u-conc', false),
      service.getDailyInsight('u-conc', false),
    ]);

    expect(generateSpy).toHaveBeenCalledTimes(1);
    expect(a.id).toBe('ins-concurrent');
    expect(b.id).toBe('ins-concurrent');
  });

  it('fallback de strength com 0 exercícios passa no telemetryInsightSchema', async () => {
    const service = new InsightService();
    Object.assign(service, { ai: null });
    const generate = (service as any).generateStrengthInsightFromGemini.bind(service);

    const result = await generate(
      {
        startedAt: new Date('2026-12-17T10:00:00.000Z'),
        durationSeconds: 1800,
        totalVolumeKg: 0,
        rpe: 6,
        exercises: [],
      },
      null,
      {
        exerciseHistory: [],
        activeInjuries: [],
        fatigueMap: { regions: [] },
        upcomingStrengthWorkouts: [],
      }
    );

    const parsed = telemetryInsightSchema.parse(JSON.parse(result.content));
    expect(parsed.highlights.length).toBeGreaterThanOrEqual(2);
  });

  it('preserva o filtro temporal da sessão anterior com sanitizeFilter habilitado', async () => {
    const previousSanitizeFilter = mongoose.get('sanitizeFilter');
    mongoose.set('sanitizeFilter', true);
    const startedAt = new Date('2026-12-18T12:00:00.000Z');
    const previousSession = { id: 'previous-session' };
    const sort = vi.fn().mockResolvedValue(previousSession);
    const findOne = vi
      .spyOn(ActiveStrengthSessionModel, 'findOne')
      .mockReturnValue({ sort } as any);
    const service = new InsightService();

    try {
      const result = await (service as any).findPreviousMatchingStrengthSession('user-1', {
        templateId: 'template-1',
        startedAt,
      });

      expect(result).toBe(previousSession);
      expect(findOne).toHaveBeenCalledOnce();
      const filter = mongoose.sanitizeFilter(findOne.mock.calls[0][0] as any);
      expect(filter.startedAt.$lt).toEqual(startedAt);
    } finally {
      mongoose.set('sanitizeFilter', previousSanitizeFilter ?? false);
    }
  });

  it('resposta malformada do Gemini caindo em fallback determinístico não salva modelUsed do Gemini', async () => {
    const service = new InsightService();
    Object.assign(service, {
      ai: {
        models: {
          generateContent: vi.fn().mockResolvedValue({
            text: 'texto livre invalido sem json',
            modelVersion: 'gemini-3.8-flash',
          }),
        },
      },
    });

    const fallback = telemetryInsightSchema.parse({
      headline: 'Resumo determinístico',
      verdictTag: 'manutencao',
      executiveSummary: 'Resumo estável baseado apenas em dados reais.',
      highlights: [
        { label: 'Volume', status: 'stable', detail: '300 AU.' },
        { label: 'Duração', status: 'stable', detail: '45 min.' },
      ],
      physiologyAndRecovery: ['Sem sinal de sobrecarga.', 'Recuperação regular.'],
      actions: ['Mantenha consistência.', 'Registre o RPE.'],
    });

    const result = await (service as any).generateStructuredInsight(
      'prompt de teste',
      fallback,
      'Malformed test'
    );

    expect(result.modelUsed).toBeUndefined();
    expect(telemetryInsightSchema.parse(JSON.parse(result.content)).headline).toBe(
      'Resumo determinístico'
    );
  });

  it('contabiliza corretamente séries em lb em computeStrengthExerciseMetrics', () => {
    const lbExercise = {
      sets: [
        { status: 'completed', type: 'warmup', load: 45, loadUnit: 'lb', reps: 10 },
        { status: 'completed', type: 'working', load: 135, loadUnit: 'lb', reps: 8 },
        { status: 'completed', type: 'working', load: 155, loadUnit: 'lb', reps: 6 },
      ],
    };

    const metrics = computeStrengthExerciseMetrics(lbExercise);
    expect(metrics.unit).toBe('lb');
    expect(metrics.volume).toBe(135 * 8 + 155 * 6); // 2010 lb
    expect(metrics.bestLoad).toBe(155);
    expect(metrics.volumeKg).toBeCloseTo(2010 * 0.45359237, 0);
    expect(metrics.totalReps).toBe(14);
    expect(metrics.completedSets).toHaveLength(2);
  });

  it('serializa chamadas concorrentes force=false + force=true sobre o mesmo recurso sem corrida em deleteMany/Gemini', async () => {
    const events: string[] = [];
    let releaseCached!: () => void;
    const cachedGate = new Promise<void>((resolve) => {
      releaseCached = resolve;
    });

    vi.spyOn(UserSettingsModel, 'findOne').mockReturnValue({
      select: () => ({ lean: async () => ({ timezone: 'America/Sao_Paulo' }) }),
    } as any);
    vi.spyOn(InsightModel, 'deleteMany').mockImplementation((async () => {
      events.push('force:deleteMany');
      return { deletedCount: 1 };
    }) as any);
    vi.spyOn(InsightModel, 'findOne').mockReturnValue({
      sort: async () => null,
    } as any);
    let createCount = 0;
    vi.spyOn(InsightModel, 'create').mockImplementation(async (doc: any) => {
      createCount += 1;
      events.push(`create:${createCount}`);
      return {
        _id: `ins-${createCount}`,
        ...doc,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as any;
    });

    const service = new InsightService();
    let genCall = 0;
    vi.spyOn(service as any, 'generateDailyCoachInsight').mockImplementation(async () => {
      genCall += 1;
      const callNum = genCall;
      events.push(`gen:start:${callNum}`);
      if (callNum === 1) {
        await cachedGate;
      }
      events.push(`gen:end:${callNum}`);
      return { content: `{"run":${callNum}}`, modelUsed: undefined };
    });

    const pCached = service.getDailyInsight('u-race-force', false);
    const pForce = service.getDailyInsight('u-race-force', true);

    await new Promise((r) => setTimeout(r, 10));
    // Enquanto o cached (#1) segura o recurso, o force (#2) NÃO pode ter chamado deleteMany
    expect(events).toEqual(['gen:start:1']);

    releaseCached();
    const [resCached, resForce] = await Promise.all([pCached, pForce]);

    expect(resCached.id).toBe('ins-1');
    expect(resForce.id).toBe('ins-2');
    expect(events).toEqual([
      'gen:start:1',
      'gen:end:1',
      'create:1',
      'force:deleteMany',
      'gen:start:2',
      'gen:end:2',
      'create:2',
    ]);
  });

  it('formata data da sessão de força no fuso do atleta (22h BRT = 01h UTC seguinte mantém 17/12/2026)', async () => {
    const generateContent = vi.fn().mockResolvedValue({
      text: JSON.stringify({
        headline: 'Força consistente',
        verdictTag: 'retorno',
        executiveSummary: 'Sessão registrada no dia local correto.',
        highlights: [
          { label: 'Volume', status: 'stable', detail: '1000 kg.' },
          { label: 'Duração', status: 'stable', detail: '45 min.' },
        ],
        physiologyAndRecovery: ['Séries válidas controladas.', 'Sem fadiga elevada.'],
        actions: ['Mantenha progressão gradual.', 'Registre o RPE.'],
      }),
      modelVersion: 'gemini-3.8-flash',
    });

    const service = new InsightService();
    Object.assign(service, { ai: { models: { generateContent } } });

    await (service as any).generateStrengthInsightFromGemini(
      {
        startedAt: new Date('2026-12-18T01:00:00.000Z'), // 22:00 BRT de 17/12/2026
        durationSeconds: 2700,
        totalVolumeKg: 1000,
        rpe: 7,
        exercises: [],
      },
      null,
      {
        exerciseHistory: [],
        activeInjuries: [],
        fatigueMap: { regions: [] },
        upcomingStrengthWorkouts: [],
        timezone: 'America/Sao_Paulo',
      }
    );

    expect(generateContent).toHaveBeenCalledTimes(1);
    const promptSent: string = generateContent.mock.calls[0][0].contents;
    expect(promptSent).toContain('"date":"17/12/2026"');
    expect(promptSent).not.toContain('"date":"18/12/2026"');
  });

  it('calcula início da semana local (segunda 00h BRT) e reutiliza insight semanal quando não há nova sessão', async () => {
    vi.useFakeTimers();
    // Quarta-feira 2026-12-16 15:00 UTC (12:00 BRT) -> segunda local foi 2026-12-14T03:00:00.000Z
    vi.setSystemTime(new Date('2026-12-16T15:00:00.000Z'));

    const weekStart = getLocalWeekStartUtc('America/Sao_Paulo');
    expect(weekStart.toISOString()).toBe('2026-12-14T03:00:00.000Z');

    vi.spyOn(UserSettingsModel, 'findOne').mockReturnValue({
      select: () => ({ lean: async () => ({ timezone: 'America/Sao_Paulo' }) }),
    } as any);
    vi.spyOn(InsightModel, 'findOne').mockReturnValue({
      sort: async () => ({
        _id: 'weekly-mon',
        userId: 'u-week',
        type: 'weekly_progress',
        content: '{"headline":"Semana estável"}',
        modelUsed: 'gemini-4-hydrogen',
        createdAt: new Date('2026-12-14T12:00:00.000Z'), // segunda-feira
        updatedAt: new Date('2026-12-14T12:00:00.000Z'),
      }),
    } as any);
    vi.spyOn(SessionModel, 'findOne').mockReturnValue({
      select: () => ({ lean: async () => null }),
    } as any);
    vi.spyOn(ActiveStrengthSessionModel, 'findOne').mockReturnValue({
      select: () => ({ lean: async () => null }),
    } as any);

    const service = new InsightService();
    const generateSpy = vi.spyOn(service as any, 'generateWeeklyProgressInsight');

    try {
      const cached = await service.getWeeklyProgressInsight('u-week', false);
      expect(cached.id).toBe('weekly-mon');
      expect(generateSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('não duplica completedSets dentro de metrics no prompt de insight de musculação', async () => {
    const generateContent = vi.fn().mockResolvedValue({
      text: JSON.stringify({
        headline: 'Força em evolução',
        verdictTag: 'progressao',
        executiveSummary: 'Boa progressão no supino.',
        highlights: [
          { label: 'Supino', status: 'up', detail: '800 kg em 2 séries.' },
          { label: 'Duração', status: 'stable', detail: '45 min.' },
        ],
        physiologyAndRecovery: ['2 séries válidas.', 'Fadiga controlada.'],
        actions: ['Mantenha carga.', 'Registre o RPE.'],
      }),
    });

    const service = new InsightService();
    Object.assign(service, { ai: { models: { generateContent } } });

    await (service as any).generateStrengthInsightFromGemini(
      {
        startedAt: new Date('2026-12-18T12:00:00.000Z'),
        durationSeconds: 2700,
        totalVolumeKg: 800,
        rpe: 7,
        exercises: [
          {
            exerciseKey: 'supino_reto',
            exerciseNameSnapshot: 'Supino Reto',
            primaryMuscleGroup: 'peito',
            sets: [
              { status: 'completed', type: 'working', load: 80, loadUnit: 'kg', reps: 5, rpe: 8 },
              { status: 'completed', type: 'working', load: 80, loadUnit: 'kg', reps: 5, rpe: 8 },
            ],
          },
        ],
      },
      null,
      {
        exerciseHistory: [],
        activeInjuries: [],
        fatigueMap: { regions: [{ region: 'peito', fatigueScore: 40 }, { region: 'panturrilhas', fatigueScore: 0 }] },
        upcomingStrengthWorkouts: [],
        timezone: 'America/Sao_Paulo',
      }
    );

    const promptSent: string = generateContent.mock.calls[0][0].contents;
    expect(promptSent).toContain('"validSetsCount":2');
    expect(promptSent).not.toContain('"completedSets":[');
    expect(promptSent).not.toContain('"panturrilhas"');
  });
});
