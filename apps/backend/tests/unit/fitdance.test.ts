import { describe, it, expect } from 'vitest';
import {
  calculateKcalPerMinute,
  calculateAvgMinutesPerSong,
  calculateFitDanceIntensityIndex,
  getGearImpact,
  getGearCategoriesForSession,
  estimateFitDanceShoeWearKm,
} from '@pacelog/shared';
import {
  enrichFitDanceMetrics,
  computePrimaryMetric,
} from '../../src/modules/sessions/sport.rules.js';
import {
  createFitDanceSessionSchema,
  createSessionSchema,
  updateSessionSchema,
} from '../../src/modules/sessions/session.schemas.js';
import { compareFitDance } from '../../src/modules/progress/comparison/compare-fitdance.js';
import { calculateFitDanceHistoricalBaseline } from '../../src/modules/progress/baseline.service.js';
import {
  extractSessionMetricValue,
  calculateGoalProgress,
} from '../../src/modules/goals/goal.rules.js';
import { applyFitDanceScheduleSafeguards } from '../../src/modules/schedule/schedule.service.js';
import { hasFitDanceSensitiveInjury } from '../../src/modules/injuries/fitdance-injury.rules.js';

describe('FitDance Rules, Schemas, Comparison & Integrations Unit Tests', () => {
  describe('Métricas Derivadas (@pacelog/shared)', () => {
    it('calcula kcalPerMinute e avgMinutesPerSong com precisão de 1 casa decimal', () => {
      expect(calculateKcalPerMinute(420, 50)).toBe(8.4);
      expect(calculateKcalPerMinute(0, 50)).toBe(0);
      expect(calculateKcalPerMinute(400, 0)).toBe(0);

      expect(calculateAvgMinutesPerSong(50, 14)).toBe(3.6);
      expect(calculateAvgMinutesPerSong(60, 15)).toBe(4);
      expect(calculateAvgMinutesPerSong(50, 0)).toBe(0);
    });

    it('classifica intensityIndex combinando avgHeartRate e RPE (Leve, Moderada, Intensa)', () => {
      expect(calculateFitDanceIntensityIndex(3, 108)).toBe('Leve');
      expect(calculateFitDanceIntensityIndex(6, 138)).toBe('Moderada');
      expect(calculateFitDanceIntensityIndex(9, 168)).toBe('Intensa');
      expect(calculateFitDanceIntensityIndex(8, undefined)).toBe('Intensa');
      expect(calculateFitDanceIntensityIndex(undefined, undefined)).toBeNull();
    });
  });

  describe('Enriquecimento e Métrica Primária (sport.rules.ts)', () => {
    it('enrichFitDanceMetrics injeta classFormat padrão e calcula métricas derivadas', () => {
      const enriched = enrichFitDanceMetrics(
        {
          caloriesBurned: 450,
          songsCount: 15,
          avgHeartRate: 152,
          choreographyMastery: 4,
        },
        3000,
        8
      );

      expect(enriched.classFormat).toBe('academy_class');
      expect(enriched.durationSeconds).toBe(3000);
      expect(enriched.kcalPerMinute).toBe(9);
      expect(enriched.avgMinutesPerSong).toBe(3.3);
      expect(enriched.intensityIndex).toBe('Intensa');
    });

    it('computePrimaryMetric prioriza kcalPerMinute e faz fallback para songsCount ou choreographyMastery', () => {
      const withCalories = computePrimaryMetric(
        'fitdance',
        { caloriesBurned: 450, songsCount: 14 },
        3000
      );
      expect(withCalories).toMatchObject({
        key: 'kcalPerMinute',
        value: 9,
        unit: 'kcal/min',
        direction: 'higher_is_better',
      });

      const withoutWatch = computePrimaryMetric(
        'fitdance',
        { songsCount: 14, choreographyMastery: 4 },
        3000
      );
      expect(withoutWatch).toMatchObject({
        key: 'songsCount',
        value: 14,
        unit: 'músicas',
      });

      const onlyMastery = computePrimaryMetric(
        'fitdance',
        { choreographyMastery: 5 },
        2700
      );
      expect(onlyMastery).toMatchObject({
        key: 'choreographyMastery',
        value: 5,
        unit: '/5',
      });
    });
  });

  describe('Validação Zod e Compatibilidade Offline PWA', () => {
    it('aceita sessão mínima (apenas duração + RPE + formato padrão) e payload da fila offline', () => {
      const minimalOfflinePayload = {
        clientUuid: '550e8400-e29b-41d4-a716-446655440000',
        sportKey: 'fitdance',
        startedAt: new Date().toISOString(),
        durationSeconds: 3000,
        rpe: 7,
        metrics: {
          classFormat: 'academy_class',
        },
      };

      const parsed = createSessionSchema.safeParse(minimalOfflinePayload);
      expect(parsed.success).toBe(true);
    });

    it('aceita sessão completa com smartwatch, músicas, passos, equipamento e edição offline', () => {
      const fullPayload = {
        clientUuid: '550e8400-e29b-41d4-a716-446655440001',
        sportKey: 'fitdance',
        startedAt: new Date().toISOString(),
        durationSeconds: 3600,
        rpe: 8,
        notes: 'Aulão especial de sexta — coreografia nova cravada!',
        metrics: {
          classFormat: 'masterclass_event',
          songsCount: 18,
          caloriesBurned: 580,
          avgHeartRate: 148,
          maxHeartRate: 182,
          stepsCount: 6400,
          choreographyMastery: 5,
          gearId: '65f000000000000000000001',
        },
      };

      expect(createFitDanceSessionSchema.safeParse(fullPayload).success).toBe(true);
      expect(
        updateSessionSchema.safeParse({
          durationSeconds: 3900,
          rpe: 9,
          metrics: fullPayload.metrics,
        }).success
      ).toBe(true);
    });

    it('rejeita maxHeartRate < avgHeartRate e valores negativos ou fora de faixa', () => {
      const invertedHr = createSessionSchema.safeParse({
        sportKey: 'fitdance',
        durationSeconds: 3000,
        rpe: 7,
        metrics: {
          classFormat: 'academy_class',
          avgHeartRate: 165,
          maxHeartRate: 140,
        },
      });
      expect(invertedHr.success).toBe(false);

      const negativeCalories = createSessionSchema.safeParse({
        sportKey: 'fitdance',
        durationSeconds: 3000,
        rpe: 7,
        metrics: {
          classFormat: 'home_video',
          caloriesBurned: -120,
        },
      });
      expect(negativeCalories.success).toBe(false);

      const outOfRangeSongs = createSessionSchema.safeParse({
        sportKey: 'fitdance',
        durationSeconds: 3000,
        rpe: 7,
        metrics: {
          classFormat: 'choreography_practice',
          songsCount: 95,
        },
      });
      expect(outOfRangeSongs.success).toBe(false);
    });
  });

  describe('Comparador vs. Linha de Base (compare-fitdance.ts & baseline.service.ts)', () => {
    it('compara kcal/min, músicas, domínio, duração e sRPE indicando evolução real', () => {
      const baselineSessions = [
        {
          durationSeconds: 2700,
          rpe: 6,
          sessionalLoad: 270,
          metrics: { caloriesBurned: 315, songsCount: 11, choreographyMastery: 3 },
        },
        {
          durationSeconds: 2700,
          rpe: 6,
          sessionalLoad: 270,
          metrics: { caloriesBurned: 325, songsCount: 12, choreographyMastery: 3 },
        },
        {
          durationSeconds: 3000,
          rpe: 7,
          sessionalLoad: 350,
          metrics: { caloriesBurned: 350, songsCount: 12, choreographyMastery: 3 },
        },
      ] as any;

      const currentSessions = [
        {
          durationSeconds: 3300,
          rpe: 7,
          sessionalLoad: 385,
          metrics: { caloriesBurned: 495, songsCount: 15, choreographyMastery: 4 },
        },
        {
          durationSeconds: 3600,
          rpe: 7,
          sessionalLoad: 420,
          metrics: { caloriesBurned: 540, songsCount: 16, choreographyMastery: 5 },
        },
        {
          durationSeconds: 3600,
          rpe: 8,
          sessionalLoad: 480,
          metrics: { caloriesBurned: 555, songsCount: 16, choreographyMastery: 5 },
        },
      ] as any;

      const hist = calculateFitDanceHistoricalBaseline(baselineSessions);
      expect(hist.kcalPerMinute).toBeGreaterThan(6.5);
      expect(hist.songsCount).toBeCloseTo(11.67, 1);

      const comp = compareFitDance(currentSessions, baselineSessions);
      expect(comp.primaryMetric?.key).toBe('kcalPerMinute');
      expect(comp.primaryMetric?.status).toBe('improved');
      expect(comp.secondaryMetrics.map((m) => m.key)).toEqual(
        expect.arrayContaining([
          'songsCount',
          'choreographyMastery',
          'durationMinutes',
          'srpeLoad',
        ])
      );
      expect(comp.evidence.length).toBeGreaterThan(0);
    });
  });

  describe('Metas, Equipamentos, Lesões e Agenda IA', () => {
    it('suporta metas de frequência semanal, tempo ativo e calorias acumuladas', () => {
      const sessions = [
        {
          id: 'fd-1',
          startedAt: new Date(),
          sportKey: 'fitdance' as const,
          durationSeconds: 3600,
          metrics: { caloriesBurned: 450 },
        },
        {
          id: 'fd-2',
          startedAt: new Date(),
          sportKey: 'fitdance' as const,
          durationSeconds: 3600,
          metrics: { caloriesBurned: 500 },
        },
        {
          id: 'fd-3',
          startedAt: new Date(),
          sportKey: 'fitdance' as const,
          durationSeconds: 3600,
          metrics: { caloriesBurned: 480 },
        },
      ];

      expect(extractSessionMetricValue(sessions[0], 'calories_kcal')).toBe(450);

      const calGoal = calculateGoalProgress(
        {
          scope: 'sport',
          sportKey: 'fitdance',
          metricType: 'calories_kcal',
          targetValue: 1200,
          unit: 'kcal',
        },
        sessions
      );
      expect(calGoal.currentValue).toBe(1430);
      expect(calGoal.isAchieved).toBe(true);

      const minGoal = calculateGoalProgress(
        {
          scope: 'sport',
          sportKey: 'fitdance',
          metricType: 'duration_minutes',
          targetValue: 180,
          unit: 'min',
        },
        sessions
      );
      expect(minGoal.currentValue).toBe(180);
      expect(minGoal.isAchieved).toBe(true);
    });

    it('contabiliza desgaste de tênis de treino/dança por sessão e estimativa equivalente em km', () => {
      expect(getGearCategoriesForSession('fitdance')).toEqual([
        'training_shoe',
        'running_shoe',
      ]);
      expect(estimateFitDanceShoeWearKm(6000, undefined)).toBe(4.5);
      expect(estimateFitDanceShoeWearKm(undefined, 3000)).toBe(3);

      const impact = getGearImpact('fitdance', {
        gearId: 'shoe-dance-1',
        stepsCount: 6000,
        durationSeconds: 3000,
      });
      expect(impact).toEqual({
        gearId: 'shoe-dance-1',
        km: 4.5,
        sessions: 1,
        rounds: 0,
      });
    });

    it('emite alerta de adaptação em joelho/tornozelo/panturrilha (severity >= 5) e aviso de interferência pós-masterclass', () => {
      expect(
        hasFitDanceSensitiveInjury([{ region: 'joelho_direito', severity: 6, status: 'active' }])
      ).toBe(true);
      expect(
        hasFitDanceSensitiveInjury([{ region: 'ombro', severity: 7, status: 'active' }])
      ).toBe(false);

      const rawDays = Array.from({ length: 7 }, (_, weekday) => ({
        weekday,
        isRestDay: weekday > 1,
        workouts:
          weekday === 0
            ? [
                {
                  id: 'w-fd',
                  sportKey: 'fitdance' as const,
                  title: 'Aulão Masterclass FitDance',
                  targetDurationMinutes: 80,
                },
              ]
            : weekday === 1
              ? [
                  {
                    id: 'w-leg',
                    sportKey: 'strength' as const,
                    title: 'Treino de Pernas / Inferiores',
                    targetDurationMinutes: 50,
                  },
                ]
              : [],
      }));

      const safeguarded = applyFitDanceScheduleSafeguards(rawDays, {
        activeInjuries: [{ region: 'tornozelo', severity: 5, status: 'active' }],
      });

      expect(safeguarded[0].workouts[0].notes).toContain('adapte saltos e agachamentos');
      expect(safeguarded[1].workouts[0].notes).toContain('Aviso de interferência');
    });
  });
});
