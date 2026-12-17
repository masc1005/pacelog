import { describe, expect, it } from 'vitest';
import {
  applyFlexibleDurationMask,
  buildSessionMetrics,
  calculateRunningSplitsSummary,
  calculateSplitPaceSecondsPerKm,
  describeAutoSplitsPlan,
  generateSplitsFromSessionTotals,
  normalizeRunningSplits,
  parseFlexibleDurationToSeconds,
  parseSplitsBatchText,
  renumberRunningSplits,
  RunningSplitSchema,
  RunningSplitsArraySchema,
  telemetryInsightSchema,
  type RunningSplit,
} from '@pacelog/shared';
import { createSessionSchema } from '../../src/modules/sessions/session.schemas.js';
import { enrichRunningMetrics } from '../../src/modules/sessions/sport.rules.js';
import { compareRunning } from '../../src/modules/progress/comparison/compare-running.js';
import { InsightService } from '../../src/modules/insights/insight.service.js';

describe('Parciais de Corrida por Sessão (Running Splits Telemetry)', () => {
  describe('Validação Zod (RunningSplitSchema & RunningSplitsArraySchema)', () => {
    it('deve validar parcial completa e derivar paceSecondsPerKm exato (ex: 400m em 1:36 -> 4:00/km)', () => {
      const parsed = RunningSplitSchema.safeParse({
        order: 1,
        distanceMeters: 400,
        durationSeconds: 96,
        splitType: 'interval',
        avgHeartRate: 174,
        elevationGainM: -5,
        notes: 'Tiro forte na pista',
      });

      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.paceSecondsPerKm).toBe(240); // 4:00/km
        expect(parsed.data.splitType).toBe('interval');
        expect(parsed.data.avgHeartRate).toBe(174);
        expect(parsed.data.elevationGainM).toBe(-5);
        expect(parsed.data.notes).toBe('Tiro forte na pista');
      }
    });

    it('deve rejeitar limites inválidos (distância < 50m, tempo < 5s, FC fora de 60..230, nota > 80 chars, > 100 parciais)', () => {
      expect(
        RunningSplitSchema.safeParse({
          order: 1,
          distanceMeters: 40,
          durationSeconds: 20,
        }).success
      ).toBe(false);

      expect(
        RunningSplitSchema.safeParse({
          order: 1,
          distanceMeters: 1000,
          durationSeconds: 4,
        }).success
      ).toBe(false);

      expect(
        RunningSplitSchema.safeParse({
          order: 1,
          distanceMeters: 1000,
          durationSeconds: 300,
          avgHeartRate: 245,
        }).success
      ).toBe(false);

      expect(
        RunningSplitSchema.safeParse({
          order: 1,
          distanceMeters: 1000,
          durationSeconds: 300,
          elevationGainM: -600,
        }).success
      ).toBe(false);

      expect(
        RunningSplitSchema.safeParse({
          order: 1,
          distanceMeters: 1000,
          durationSeconds: 300,
          notes: 'x'.repeat(81),
        }).success
      ).toBe(false);

      const hundredAndOne = Array.from({ length: 101 }, (_, i) => ({
        order: i + 1,
        distanceMeters: 1000,
        durationSeconds: 300,
      }));
      expect(RunningSplitsArraySchema.safeParse(hundredAndOne).success).toBe(false);
    });

    it('mantém 100% de retrocompatibilidade em createSessionSchema (sem splits, com RunningSplit e com legado SplitMarker)', () => {
      const withoutSplits = createSessionSchema.safeParse({
        sportKey: 'running',
        rpe: 6,
        metrics: {
          distanceMeters: 5000,
          durationSeconds: 1500,
        },
      });
      expect(withoutSplits.success).toBe(true);

      const withNewSplits = createSessionSchema.safeParse({
        sportKey: 'running',
        rpe: 7,
        metrics: {
          distanceMeters: 5250,
          durationSeconds: 1575,
          splits: [
            { order: 1, distanceMeters: 1000, durationSeconds: 305 },
            { order: 2, distanceMeters: 250, durationSeconds: 70 },
          ],
        },
      });
      expect(withNewSplits.success).toBe(true);
      if (withNewSplits.success && withNewSplits.data.sportKey === 'running') {
        expect(withNewSplits.data.metrics.splits?.[0].paceSecondsPerKm).toBe(305);
        expect(withNewSplits.data.metrics.splits?.[1].paceSecondsPerKm).toBe(280);
      }
    });
  });

  describe('Telemetria Derivada (Estratégia, Melhor Parcial >= 300m, Consistência e Reconciliação)', () => {
    it('detecta Negative Split, Even Split e Positive Split (incluindo severo > +15s/km)', () => {
      const negativeSplits: RunningSplit[] = [
        { order: 1, distanceMeters: 1000, durationSeconds: 312, paceSecondsPerKm: 312 },
        { order: 2, distanceMeters: 1000, durationSeconds: 306, paceSecondsPerKm: 306 },
        { order: 3, distanceMeters: 1000, durationSeconds: 299, paceSecondsPerKm: 299 },
        { order: 4, distanceMeters: 1000, durationSeconds: 295, paceSecondsPerKm: 295 },
        { order: 5, distanceMeters: 1000, durationSeconds: 288, paceSecondsPerKm: 288 },
      ];
      const negSummary = calculateRunningSplitsSummary(negativeSplits, {
        distanceMeters: 5000,
        durationSeconds: 1500,
      });
      expect(negSummary.splitStrategy).toBe('negative_split');
      expect(negSummary.splitDeltaSecondsPerKm).toBeLessThanOrEqual(-3);
      expect(negSummary.fastestSplit?.order).toBe(5);
      expect(negSummary.slowestSplit?.order).toBe(1);
      expect(negSummary.reconciliation.isReconciled).toBe(true);

      const evenSplits: RunningSplit[] = [
        { order: 1, distanceMeters: 1000, durationSeconds: 300, paceSecondsPerKm: 300 },
        { order: 2, distanceMeters: 1000, durationSeconds: 301, paceSecondsPerKm: 301 },
        { order: 3, distanceMeters: 1000, durationSeconds: 299, paceSecondsPerKm: 299 },
        { order: 4, distanceMeters: 1000, durationSeconds: 300, paceSecondsPerKm: 300 },
      ];
      const evenSummary = calculateRunningSplitsSummary(evenSplits);
      expect(evenSummary.splitStrategy).toBe('even_split');
      expect(evenSummary.consistencyLevel).toBe('high');
      expect(evenSummary.paceStdDevSeconds).toBeLessThanOrEqual(6);

      const positiveSplits: RunningSplit[] = [
        { order: 1, distanceMeters: 1000, durationSeconds: 270, paceSecondsPerKm: 270 }, // 4:30
        { order: 2, distanceMeters: 1000, durationSeconds: 275, paceSecondsPerKm: 275 }, // 4:35
        { order: 3, distanceMeters: 1000, durationSeconds: 315, paceSecondsPerKm: 315 }, // 5:15
        { order: 4, distanceMeters: 1000, durationSeconds: 340, paceSecondsPerKm: 340 }, // 5:40
      ];
      const posSummary = calculateRunningSplitsSummary(positiveSplits);
      expect(posSummary.splitStrategy).toBe('positive_split');
      expect(posSummary.isSeverePositiveSplit).toBe(true);
      expect(posSummary.consistencyLevel).toBe('variable');
      expect(posSummary.paceStdDevSeconds).toBeGreaterThan(14);
    });

    it('desconsidera warmup, recovery e cooldown no cálculo de splitStrategy e consistência de tiros', () => {
      const intervalWorkout: RunningSplit[] = [
        { order: 1, distanceMeters: 1000, durationSeconds: 360, paceSecondsPerKm: 360, splitType: 'warmup' },
        { order: 2, distanceMeters: 400, durationSeconds: 96, paceSecondsPerKm: 240, splitType: 'interval' },
        { order: 3, distanceMeters: 200, durationSeconds: 75, paceSecondsPerKm: 375, splitType: 'recovery' },
        { order: 4, distanceMeters: 400, durationSeconds: 95, paceSecondsPerKm: 238, splitType: 'interval' },
        { order: 5, distanceMeters: 200, durationSeconds: 75, paceSecondsPerKm: 375, splitType: 'recovery' },
        { order: 6, distanceMeters: 400, durationSeconds: 92, paceSecondsPerKm: 230, splitType: 'interval' },
        { order: 7, distanceMeters: 1000, durationSeconds: 370, paceSecondsPerKm: 370, splitType: 'cooldown' },
      ];

      const summary = calculateRunningSplitsSummary(intervalWorkout);
      expect(summary.totalSplits).toBe(7);
      expect(summary.activeSplitsCount).toBe(3);
      expect(summary.splitStrategy).toBe('negative_split');
      expect(summary.fastestSplit?.order).toBe(6); // 400m @ 3:50/km
      expect(summary.slowestSplit?.order).toBe(2); // 400m @ 4:00/km (aquecimento/descanso ignorados)
      expect(summary.consistencyLevel).toBe('high');
    });

    it('não permite que parcial final curta (< 300m) roube o selo de Melhor Parcial, mas soma na distância/duração', () => {
      const splitsWithFinalSprint: RunningSplit[] = [
        { order: 1, distanceMeters: 1000, durationSeconds: 300, paceSecondsPerKm: 300 },
        { order: 2, distanceMeters: 1000, durationSeconds: 292, paceSecondsPerKm: 292 },
        { order: 3, distanceMeters: 200, durationSeconds: 42, paceSecondsPerKm: 210 }, // sprint 3:30/km em 200m
      ];

      const summary = calculateRunningSplitsSummary(splitsWithFinalSprint, {
        distanceMeters: 2000,
        durationSeconds: 600,
      });

      expect(summary.totalDistanceMeters).toBe(2200);
      expect(summary.totalDurationSeconds).toBe(634);
      expect(summary.fastestSplit?.order).toBe(2); // Km 2 (292s/km), ignorando os 200m finais
      expect(summary.reconciliation.distanceDiffMeters).toBe(200);
      expect(summary.reconciliation.durationDiffSeconds).toBe(34);
      expect(summary.reconciliation.isReconciled).toBe(false);
    });
  });

  describe('Atalhos UX: Auto-geração, Parser em Lote, Máscara mm:ss e Renumeração', () => {
    it('gera parciais automaticamente a partir da distância e duração (5,2 km em 26:00 -> 5×1km + 0,2km)', () => {
      const plan = describeAutoSplitsPlan(5200);
      expect(plan).toEqual({
        count: 6,
        label: 'Gerar 6 parciais (5×1km + 0,2km)',
      });

      const generated = generateSplitsFromSessionTotals(5200, 1560);
      expect(generated).toHaveLength(6);
      expect(generated.slice(0, 5).every((s) => s.distanceMeters === 1000 && s.durationSeconds === 300)).toBe(true);
      expect(generated[5]).toMatchObject({
        order: 6,
        distanceMeters: 200,
        durationSeconds: 60,
        paceSecondsPerKm: 300,
      });
    });

    it('faz parse em lote de tempos separados por vírgula/espaço/linha e distâncias customizadas', () => {
      const kmBatch = parseSplitsBatchText('5:12, 5:06\n4:59 455, 04:48');
      expect(kmBatch.invalidTokens).toEqual([]);
      expect(kmBatch.splits.map((s) => s.durationSeconds)).toEqual([312, 306, 299, 295, 288]);
      expect(kmBatch.splits.every((s) => s.distanceMeters === 1000)).toBe(true);

      const trackBatch = parseSplitsBatchText('400m 1:35 tiro, 200m 1:10 recup, 400m 1:34 tiro');
      expect(trackBatch.invalidTokens).toEqual([]);
      expect(trackBatch.splits).toHaveLength(3);
      expect(trackBatch.splits[0]).toMatchObject({
        order: 1,
        distanceMeters: 400,
        durationSeconds: 95,
        splitType: 'interval',
      });
      expect(trackBatch.splits[1]).toMatchObject({
        order: 2,
        distanceMeters: 200,
        durationSeconds: 70,
        splitType: 'recovery',
      });
    });

    it('aplica máscara inteligente mm:ss flexível (455 -> 4:55, 1230 -> 12:30 e backspace sobre ":")', () => {
      expect(applyFlexibleDurationMask('5', '')).toBe('5');
      expect(applyFlexibleDurationMask('51', '5')).toBe('51');
      expect(applyFlexibleDurationMask('512', '51')).toBe('5:12');
      expect(applyFlexibleDurationMask('1230', '1:23')).toBe('12:30');
      // Backspace logo após ":" em "5:12" vira "512" no DOM -> deve apagar o dígito anterior ("12") em vez de travar
      expect(applyFlexibleDurationMask('512', '5:12')).toBe('12');

      expect(parseFlexibleDurationToSeconds('4:55')).toBe(295);
      expect(parseFlexibleDurationToSeconds('04:55')).toBe(295);
      expect(parseFlexibleDurationToSeconds('455')).toBe(295);
      expect(parseFlexibleDurationToSeconds('12:30')).toBe(750);
    });

    it('renumera automaticamente order: 1..N ao remover uma parcial do meio e limpa splits vazios no enrichRunningMetrics', () => {
      const splits: RunningSplit[] = [
        { order: 1, distanceMeters: 1000, durationSeconds: 310, paceSecondsPerKm: 310 },
        { order: 2, distanceMeters: 1000, durationSeconds: 300, paceSecondsPerKm: 300 },
        { order: 3, distanceMeters: 1000, durationSeconds: 290, paceSecondsPerKm: 290 },
      ];
      const withoutMiddle = renumberRunningSplits(splits.filter((s) => s.order !== 2));
      expect(withoutMiddle.map((s) => s.order)).toEqual([1, 2]);
      expect(withoutMiddle[1].durationSeconds).toBe(290);

      const enriched = enrichRunningMetrics({
        distanceMeters: 2000,
        durationSeconds: 600,
        splits: [
          { order: 9, distanceMeters: 400, durationSeconds: 96, paceSecondsPerKm: 999 },
        ],
      });
      expect(enriched.splits?.[0]).toMatchObject({
        order: 1,
        distanceMeters: 400,
        durationSeconds: 96,
        paceSecondsPerKm: 240,
      });

      const cleared = enrichRunningMetrics({
        distanceMeters: 5000,
        durationSeconds: 1500,
        splits: [],
      });
      expect(cleared.splits).toBeUndefined();

      const built = buildSessionMetrics({
        sportKey: 'running',
        durationMinutes: 26,
        durationSecondsOverride: 1546,
        rpe: 7,
        metrics: {
          distanceKm: 5.2,
          splits: normalizeRunningSplits(splits),
        },
      });
      expect(built.ok).toBe(true);
      if (built.ok) {
        expect(built.metrics.durationSeconds).toBe(1546);
        expect(built.metrics.splits).toHaveLength(3);
      }
    });
  });

  describe('Integração com Comparador e Análise IA (compareRunning & InsightService)', () => {
    it('mantém compatibilidade com corridas antigas sem splits e adiciona evidência de splitStrategy quando presente', () => {
      const oldBaseline = [
        {
          durationSeconds: 1600,
          metrics: { distanceMeters: 5000, paceSecondsPerKm: 320 },
        },
      ] as any;

      const currentWithSplits = [
        {
          durationSeconds: 1500,
          metrics: {
            distanceMeters: 5000,
            paceSecondsPerKm: 300,
            splits: [
              { order: 1, distanceMeters: 1000, durationSeconds: 310, paceSecondsPerKm: 310 },
              { order: 2, distanceMeters: 1000, durationSeconds: 305, paceSecondsPerKm: 305 },
              { order: 3, distanceMeters: 1000, durationSeconds: 300, paceSecondsPerKm: 300 },
              { order: 4, distanceMeters: 1000, durationSeconds: 295, paceSecondsPerKm: 295 },
              { order: 5, distanceMeters: 1000, durationSeconds: 290, paceSecondsPerKm: 290 },
            ],
          },
        },
      ] as any;

      const result = compareRunning(currentWithSplits, oldBaseline);
      expect(result.primaryMetric?.status).toBe('improved');
      expect(result.evidence.some((e) => e.includes('Negative Split'))).toBe(true);
    });

    it('injeta telemetria determinística de parciais no insight estruturado de sessão de corrida', async () => {
      const service = new InsightService();
      Object.assign(service, { ai: null });
      const generateSessionInsight = (service as any).generateSessionInsightFromGemini.bind(service);

      const currentSession = {
        sportKey: 'running',
        startedAt: new Date('2026-12-16T07:00:00Z'),
        durationSeconds: 1500,
        rpe: 7,
        sessionalLoad: 175,
        metrics: {
          distanceMeters: 5000,
          paceSecondsPerKm: 300,
          splits: [
            { order: 1, distanceMeters: 1000, durationSeconds: 312, paceSecondsPerKm: 312 },
            { order: 2, distanceMeters: 1000, durationSeconds: 306, paceSecondsPerKm: 306 },
            { order: 3, distanceMeters: 1000, durationSeconds: 299, paceSecondsPerKm: 299 },
            { order: 4, distanceMeters: 1000, durationSeconds: 295, paceSecondsPerKm: 295 },
            { order: 5, distanceMeters: 1000, durationSeconds: 288, paceSecondsPerKm: 288 },
          ],
        },
        notes: 'Saída controlada e final forte',
      };

      const res = await generateSessionInsight(currentSession, null, {
        fatigueMap: { regions: [] },
        activeInjuries: [],
        upcomingWorkouts: [],
      });

      const parsed = telemetryInsightSchema.parse(JSON.parse(res.content));
      expect(parsed.highlights[0].label).toBe('Estratégia de ritmo');
      expect(parsed.highlights[0].detail).toContain('Negative Split');
      expect(calculateSplitPaceSecondsPerKm(1000, 288)).toBe(288);
    });

    it('envia runningSplitsTelemetry formatado em mm:ss/km, terço final, drift de FC e regras de revisão ao prompt do Gemini', async () => {
      const service = new InsightService();
      let capturedPrompt = '';
      Object.assign(service, {
        ai: {
          models: {
            generateContent: async (args: any) => {
              capturedPrompt = String(args.contents);
              return {
                text: JSON.stringify({
                  headline: 'Saída forte e perda no terço final',
                  verdictTag: 'tecnica',
                  executiveSummary:
                    'A corrida iniciou a 4:32/km nos dois primeiros kms e desacelerou para 5:30/km no terço final (+43s/km na 2ª metade).',
                  highlights: [
                    {
                      label: 'Estratégia de ritmo',
                      status: 'down',
                      detail:
                        'Positive Split (4:35/km → 5:18/km), com subida de +22m no Km 4 e oscilação ±24s/km.',
                    },
                    {
                      label: 'Duração',
                      status: 'stable',
                      detail: '25 min nesta sessão.',
                    },
                  ],
                  physiologyAndRecovery: [
                    'Drift cardíaco de +16 bpm entre o Km 1 e o Km 5 com RPE 8/10.',
                    'Sem lesões ativas registradas.',
                  ],
                  actions: [
                    'Inicie os primeiros 2 km entre 4:55/km e 5:00/km para fechar o terço final abaixo de 4:50/km.',
                    'Mantenha esforço constante nas subidas em vez de forçar o pace.',
                  ],
                }),
              };
            },
          },
        },
      });

      const generateSessionInsight = (service as any).generateSessionInsightFromGemini.bind(
        service
      );

      const sessionWithFadeAndHill = {
        sportKey: 'running',
        startedAt: new Date('2026-12-16T07:00:00Z'),
        durationSeconds: 1490,
        rpe: 8,
        sessionalLoad: 199,
        metrics: {
          distanceMeters: 5000,
          paceSecondsPerKm: 298,
          splits: [
            { order: 1, distanceMeters: 1000, durationSeconds: 270, paceSecondsPerKm: 270, avgHeartRate: 162 },
            { order: 2, distanceMeters: 1000, durationSeconds: 275, paceSecondsPerKm: 275, avgHeartRate: 168 },
            { order: 3, distanceMeters: 1000, durationSeconds: 295, paceSecondsPerKm: 295, avgHeartRate: 173 },
            { order: 4, distanceMeters: 1000, durationSeconds: 320, paceSecondsPerKm: 320, avgHeartRate: 176, elevationGainM: 22, notes: 'Subida longa' },
            { order: 5, distanceMeters: 1000, durationSeconds: 330, paceSecondsPerKm: 330, avgHeartRate: 178 },
          ],
        },
      };

      const res = await generateSessionInsight(sessionWithFadeAndHill, null, {
        fatigueMap: { regions: [] },
        activeInjuries: [],
        upcomingWorkouts: [],
      });

      expect(capturedPrompt).toContain('REVISÃO OBRIGATÓRIA DE PARCIAIS DA CORRIDA');
      expect(capturedPrompt).toContain('"splitStrategy":"positive_split"');
      expect(capturedPrompt).toContain('"initialTwoThirdsPace":"4:40/km"');
      expect(capturedPrompt).toContain('"finalThirdPace":"5:25/km"');
      expect(capturedPrompt).toContain('"heartRateDriftBpm":16');
      expect(capturedPrompt).toContain('"elevationGainM":22');
      expect(capturedPrompt).toContain('"pace":"4:30/km"');
      expect(JSON.parse(res.content).headline).toBe('Saída forte e perda no terço final');
    });
  });
});
