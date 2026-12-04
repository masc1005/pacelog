import { SportModel } from './sport.model.js';
import { logger } from '../../utils/logger.js';

export const OFFICIAL_SPORTS = [
  {
    sportKey: 'running',
    name: 'Corrida',
    category: 'endurance',
    icon: 'Activity',
    color: '#00F0FF', // Neon Cyan
    supportedMetrics: ['distanceKm', 'pace', 'elevationGainM', 'cadence', 'heartRate'],
    description: 'Treinos de rua, pista, intervalados, longões e rodagens regenerativas.',
    active: true,
    order: 1,
  },
  {
    sportKey: 'football',
    name: 'Futebol',
    category: 'team',
    icon: 'Flame',
    color: '#39FF14', // Neon Green
    supportedMetrics: ['goals', 'assists', 'result', 'rpe', 'position'],
    description: 'Partidas, treinos táticos e peladas com registro de impacto e performance.',
    active: true,
    order: 2,
  },
  {
    sportKey: 'futevolei',
    name: 'Futevôlei',
    category: 'team',
    icon: 'Sun',
    color: '#FFB800', // Neon Amber
    supportedMetrics: ['sets', 'pointsFor', 'pointsAgainst', 'won', 'courtType'],
    description: 'Partidas na areia com controle detalhado de sets, pontos e intensidade.',
    active: true,
    order: 3,
  },
  {
    sportKey: 'boxing',
    name: 'Boxe',
    category: 'combat',
    icon: 'Zap',
    color: '#FF3366', // Precision Crimson
    supportedMetrics: ['rounds', 'durationSeconds', 'restSeconds', 'punchesThrown', 'punchesLanded', 'rpe'],
    description: 'Sparrings, rounds de manopla, saco pesado e condicionamento de combate.',
    active: true,
    order: 4,
  },
  {
    sportKey: 'strength',
    name: 'Musculação / Força',
    category: 'strength',
    icon: 'Dumbbell',
    color: '#7B2CBF', // Electric Purple
    supportedMetrics: ['exercises', 'sets', 'repetitions', 'loadKg', 'loadMode', 'totalVolumeKg'],
    description: 'Sessões de hipertrofia, força bruta e condicionamento neuromuscular.',
    active: true,
    order: 5,
  },
  {
    sportKey: 'swimming',
    name: 'Natação',
    category: 'individual',
    icon: 'Waves',
    color: '#38BDF8',
    supportedMetrics: [
      'environment',
      'totalDistanceMeters',
      'poolLengthMeters',
      'totalLaps',
      'primaryStroke',
      'paceSecondsPer100m',
      'sets',
      'averageHeartRate',
      'totalStrokes',
      'swolf',
    ],
    description: 'Natação em piscina ou águas abertas.',
    active: true,
    order: 6,
  },
  {
    sportKey: 'cycling',
    name: 'Ciclismo',
    category: 'individual',
    icon: 'Bike',
    color: '#10B981',
    supportedMetrics: [
      'cyclingType',
      'distanceKm',
      'averageSpeedKmh',
      'durationSeconds',
      'elevationGainMeters',
      'averageHeartRate',
      'maxHeartRate',
      'paceSecondsPerKm',
    ],
    description: 'Pedais de rua, indoor, spinning, mountain bike e mistos.',
    active: true,
    order: 7,
  },
  {
    sportKey: 'jiujitsu',
    name: 'Jiu-Jitsu',
    category: 'combat',
    icon: 'Shield',
    color: '#E11D48',
    supportedMetrics: [
      'trainingType',
      'gi',
      'beltRank',
      'beltDegree',
      'roundsCount',
      'averageRoundDurationSeconds',
      'submissionsLanded',
      'submissionsReceived',
      'techniquesFocus',
      'durationSeconds',
    ],
    description: 'Treinos técnicos, rolas/sparring, competição, drilling e seminários.',
    active: true,
    order: 8,
  },
  {
    sportKey: 'fitdance',
    name: 'FitDance',
    category: 'individual',
    icon: 'Music',
    color: '#A78BFA',
    supportedMetrics: [
      'classFormat',
      'choreographyMastery',
      'caloriesBurned',
      'songsCount',
      'avgHeartRate',
      'maxHeartRate',
      'stepsCount',
      'kcalPerMinute',
      'avgMinutesPerSong',
      'intensityIndex',
    ],
    description: 'Aulas de dança-cardio na academia, em casa, aulões especiais e ensaios de coreografia.',
    active: true,
    order: 9,
  },
];

export async function seedSports(): Promise<void> {
  try {
    for (const sport of OFFICIAL_SPORTS) {
      await SportModel.findOneAndUpdate(
        { sportKey: sport.sportKey },
        { $set: sport },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    }
    logger.info('✅ Seed dos esportes oficiais executado com sucesso.');
  } catch (error) {
    logger.error('Erro ao executar seed de esportes:', error);
    throw error;
  }
}
