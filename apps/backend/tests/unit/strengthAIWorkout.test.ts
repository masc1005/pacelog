import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buildSevenDayActivityContext,
  mapInjuryRegionToBlockedMuscleGroups,
  parseAiJsonResponse,
  selectExercisesBalanced,
  StrengthAIService,
  type CatalogExerciseItem,
} from '../../src/modules/strength/strength-ai.service.js';
import { INJURY_REGIONS } from '@pacelog/shared';
import { ExerciseModel } from '../../src/modules/strength/exercise.model.js';
import { ActiveStrengthSessionModel } from '../../src/modules/strength/strength-session.model.js';
import { StrengthRoutineModel } from '../../src/modules/strength/strength-routine.model.js';
import { SessionModel } from '../../src/modules/sessions/session.model.js';
import { DailyReadinessModel } from '../../src/modules/readiness/readiness.model.js';
import { UserSettingsModel } from '../../src/modules/settings/settings.model.js';
import { UserSportModel } from '../../src/modules/settings/userSport.model.js';
import { WeeklyScheduleModel } from '../../src/modules/schedule/schedule.model.js';
import { InjuryModel } from '../../src/modules/injuries/injury.model.js';
import { progressService } from '../../src/modules/progress/progress.service.js';

const NOW = new Date('2026-11-19T12:00:00.000Z');
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 60 * 60 * 1000);

const SAMPLE_CATALOG: CatalogExerciseItem[] = [
  { key: 'supino_reto_barra', name: 'Supino Reto (Barra)', primaryMuscleGroup: 'peito', secondaryMuscleGroups: ['ombros', 'triceps'], equipment: 'barra', type: 'compound' },
  { key: 'supino_inclinado_halteres', name: 'Supino Inclinado (Halteres)', primaryMuscleGroup: 'peito', secondaryMuscleGroups: ['ombros', 'triceps'], equipment: 'halteres', type: 'compound' },
  { key: 'crucifixo_maquina', name: 'Crucifixo (Máquina)', primaryMuscleGroup: 'peito', secondaryMuscleGroups: [], equipment: 'maquina', type: 'isolation' },
  { key: 'desenvolvimento_halteres', name: 'Desenvolvimento (Halteres)', primaryMuscleGroup: 'ombros', secondaryMuscleGroups: ['triceps'], equipment: 'halteres', type: 'compound' },
  { key: 'elevacao_lateral_halteres', name: 'Elevação Lateral (Halteres)', primaryMuscleGroup: 'ombros', secondaryMuscleGroups: [], equipment: 'halteres', type: 'isolation' },
  { key: 'triceps_corda_polia', name: 'Tríceps Corda (Polia)', primaryMuscleGroup: 'triceps', secondaryMuscleGroups: [], equipment: 'cabo', type: 'isolation' },
  { key: 'puxada_frente_polia', name: 'Puxada Frente (Polia)', primaryMuscleGroup: 'costas', secondaryMuscleGroups: ['biceps'], equipment: 'cabo', type: 'compound' },
  { key: 'remada_curvada_barra', name: 'Remada Curvada (Barra)', primaryMuscleGroup: 'costas', secondaryMuscleGroups: ['biceps'], equipment: 'barra', type: 'compound' },
  { key: 'remada_baixa_triangulo', name: 'Remada Baixa (Triângulo)', primaryMuscleGroup: 'costas', secondaryMuscleGroups: ['biceps'], equipment: 'cabo', type: 'compound' },
  { key: 'rosca_direta_barra', name: 'Rosca Direta (Barra)', primaryMuscleGroup: 'biceps', secondaryMuscleGroups: [], equipment: 'barra', type: 'isolation' },
  { key: 'rosca_martelo_halteres', name: 'Rosca Martelo (Halteres)', primaryMuscleGroup: 'biceps', secondaryMuscleGroups: [], equipment: 'halteres', type: 'isolation' },
  { key: 'agachamento_livre', name: 'Agachamento Livre (Barra)', primaryMuscleGroup: 'quadriceps', secondaryMuscleGroups: ['gluteos'], equipment: 'barra', type: 'compound' },
  { key: 'leg_press_45', name: 'Leg Press 45°', primaryMuscleGroup: 'quadriceps', secondaryMuscleGroups: ['gluteos'], equipment: 'maquina', type: 'compound' },
  { key: 'stiff_barra', name: 'Stiff (Barra)', primaryMuscleGroup: 'posteriores', secondaryMuscleGroups: ['gluteos'], equipment: 'barra', type: 'compound' },
  { key: 'elevacao_pelvica', name: 'Elevação Pélvica', primaryMuscleGroup: 'gluteos', secondaryMuscleGroups: ['posteriores'], equipment: 'barra', type: 'compound' },
  { key: 'panturrilha_em_pe', name: 'Panturrilha em Pé', primaryMuscleGroup: 'panturrilhas', secondaryMuscleGroups: [], equipment: 'maquina', type: 'isolation' },
];

const CATALOG_BY_KEY = new Map(SAMPLE_CATALOG.map((c) => [c.key, c]));

describe('StrengthAI 7-Day Multi-Sport Activity Analysis', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('buildSevenDayActivityContext', () => {
    it('considera atividades multiesportivas e musculação dos últimos 7 dias e ignora sessões com mais de 7 dias', () => {
      const ctx = buildSevenDayActivityContext({
        strengthSessions: [
          {
            _id: 'str-1',
            startedAt: hoursAgo(20),
            finishedAt: hoursAgo(19),
            durationSeconds: 3000,
            rpe: 8,
            exercises: [
              {
                exerciseKey: 'supino_reto_barra',
                primaryMuscleGroup: 'peito',
                sets: [{ status: 'completed' }, { status: 'completed' }, { status: 'completed' }, { status: 'completed' }],
              },
              {
                exerciseKey: 'triceps_corda_polia',
                primaryMuscleGroup: 'triceps',
                sets: [{ status: 'completed' }, { status: 'completed' }, { status: 'completed' }],
              },
            ],
          },
          {
            // Mais antiga que 7 dias -> deve ser ignorada na análise de 7 dias
            _id: 'str-old',
            startedAt: hoursAgo(200),
            finishedAt: hoursAgo(199),
            durationSeconds: 3600,
            rpe: 9,
            exercises: [
              {
                exerciseKey: 'puxada_frente_polia',
                primaryMuscleGroup: 'costas',
                sets: [{ status: 'completed' }, { status: 'completed' }, { status: 'completed' }],
              },
            ],
          },
        ],
        generalSessions: [
          {
            // Sessão sincronizada com ActiveStrengthSessionModel (mesmo _id) -> não deve duplicar
            _id: 'str-1',
            sportKey: 'strength',
            startedAt: hoursAgo(20),
            durationSeconds: 3000,
            rpe: 8,
            sessionalLoad: 400,
          },
          {
            _id: 'run-1',
            sportKey: 'running',
            startedAt: hoursAgo(44),
            durationSeconds: 2700,
            rpe: 7,
            sessionalLoad: 315,
            metrics: { distanceMeters: 8500, runningType: 'base' },
          },
          {
            // Mais antiga que 7 dias -> ignorada
            _id: 'run-old',
            sportKey: 'running',
            startedAt: hoursAgo(180),
            durationSeconds: 3600,
            rpe: 8,
            sessionalLoad: 480,
          },
        ],
        catalogByKey: CATALOG_BY_KEY,
        timezone: 'America/Bahia',
        now: NOW,
      });

      expect(ctx.totalSessions).toBe(2);
      expect(ctx.strengthSessionsCount).toBe(1);
      expect(ctx.otherSportsSessionsCount).toBe(1);
      expect(ctx.sportsPracticed).toEqual(['Musculação', 'Corrida']);
      expect(ctx.activityLines.some((l) => l.includes('Corrida (8.5 km, base)'))).toBe(true);
      expect(ctx.activityLines.some((l) => l.includes('Musculação'))).toBe(true);
      // Peito foi estimulado recentemente e Corrida impactou pernas -> Pull (Costas e Bíceps) vence
      expect(ctx.recommendedSplitName).toContain('Pull');
      expect(ctx.recommendedMuscles).toEqual(expect.arrayContaining(['costas', 'biceps']));
    });

    it('evita pernas quando atleta só fez corrida e futebol nos últimos dias, mesmo sem musculação recente', () => {
      const ctx = buildSevenDayActivityContext({
        strengthSessions: [],
        generalSessions: [
          {
            _id: 'foot-1',
            sportKey: 'football',
            startedAt: hoursAgo(16),
            durationSeconds: 4200,
            rpe: 8,
            sessionalLoad: 560,
            metrics: { matchType: 'society_7' },
          },
          {
            _id: 'run-2',
            sportKey: 'running',
            startedAt: hoursAgo(40),
            durationSeconds: 2400,
            rpe: 7,
            sessionalLoad: 280,
            metrics: { distanceMeters: 7000 },
          },
        ],
        catalogByKey: CATALOG_BY_KEY,
        now: NOW,
      });

      expect(ctx.totalSessions).toBe(2);
      expect(ctx.highImpactLowerCount).toBe(2);
      expect(ctx.muscleReadinessMap.quadriceps.sportImpactSessionsCount).toBe(2);
      expect(ctx.muscleReadinessMap.quadriceps.recoveryReadinessScore).toBeLessThan(
        ctx.muscleReadinessMap.peito.recoveryReadinessScore
      );
      expect(ctx.recommendedSplitName).not.toContain('Legs');
      expect(
        ctx.recommendedMuscles.some((m) => ['peito', 'costas', 'ombros', 'biceps', 'triceps'].includes(m))
      ).toBe(true);
    });

    it('prioriza inferiores quando atleta teve treino de boxe ontem e superiores antes', () => {
      const ctx = buildSevenDayActivityContext({
        strengthSessions: [
          {
            _id: 'str-push',
            startedAt: hoursAgo(72),
            finishedAt: hoursAgo(71),
            durationSeconds: 3000,
            rpe: 7,
            exercises: [
              {
                exerciseKey: 'supino_reto_barra',
                primaryMuscleGroup: 'peito',
                sets: [{ status: 'completed' }, { status: 'completed' }, { status: 'completed' }],
              },
            ],
          },
        ],
        generalSessions: [
          {
            _id: 'box-1',
            sportKey: 'boxing',
            startedAt: hoursAgo(18),
            durationSeconds: 3600,
            rpe: 8,
            sessionalLoad: 480,
            metrics: { roundsCount: 10 },
          },
        ],
        catalogByKey: CATALOG_BY_KEY,
        now: NOW,
      });

      expect(ctx.highImpactUpperCount).toBe(1);
      expect(ctx.muscleReadinessMap.ombros.impactingSports).toContain('Boxe');
      expect(ctx.muscleReadinessMap.costas.impactingSports).toContain('Boxe');
      expect(ctx.recommendedSplitName).toContain('Legs');
    });
  });

  describe('selectExercisesBalanced', () => {
    it('distribui exercícios entre os grupamentos alvo e posiciona compostos antes dos isoladores', () => {
      const picked = selectExercisesBalanced({
        candidateExercises: SAMPLE_CATALOG,
        targetMuscles: ['peito', 'ombros', 'triceps'],
        targetCount: 5,
      });

      expect(picked).toHaveLength(5);
      const muscles = new Set(picked.map((e) => e.primaryMuscleGroup));
      expect(muscles.has('peito')).toBe(true);
      expect(muscles.has('ombros')).toBe(true);
      expect(muscles.has('triceps')).toBe(true);

      // Todos os compostos devem aparecer antes de qualquer isolador
      const firstIsolationIdx = picked.findIndex((e) => e.type !== 'compound');
      const lastCompoundIdx = picked.map((e) => e.type).lastIndexOf('compound');
      if (firstIsolationIdx !== -1 && lastCompoundIdx !== -1) {
        expect(lastCompoundIdx).toBeLessThan(firstIsolationIdx);
      }
    });
  });

  describe('StrengthAIService.generateWorkout', () => {
    it('no fallback determinístico, escolhe grupamentos recuperados nos últimos 7 dias e preserva cargas fantasma > 7 dias', async () => {
      vi.spyOn(ExerciseModel, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue(SAMPLE_CATALOG),
      } as any);

      vi.spyOn(ActiveStrengthSessionModel, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue([
              {
                _id: 'str-recent',
                startedAt: new Date(Date.now() - 20 * 60 * 60 * 1000),
                finishedAt: new Date(Date.now() - 19 * 60 * 60 * 1000),
                durationSeconds: 2700,
                rpe: 8,
                exercises: [
                  {
                    exerciseKey: 'supino_reto_barra',
                    primaryMuscleGroup: 'peito',
                    sets: [{ status: 'completed', reps: 10, load: 80, loadUnit: 'kg' }],
                  },
                ],
              },
              {
                // Treino de costas há 10 dias (fora da janela de 7d para fadiga, mas válido para carga fantasma!)
                _id: 'str-10d',
                startedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
                finishedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000 + 3600000),
                durationSeconds: 3600,
                rpe: 7,
                exercises: [
                  {
                    exerciseKey: 'puxada_frente_polia',
                    primaryMuscleGroup: 'costas',
                    sets: [{ status: 'completed', reps: 10, load: 65, loadUnit: 'kg' }],
                  },
                ],
              },
            ]),
          }),
        }),
      } as any);

      vi.spyOn(SessionModel, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([
            {
              _id: 'run-yesterday',
              sportKey: 'running',
              startedAt: new Date(Date.now() - 26 * 60 * 60 * 1000),
              durationSeconds: 3000,
              rpe: 7,
              sessionalLoad: 350,
              metrics: { distanceMeters: 10000 },
            },
          ]),
        }),
      } as any);

      vi.spyOn(DailyReadinessModel, 'findOne').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue(null),
        }),
      } as any);

      vi.spyOn(UserSettingsModel, 'findOne').mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({ timezone: 'America/Bahia' }),
        }),
      } as any);

      vi.spyOn(progressService, 'getMuscleFatigueMap').mockResolvedValue({
        generatedAt: new Date().toISOString(),
        regions: [],
      });

      const service = new StrengthAIService();
      (service as any).ai = null; // força fallback determinístico

      const result = await service.generateWorkout('user-1', {
        durationMinutes: 45,
        goal: 'hypertrophy',
      });

      expect(result.modelUsed).toBe('deterministic-fallback');
      expect(result.name).toContain('Pull');
      expect(result.rationale).toContain('7 dias');
      expect(result.rationale).toContain('Corrida');

      const puxada = result.exercises.find((e) => e.exerciseKey === 'puxada_frente_polia');
      expect(puxada).toBeDefined();
      expect(puxada?.sets[0].load).toBe(65);
    });

    it('envia resumo e atividades multiesportivas dos últimos 7 dias no prompt do Gemini', async () => {
      vi.spyOn(ExerciseModel, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue(SAMPLE_CATALOG),
      } as any);

      vi.spyOn(ActiveStrengthSessionModel, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue([]),
          }),
        }),
      } as any);

      vi.spyOn(SessionModel, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([
            {
              _id: 'foot-recent',
              sportKey: 'football',
              startedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
              durationSeconds: 3600,
              rpe: 8,
              sessionalLoad: 480,
              metrics: { matchType: 'futsal' },
            },
            {
              _id: 'swim-recent',
              sportKey: 'swimming',
              startedAt: new Date(Date.now() - 72 * 60 * 60 * 1000),
              durationSeconds: 2400,
              rpe: 6,
              sessionalLoad: 240,
              metrics: { totalDistanceMeters: 1500 },
            },
          ]),
        }),
      } as any);

      vi.spyOn(DailyReadinessModel, 'findOne').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue(null),
        }),
      } as any);

      vi.spyOn(UserSettingsModel, 'findOne').mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({ timezone: 'America/Bahia' }),
        }),
      } as any);

      vi.spyOn(progressService, 'getMuscleFatigueMap').mockResolvedValue({
        generatedAt: new Date().toISOString(),
        regions: [],
      });

      const generateContentMock = vi.fn().mockResolvedValue({
        text: JSON.stringify({
          name: 'Push Recuperação',
          description: 'Foco em superiores preservando inferiores após futebol',
          rationale: 'Considerando o futebol há 1 dia e a natação há 3 dias, focamos em peito e tríceps.',
          exercises: [
            { exerciseKey: 'supino_reto_barra', setsCount: 4, targetReps: 10, restSeconds: 90 },
            { exerciseKey: 'triceps_corda_polia', setsCount: 3, targetReps: 12, restSeconds: 60 },
          ],
        }),
        modelVersion: 'mock-gemini',
      });

      const service = new StrengthAIService();
      (service as any).ai = {
        models: {
          generateContent: generateContentMock,
        },
      };

      const result = await service.generateWorkout('user-1', {
        durationMinutes: 45,
        goal: 'hypertrophy',
      });

      expect(generateContentMock).toHaveBeenCalledTimes(1);
      const calledPrompt: string = generateContentMock.mock.calls[0][0].contents;
      expect(calledPrompt).toContain('ÚLTIMOS 7 DIAS');
      expect(calledPrompt).toContain('Futebol (futsal)');
      expect(calledPrompt).toContain('Natação (1500 m)');
      expect(result.name).toBe('Push Recuperação');
      expect(result.exercises.map((e) => e.exerciseKey)).toEqual([
        'supino_reto_barra',
        'triceps_corda_polia',
      ]);
    });

    it('mapeia todos os slugs reais de InjuryRegion para grupos musculares do catálogo', () => {
      for (const region of INJURY_REGIONS) {
        const mapped = mapInjuryRegionToBlockedMuscleGroups(region);
        expect(mapped.length).toBeGreaterThan(0);
      }

      expect(mapInjuryRegionToBlockedMuscleGroups('ombro')).toEqual(['ombros']);
      expect(mapInjuryRegionToBlockedMuscleGroups('joelho')).toEqual(
        expect.arrayContaining(['quadriceps', 'posteriores', 'gluteos'])
      );
      expect(mapInjuryRegionToBlockedMuscleGroups('posterior_de_coxa')).toEqual(['posteriores']);
      expect(mapInjuryRegionToBlockedMuscleGroups('peitoral')).toEqual(['peito']);
      expect(mapInjuryRegionToBlockedMuscleGroups('costas_dorsal')).toEqual(['costas']);
      expect(mapInjuryRegionToBlockedMuscleGroups('panturrilha')).toEqual(['panturrilhas']);
      expect(mapInjuryRegionToBlockedMuscleGroups('cotovelo')).toEqual(
        expect.arrayContaining(['triceps', 'biceps', 'antebraco', 'antebracos'])
      );
      expect(mapInjuryRegionToBlockedMuscleGroups('punho')).toEqual(
        expect.arrayContaining(['antebraco', 'antebracos'])
      );
      expect(mapInjuryRegionToBlockedMuscleGroups('trapezio')).toEqual(
        expect.arrayContaining(['costas', 'ombros'])
      );
    });

    it('não bloqueia catálogo para lesão leve (severity < 5 e soreness_doms), mas bloqueia para severity >= 5 ou categoria crítica', async () => {
      const mockCommon = (injuries: any[]) => {
        vi.spyOn(ExerciseModel, 'find').mockReturnValue({
          lean: vi.fn().mockResolvedValue(SAMPLE_CATALOG),
        } as any);
        vi.spyOn(ActiveStrengthSessionModel, 'find').mockReturnValue({
          sort: vi.fn().mockReturnValue({
            limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }),
          }),
        } as any);
        vi.spyOn(SessionModel, 'find').mockReturnValue({
          sort: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }),
        } as any);
        vi.spyOn(DailyReadinessModel, 'findOne').mockReturnValue({
          sort: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(null) }),
        } as any);
        vi.spyOn(UserSettingsModel, 'findOne').mockReturnValue({
          select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue({ timezone: 'America/Sao_Paulo' }) }),
        } as any);
        vi.spyOn(progressService, 'getMuscleFatigueMap').mockResolvedValue({
          generatedAt: new Date().toISOString(),
          regions: [],
        });
        vi.spyOn(InjuryModel, 'find').mockReturnValue({
          sort: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(injuries) }),
        } as any);
      };

      const service = new StrengthAIService();
      (service as any).ai = null;

      // Caso 1: dor muscular leve (severity 3, soreness_doms) no peitoral -> peito continua liberado
      mockCommon([
        { region: 'peitoral', side: 'bilateral', severity: 3, category: 'soreness_doms', status: 'active' },
      ]);
      const mildRes = await service.generateWorkout('u-inj', {
        muscleGroups: ['peito'],
        durationMinutes: 45,
      });
      expect(mildRes.exercises.some((e) => e.primaryMuscleGroup === 'peito')).toBe(true);

      // Caso 2: lesão de alta prioridade (severity 6 no peitoral) -> peito bloqueado, sem retornar exercises: []
      vi.restoreAllMocks();
      mockCommon([
        { region: 'peitoral', side: 'right', severity: 6, category: 'soreness_doms', status: 'active' },
      ]);
      const severeRes = await service.generateWorkout('u-inj', {
        muscleGroups: ['peito'],
        durationMinutes: 45,
      });
      expect(severeRes.exercises.length).toBeGreaterThan(0);
      expect(severeRes.exercises.every((e) => e.primaryMuscleGroup !== 'peito')).toBe(true);

      // Caso 3: categoria crítica (tendon_overload mesmo com severity 3 no ombro) -> bloqueia ombros (primário e secundário)
      vi.restoreAllMocks();
      mockCommon([
        { region: 'ombro', side: 'left', severity: 3, category: 'tendon_overload', status: 'active' },
      ]);
      const tendonRes = await service.generateWorkout('u-inj', {
        muscleGroups: ['ombros'],
        durationMinutes: 45,
      });
      expect(tendonRes.exercises.length).toBeGreaterThan(0);
      expect(tendonRes.exercises.every((e) => e.primaryMuscleGroup !== 'ombros')).toBe(true);
      // Título não pode rotular o treino com o grupo bloqueado ("OMBROS")
      expect(tendonRes.name.toUpperCase()).not.toContain('OMBROS');
    });

    it('lança HttpError 422 NO_SAFE_EXERCISES_AVAILABLE quando o catálogo inteiro fica bloqueado por regiões protegidas', async () => {
      vi.spyOn(ExerciseModel, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            key: 'supino_reto_barra',
            name: 'Supino Reto',
            primaryMuscleGroup: 'peito',
            secondaryMuscleGroups: ['ombros'],
            equipment: 'barra',
            type: 'compound',
          },
        ]),
      } as any);
      vi.spyOn(ActiveStrengthSessionModel, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }),
        }),
      } as any);
      vi.spyOn(SessionModel, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }),
      } as any);
      vi.spyOn(DailyReadinessModel, 'findOne').mockReturnValue({
        sort: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(null) }),
      } as any);
      vi.spyOn(UserSettingsModel, 'findOne').mockReturnValue({
        select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(null) }),
      } as any);
      vi.spyOn(progressService, 'getMuscleFatigueMap').mockResolvedValue({
        generatedAt: new Date().toISOString(),
        regions: [],
      });
      vi.spyOn(InjuryModel, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([
            { region: 'peitoral', side: 'bilateral', severity: 7, category: 'strain_or_pull', status: 'active' },
          ]),
        }),
      } as any);

      const service = new StrengthAIService();
      (service as any).ai = null;

      await expect(
        service.generateWorkout('u-empty', { muscleGroups: ['peito'] })
      ).rejects.toMatchObject({
        status: 422,
        code: 'NO_SAFE_EXERCISES_AVAILABLE',
      });
    });

    it('generatePhysiqueCorrectionPlan protege lesões graves e em adapt_existing não sobrescreve rotina incompatível por índice', async () => {
      vi.spyOn(ExerciseModel, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue(SAMPLE_CATALOG),
      } as any);
      vi.spyOn(ActiveStrengthSessionModel, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }),
        }),
      } as any);
      vi.spyOn(UserSportModel, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      } as any);
      vi.spyOn(WeeklyScheduleModel, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      } as any);
      // Lesão grave no joelho (bloqueia quadriceps/posteriores/gluteos)
      vi.spyOn(InjuryModel, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([
            { region: 'joelho', side: 'right', severity: 8, category: 'joint_discomfort', status: 'active' },
          ]),
        }),
      } as any);

      // Rotina existente #0 é de PERNAS (incompatível com a ficha gerada de costas/bíceps)
      vi.spyOn(StrengthRoutineModel, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue([
              {
                _id: 'routine-legs-1',
                name: 'Treino de Pernas',
                exercises: [{ exerciseKey: 'agachamento_livre', primaryMuscleGroup: 'quadriceps' }],
              },
            ]),
          }),
        }),
      } as any);

      const updateSpy = vi.spyOn(StrengthRoutineModel, 'findOneAndUpdate').mockResolvedValue(null as any);
      const createSpy = vi.spyOn(StrengthRoutineModel, 'create').mockImplementation(async (payload: any) => ({
        _id: 'created-routine-1',
        ...payload,
      }) as any);

      const service = new StrengthAIService();
      (service as any).ai = null; // usa plano determinístico

      const res = await service.generatePhysiqueCorrectionPlan(
        'u-phys',
        {
          goal: 'hypertrophy',
          result: {
            overallScore: 78,
            symmetryScore: 80,
            summary: 'Foco em costas e quadríceps',
            recommendedSplit: 'Pull / Legs',
            strongPoints: [],
            weakPoints: [
              {
                muscleGroup: 'quadriceps',
                subRegion: 'vasto lateral',
                priority: 'high',
                targetWeeklySets: 10,
                technicalReason: 'Desenvolvimento',
                recommendedExerciseNames: ['Agachamento'],
                detectedInPoses: ['front'],
              },
              {
                muscleGroup: 'costas',
                subRegion: 'dorsal',
                priority: 'high',
                targetWeeklySets: 12,
                technicalReason: 'Largura',
                recommendedExerciseNames: ['Puxada'],
                detectedInPoses: ['back'],
              },
            ],
            recommendations: [],
          } as any,
        },
        { mode: 'adapt_existing', availableStrengthDays: 2 }
      );

      expect(res.routines.length).toBeGreaterThan(0);
      // Nenhum exercício de quadriceps/posteriores/gluteos foi prescrito (joelho protegido)
      for (const routine of res.routines) {
        for (const ex of routine.exercises) {
          expect(['quadriceps', 'posteriores', 'gluteos']).not.toContain(ex.primaryMuscleGroup);
        }
      }
      // Não sobrescreveu routine-legs-1 (sobreposição = 0); criou uma nova ficha
      expect(updateSpy).not.toHaveBeenCalled();
      expect(createSpy).toHaveBeenCalledTimes(res.routines.length);
    });

    it('faz parse de JSON do Gemini envolto em cercas ```json ... ``` mesmo com texto introdutório', () => {
      const fenced = '```json\n{"name":"Push A","exercises":[{"exerciseKey":"supino_reto_barra"}]}\n```';
      const parsed = parseAiJsonResponse(fenced) as any;
      expect(parsed.name).toBe('Push A');
      expect(parsed.exercises[0].exerciseKey).toBe('supino_reto_barra');

      const withIntro =
        'Aqui está o treino solicitado:\n```json\n{"name":"Pull B","exercises":[{"exerciseKey":"puxada_frente_polia"}]}\n```\nBons treinos!';
      const parsedIntro = parseAiJsonResponse(withIntro) as any;
      expect(parsedIntro.name).toBe('Pull B');
      expect(parsedIntro.exercises[0].exerciseKey).toBe('puxada_frente_polia');
    });

    it('generatePhysiqueCorrectionPlan retorna ficha segura de manutenção (não routines: []) quando todos os pontos fracos upper+lower estão bloqueados', async () => {
      vi.spyOn(ExerciseModel, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue(SAMPLE_CATALOG),
      } as any);
      vi.spyOn(ActiveStrengthSessionModel, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }),
        }),
      } as any);
      vi.spyOn(UserSportModel, 'find').mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      } as any);
      vi.spyOn(WeeklyScheduleModel, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      } as any);
      // Lesões graves bloqueando tanto peito (upper weak) quanto joelho (lower weak -> quadriceps/posteriores/gluteos)
      vi.spyOn(InjuryModel, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([
            { region: 'peitoral', side: 'bilateral', severity: 7, category: 'strain_or_pull', status: 'active' },
            { region: 'joelho', side: 'right', severity: 8, category: 'joint_discomfort', status: 'active' },
          ]),
        }),
      } as any);
      vi.spyOn(StrengthRoutineModel, 'create').mockImplementation(async (payload: any) => ({
        _id: 'safe-maint-1',
        ...payload,
      }) as any);

      const service = new StrengthAIService();
      (service as any).ai = null;

      const res = await service.generatePhysiqueCorrectionPlan(
        'u-all-blocked',
        {
          goal: 'hypertrophy',
          result: {
            overallScore: 75,
            symmetryScore: 78,
            summary: 'Foco em peito e quadríceps',
            recommendedSplit: 'Upper / Lower',
            strongPoints: [],
            weakPoints: [
              {
                muscleGroup: 'peito',
                subRegion: 'peitoral superior',
                priority: 'high',
                targetWeeklySets: 12,
                technicalReason: 'Volume',
                recommendedExerciseNames: ['Supino'],
                detectedInPoses: ['front'],
              },
              {
                muscleGroup: 'quadriceps',
                subRegion: 'vasto lateral',
                priority: 'high',
                targetWeeklySets: 10,
                technicalReason: 'Volume',
                recommendedExerciseNames: ['Agachamento'],
                detectedInPoses: ['front'],
              },
            ],
            recommendations: [],
          } as any,
        },
        { mode: 'create_new', availableStrengthDays: 3 }
      );

      expect(res.routines.length).toBe(1);
      expect(res.routines[0].exercises.length).toBeGreaterThan(0);
      expect(res.summary).toContain('proteção ativa');
      for (const ex of res.routines[0].exercises) {
        expect(['peito', 'quadriceps', 'posteriores', 'gluteos']).not.toContain(
          ex.primaryMuscleGroup
        );
      }
    });
  });
});
