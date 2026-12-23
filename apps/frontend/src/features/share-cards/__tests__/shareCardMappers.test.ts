import { describe, expect, it } from 'vitest';
import {
  ExerciseEntryRole,
  getRankingTierByLevel,
  type CompletedStrengthSession,
  type DefeatedBossSummaryDTO,
  type SessionDTO,
} from '@pacelog/shared';
import {
  buildAthleteSignature,
  buildBossChronicleShareCardData,
  buildLevelUpShareCardData,
  buildWorkoutShareCardData,
} from '../utils/shareCardMappers';
import { getShareCardFilename } from '../utils/shareCardExport';
import type { LevelUpEventDTO } from '../../ranking/components/LevelUpModal';

const baseAthlete = buildAthleteSignature({
  name: 'Leoni Mascarenhas',
  rankLevel: 12,
  rankTitle: 'Guerreiro de Escudos',
  rankAccentColor: '#34D399',
});

function makeStrengthSession(
  overrides: Partial<CompletedStrengthSession> = {}
): CompletedStrengthSession {
  return {
    id: 'str-1',
    userId: 'user-1',
    sportKey: 'strength',
    status: 'completed',
    startedAt: '2026-12-23T10:00:00.000Z',
    finishedAt: '2026-12-23T10:50:00.000Z',
    durationSeconds: 3000,
    totalPausedSeconds: 0,
    totalSets: 4,
    completedSets: 4,
    totalReps: 40,
    primaryMuscleGroups: ['ombros'],
    exercises: [
      {
        id: 'ex-1',
        exerciseKey: 'cat-1',
        exerciseNameSnapshot: 'Desenvolvimento Halteres',
        primaryMuscleGroup: 'ombros',
        role: ExerciseEntryRole.PRIMARY,
        order: 1,
        sets: [
          {
            id: 's1',
            setNumber: 1,
            type: 'working',
            status: 'completed',
            reps: 10,
            load: 20,
            loadUnit: 'kg',
            rpe: 8,
          },
          {
            id: 's2',
            setNumber: 2,
            type: 'working',
            status: 'completed',
            reps: 10,
            load: 22,
            loadUnit: 'kg',
            rpe: 8.5,
          },
        ],
      },
      {
        id: 'ex-2',
        exerciseKey: 'cat-2',
        exerciseNameSnapshot: 'Tríceps Corda',
        primaryMuscleGroup: 'triceps',
        role: ExerciseEntryRole.STIMULUS,
        order: 2,
        sets: [
          {
            id: 's3',
            setNumber: 1,
            type: 'working',
            status: 'completed',
            reps: 12,
            load: 15,
            loadUnit: 'kg',
            rpe: 8.5,
          },
          {
            id: 's4',
            setNumber: 2,
            type: 'working',
            status: 'completed',
            reps: 12,
            load: 15,
            loadUnit: 'kg',
            rpe: 9,
          },
        ],
      },
    ],
    createdAt: '2026-12-23T10:00:00.000Z',
    updatedAt: '2026-12-23T10:50:00.000Z',
    ...overrides,
  };
}

describe('shareCardMappers — Card 1 (Fim de Treino)', () => {
  it('mapeia Musculação com exercícios de estímulo (primaryVolumeKg vs stimulusVolumeKg, avgValidSetRpe e sRPE)', () => {
    const session = makeStrengthSession();
    const card = buildWorkoutShareCardData(session, { athlete: baseAthlete });

    expect(card.kind).toBe('workout');
    expect(card.sportBadgeLabel).toBe('MUSCULAÇÃO');
    expect(card.heroMetric.unit).toBe('kg');
    expect(card.heroMetric.value).toBe('780'); // 420 primary + 360 stimulus
    expect(card.visualBlock.type).toBe('strength_stimulus');
    if (card.visualBlock.type === 'strength_stimulus') {
      expect(card.visualBlock.primaryVolumeKg).toBe(420);
      expect(card.visualBlock.stimulusVolumeKg).toBe(360);
      expect(card.visualBlock.primaryValidSets).toBe(2);
      expect(card.visualBlock.stimulusValidSets).toBe(2);
      expect(card.visualBlock.topOneRepMax?.valueKg).toBeGreaterThan(0);
    }

    const rpeKpi = card.kpis.find((k) => k.label === 'RPE MÉDIO');
    const srpeKpi = card.kpis.find((k) => k.label === 'CARGA sRPE');
    expect(rpeKpi?.value).toBe('8,5');
    expect(srpeKpi?.value).toBe('425 AU');
    expect(srpeKpi?.telemetryOnly).toBe(true);
  });

  it('mapeia Musculação sem estímulo e faz fallback para Séries VL quando volume for 0 kg (peso corporal)', () => {
    const noStimulus = makeStrengthSession({
      exercises: [makeStrengthSession().exercises[0]],
    });
    const cardNoStimulus = buildWorkoutShareCardData(noStimulus, { athlete: baseAthlete });
    expect(cardNoStimulus.visualBlock.type).toBe('strength_exercises');

    const bodyweightOnly = makeStrengthSession({
      totalVolumeKg: 0,
      exercises: [
        {
          id: 'ex-bw',
          exerciseKey: 'cat-bw',
          exerciseNameSnapshot: 'Barra Fixa',
          primaryMuscleGroup: 'costas',
          role: ExerciseEntryRole.PRIMARY,
          order: 1,
          sets: [
            {
              id: 'bw1',
              setNumber: 1,
              type: 'working',
              status: 'completed',
              reps: 10,
              loadUnit: 'bodyweight',
              rpe: 8,
            },
            {
              id: 'bw2',
              setNumber: 2,
              type: 'working',
              status: 'completed',
              reps: 9,
              loadUnit: 'bodyweight',
              rpe: 8.5,
            },
          ],
        },
      ],
    });
    const bwCard = buildWorkoutShareCardData(bodyweightOnly);
    expect(bwCard.heroMetric.unit).toBe('VL');
    expect(bwCard.heroMetric.value).toBe('2');
  });

  it('mapeia Corrida com splits ordenados, melhor parcial destacada e estratégia', () => {
    const runningSession: SessionDTO = {
      id: 'run-1',
      userId: 'user-1',
      sportKey: 'running',
      startedAt: '2026-12-23T07:00:00.000Z',
      durationSeconds: 1470,
      rpe: 7,
      sessionalLoad: 172,
      status: 'completed',
      metrics: {
        distanceMeters: 5000,
        splits: [
          { order: 1, distanceMeters: 1000, durationSeconds: 310, paceSecondsPerKm: 310 },
          { order: 2, distanceMeters: 1000, durationSeconds: 300, paceSecondsPerKm: 300 },
          { order: 3, distanceMeters: 1000, durationSeconds: 295, paceSecondsPerKm: 295 },
          { order: 4, distanceMeters: 1000, durationSeconds: 288, paceSecondsPerKm: 288 },
          { order: 5, distanceMeters: 1000, durationSeconds: 277, paceSecondsPerKm: 277 },
        ],
      },
      createdAt: '2026-12-23T07:00:00.000Z',
      updatedAt: '2026-12-23T07:30:00.000Z',
    };

    const card = buildWorkoutShareCardData(runningSession, { athlete: baseAthlete });
    expect(card.heroMetric.unit).toBe('/km');
    expect(card.visualBlock.type).toBe('running_splits');
    if (card.visualBlock.type === 'running_splits') {
      expect(card.visualBlock.splits).toHaveLength(5);
      expect(card.visualBlock.splits[4].isBest).toBe(true);
      expect(card.visualBlock.strategyLabel.toLowerCase()).toContain('negativ');
    }
  });

  it('mapeia Boxe, FitDance e esporte customizado sem métricas extras', () => {
    const boxing: SessionDTO = {
      id: 'box-1',
      userId: 'user-1',
      sportKey: 'boxing',
      startedAt: '2026-12-23T18:00:00.000Z',
      durationSeconds: 3600,
      rpe: 8,
      sessionalLoad: 480,
      status: 'completed',
      metrics: { roundsCount: 12, sparring: true },
      createdAt: '2026-12-23T18:00:00.000Z',
      updatedAt: '2026-12-23T19:00:00.000Z',
    };
    const boxCard = buildWorkoutShareCardData(boxing);
    expect(boxCard.heroMetric.value).toBe('12');
    expect(boxCard.heroMetric.unit).toBe('rounds');

    const fitdance: SessionDTO = {
      id: 'fit-1',
      userId: 'user-1',
      sportKey: 'fitdance',
      startedAt: '2026-12-23T19:00:00.000Z',
      durationSeconds: 3000,
      rpe: 7,
      sessionalLoad: 350,
      status: 'completed',
      metrics: { caloriesBurned: 460, songsCount: 14, classFormat: 'academy_class' },
      createdAt: '2026-12-23T19:00:00.000Z',
      updatedAt: '2026-12-23T19:50:00.000Z',
    };
    const fitCard = buildWorkoutShareCardData(fitdance);
    expect(fitCard.heroMetric.value).toBe('460');
    expect(fitCard.heroMetric.unit).toBe('kcal');

    const custom: SessionDTO = {
      id: 'cust-1',
      userId: 'user-1',
      sportKey: 'beach_tennis' as any,
      startedAt: '2026-12-23T15:00:00.000Z',
      durationSeconds: 2700,
      rpe: 6,
      sessionalLoad: 270,
      status: 'completed',
      metrics: {},
      createdAt: '2026-12-23T15:00:00.000Z',
      updatedAt: '2026-12-23T15:45:00.000Z',
    };
    const customCard = buildWorkoutShareCardData(custom);
    expect(customCard.heroMetric.value).toBe('45 min');
    expect(customCard.visualBlock.type).toBe('highlights');
  });
});

describe('shareCardMappers — Card 2 (Level Up), Card 3 (Boss) e Filename', () => {
  it('mapeia Level Up normal (NV 12 -> 13) e Ascensão Infinita (★1)', () => {
    const tier13 = getRankingTierByLevel(13);
    const event13: LevelUpEventDTO = {
      userId: 'user-1',
      previousLevel: 12,
      previousTitle: 'Guerreiro de Escudos',
      newLevel: 13,
      newTitle: tier13.title,
      tagline: tier13.tagline,
      accentColor: tier13.accentColor,
      universe: tier13.universe,
      points: 3400,
      eraName: 'Era II • Forja',
      routeName: 'Caminho do Equilíbrio',
      isAscension: false,
      levelsGained: 1,
    };
    const cardNormal = buildLevelUpShareCardData({ event: event13, athlete: baseAthlete });
    expect(cardNormal.newLevel).toBe(13);
    expect(cardNormal.ascensionLevel).toBe(0);
    expect(cardNormal.chips[0].value).toContain('3.400');

    const eventAsc: LevelUpEventDTO = {
      ...event13,
      previousLevel: 50,
      newLevel: 51,
      newTitle: 'Instinto Superior ★1',
      isAscension: true,
      points: 82000,
    };
    const cardAsc = buildLevelUpShareCardData({ event: eventAsc, athlete: baseAthlete });
    expect(cardAsc.ascensionLevel).toBe(1);
    expect(cardAsc.eraLabel).toContain('★1');
  });

  it('mapeia Crônica de Boss com victoryChronicle/defeatNarrative e faz fallback limpo para lore', () => {
    const bossWithChronicle: DefeatedBossSummaryDTO & { victoryChronicle?: string } = {
      id: 'b1',
      sourceTierLevel: 11,
      sourceTierTitle: 'Aspirante do Santuário',
      sourceUniverse: 'saint_seiya',
      lockedLevel: 11,
      targetLevel: 12,
      targetTierTitle: 'Guerreiro de Escudos',
      universe: 'saint_seiya',
      bossName: 'Misty de Lagarto',
      bossTitle: 'Cavaleiro de Prata',
      difficultyTier: 'dificil',
      difficultyBadge: 'DIFÍCIL • ERA 2',
      isEraMilestone: false,
      drawnSports: ['futevolei'],
      drawnSportNames: ['Futevôlei'],
      lore: 'A bruma prateada protege o Santuário.',
      victoryChronicle: 'Com uma tempestade de voleios na areia, Misty de Lagarto caiu.',
      defeatedAt: '2026-12-21T20:00:00.000Z',
      decisiveSessionIds: ['s-9'],
      unlockedBankedXp: 120,
      completedConditions: [
        {
          label: 'Duração mínima na areia',
          sportName: 'Futevôlei',
          targetValue: 60,
          currentValue: 60,
          unit: 'min',
        },
      ],
    };

    const cardWithAi = buildBossChronicleShareCardData(bossWithChronicle, baseAthlete);
    expect(cardWithAi.isAiChronicle).toBe(true);
    expect(cardWithAi.chronicleText).toContain('tempestade de voleios');
    expect(cardWithAi.decisiveStrikeLabel).toContain('FUTEVÔLEI');

    const legacyBoss: DefeatedBossSummaryDTO = {
      ...bossWithChronicle,
      defeatNarrative: null,
    };
    delete (legacyBoss as any).victoryChronicle;

    const cardLegacy = buildBossChronicleShareCardData(legacyBoss, baseAthlete);
    expect(cardLegacy.isAiChronicle).toBe(false);
    expect(cardLegacy.chronicleText).toBe('A bruma prateada protege o Santuário.');
  });

  it('gera nomes de arquivo PNG seguros sem acentos ou caracteres inválidos', () => {
    const bossCard = buildBossChronicleShareCardData({
      id: 'b2',
      sourceTierLevel: 10,
      sourceTierTitle: 'Caçador',
      sourceUniverse: 'demon_slayer',
      lockedLevel: 10,
      targetLevel: 11,
      targetTierTitle: 'Aspirante',
      universe: 'demon_slayer',
      bossName: 'Björn, o Guardião do Muralho / Épico!',
      bossTitle: 'Provação',
      difficultyTier: 'dificil',
      difficultyBadge: 'DIFÍCIL',
      isEraMilestone: false,
      drawnSports: ['strength'],
      drawnSportNames: ['Musculação'],
      defeatNarrative: 'Vitória épica.',
      defeatedAt: '2026-12-22T20:00:00.000Z',
      decisiveSessionIds: [],
      unlockedBankedXp: 0,
    });

    const filename = getShareCardFilename(bossCard, { format: 'story', bgMode: 'sticker' });
    expect(filename).toMatch(/^[a-z0-9-]+\.png$/);
    expect(filename).toContain('pacelog-boss-bjorn');
    expect(filename).toContain('-story-sticker.png');
  });
});
