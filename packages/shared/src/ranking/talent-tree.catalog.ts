import type { SportKey } from '../index.js';
import {
  SPORT_TALENT_XP_BY_LEVEL,
  SYNERGY_TALENT_XP_BY_LEVEL,
  type AthleteBuildDTO,
  type PhysiologicalDomain,
  type TalentLevelThreshold,
  type TalentNodeCatalogItem,
} from './talent-tree.types.js';

export const SPORT_PHYSIOLOGICAL_DOMAIN: Record<SportKey, PhysiologicalDomain> = {
  strength: 'strength',
  running: 'endurance',
  cycling: 'endurance',
  swimming: 'endurance',
  boxing: 'combat',
  jiujitsu: 'combat',
  football: 'skill_team',
  futevolei: 'skill_team',
  fitdance: 'rhythm',
};

export const SPORT_TALENT_META: Record<
  SportKey,
  { name: string; accentColor: string; domain: PhysiologicalDomain }
> = {
  strength: { name: 'Musculação', accentColor: '#9B7BFF', domain: 'strength' },
  running: { name: 'Corrida', accentColor: '#34D399', domain: 'endurance' },
  boxing: { name: 'Boxe', accentColor: '#FF6B4A', domain: 'combat' },
  jiujitsu: { name: 'Jiu-Jitsu', accentColor: '#F59E0B', domain: 'combat' },
  cycling: { name: 'Ciclismo', accentColor: '#34D399', domain: 'endurance' },
  swimming: { name: 'Natação', accentColor: '#38BDF8', domain: 'endurance' },
  football: { name: 'Futebol', accentColor: '#C8FF47', domain: 'skill_team' },
  futevolei: { name: 'Futevôlei', accentColor: '#F59E0B', domain: 'skill_team' },
  fitdance: { name: 'FitDance', accentColor: '#A78BFA', domain: 'rhythm' },
};

function makeLevels(
  targets: readonly [number, number, number, number, number],
  unitFormatter: (v: number) => string,
  xpScale: readonly [number, number, number, number, number] = SPORT_TALENT_XP_BY_LEVEL
): TalentLevelThreshold[] {
  return ([1, 2, 3, 4, 5] as const).map((lvl, idx) => ({
    level: lvl,
    targetValue: targets[idx],
    xpReward: xpScale[idx],
    requirementLabel: unitFormatter(targets[idx]),
  }));
}

// ==========================================
// CAMADA A — TRONCO BASE (CORE)
// ==========================================

export const CORE_TALENT_NODES: readonly TalentNodeCatalogItem[] = [
  {
    id: 'core_consistency',
    layer: 'core',
    slot: 1,
    title: 'Chama da Constância',
    subtitle: 'Semanas consecutivas com ritmo ativo',
    description:
      'Mede a maior sequência de semanas seguidas treinando com regularidade (2+ dias ativos na semana).',
    metricKey: 'core_streak_weeks',
    metricUnit: 'semanas',
    accentColor: '#C8FF47',
    levels: makeLevels([3, 8, 16, 32, 52], (v) => `${v} semanas seguidas`),
  },
  {
    id: 'core_recovery',
    layer: 'core',
    slot: 2,
    title: 'Blindagem & Recuperação',
    subtitle: 'Prontidão diária e controle inteligente de esforço',
    description:
      'Evolui com check-ins de prontidão diária e semanas de treino concluídas sem estourar fadiga extrema.',
    metricKey: 'core_recovery_actions',
    metricUnit: 'registros',
    accentColor: '#34D399',
    levels: makeLevels([10, 30, 70, 130, 220], (v) => `${v} ações de recuperação`),
  },
  {
    id: 'core_load',
    layer: 'core',
    slot: 3,
    title: 'Motor de Carga',
    subtitle: 'Carga sRPE-TL sustentada sem picos bruscos',
    description:
      'Contabiliza semanas produtivas de carga interna (≥ 600 AU) sustentadas de forma progressiva.',
    metricKey: 'core_productive_load_weeks',
    metricUnit: 'semanas',
    accentColor: '#C8FF47',
    levels: makeLevels([4, 10, 20, 36, 60], (v) => `${v} semanas sustentadas`),
  },
];

// ==========================================
// CAMADA B — RAMOS POR ESPORTE (4 NÓS CADA)
// ==========================================

export const SPORT_TALENT_BRANCHES_CATALOG: Record<SportKey, readonly TalentNodeCatalogItem[]> = {
  strength: [
    {
      id: 'strength_base',
      layer: 'sport',
      sportKey: 'strength',
      slot: 1,
      title: 'Alquimia de Ferro',
      subtitle: 'Consistência de sessões na sala de pesos',
      description: 'Dias distintos de musculação concluída com pelo menos 15 minutos de duração.',
      metricKey: 'sport_valid_days',
      metricUnit: 'treinos',
      accentColor: '#9B7BFF',
      levels: makeLevels([10, 30, 70, 130, 220], (v) => `${v} treinos válidos`),
    },
    {
      id: 'strength_intensity',
      layer: 'sport',
      sportKey: 'strength',
      slot: 2,
      title: 'Força Bruta',
      subtitle: 'Progressão de cargas e sessões de alta tensão',
      description: 'Combina sessões intensas (RPE ≥ 7) e ciclos de evolução acima da linha de base.',
      metricKey: 'strength_power_score',
      metricUnit: 'marcos',
      accentColor: '#9B7BFF',
      levels: makeLevels([8, 24, 55, 100, 170], (v) => `${v} marcos de força`),
    },
    {
      id: 'strength_volume',
      layer: 'sport',
      sportKey: 'strength',
      slot: 3,
      title: 'Volume de Hipertrofia',
      subtitle: 'Séries válidas e tonelagem acumulada',
      description: 'Total acumulado de séries válidas concluídas nas sessões de musculação.',
      metricKey: 'strength_total_sets',
      metricUnit: 'séries',
      accentColor: '#9B7BFF',
      levels: makeLevels([60, 200, 500, 1100, 2000], (v) => `${v} séries válidas`),
    },
    {
      id: 'strength_mastery',
      layer: 'sport',
      sportKey: 'strength',
      slot: 4,
      title: 'Escultura',
      subtitle: 'Simetria 5 Poses e semanas completas de hipertrofia',
      description:
        'Sobe com semanas de 3+ treinos de força e avaliações físicas IA (5 Poses) concluídas.',
      metricKey: 'strength_sculpture_score',
      metricUnit: 'pontos',
      accentColor: '#9B7BFF',
      levels: makeLevels([3, 8, 18, 34, 56], (v) => `${v} marcos de simetria`),
    },
  ],

  running: [
    {
      id: 'running_base',
      layer: 'sport',
      sportKey: 'running',
      slot: 1,
      title: 'Cadência Firme',
      subtitle: 'Regularidade de corridas concluídas',
      description: 'Dias distintos de corrida válida registrada no PaceLog.',
      metricKey: 'sport_valid_days',
      metricUnit: 'corridas',
      accentColor: '#34D399',
      levels: makeLevels([10, 30, 70, 130, 220], (v) => `${v} corridas válidas`),
    },
    {
      id: 'running_intensity',
      layer: 'sport',
      sportKey: 'running',
      slot: 2,
      title: 'Velocista',
      subtitle: 'Evolução de pace vs. linha de base e tiros',
      description: 'Ciclos superando o pace base + treinos intensos de ritmo/tiros.',
      metricKey: 'running_speed_score',
      metricUnit: 'marcos',
      accentColor: '#34D399',
      levels: makeLevels([8, 22, 50, 95, 160], (v) => `${v} marcos de velocidade`),
    },
    {
      id: 'running_volume',
      layer: 'sport',
      sportKey: 'running',
      slot: 3,
      title: 'Pulmão de Aço',
      subtitle: 'Quilometragem acumulada na rua, pista ou trilha',
      description: 'Distância total percorrida em sessões válidas de corrida.',
      metricKey: 'running_distance_km',
      metricUnit: 'km',
      accentColor: '#34D399',
      levels: makeLevels([80, 280, 650, 1300, 2400], (v) => `${v} km acumulados`),
    },
    {
      id: 'running_mastery',
      layer: 'sport',
      sportKey: 'running',
      slot: 4,
      title: 'Motor Z2',
      subtitle: 'Eficiência aeróbica e rodagens sustentadas (≥ 40 min)',
      description: 'Sessões longas ou controladas (≥ 40 min) construindo base mitocondrial.',
      metricKey: 'running_aerobic_sessions',
      metricUnit: 'sessões',
      accentColor: '#34D399',
      levels: makeLevels([10, 28, 65, 120, 200], (v) => `${v} rodagens ≥ 40 min`),
    },
  ],

  boxing: [
    {
      id: 'boxing_base',
      layer: 'sport',
      sportKey: 'boxing',
      slot: 1,
      title: 'Guarda Alta',
      subtitle: 'Presença firme nos treinos de boxe',
      description: 'Dias distintos de treino de boxe concluído.',
      metricKey: 'sport_valid_days',
      metricUnit: 'treinos',
      accentColor: '#FF6B4A',
      levels: makeLevels([10, 30, 70, 130, 220], (v) => `${v} treinos válidos`),
    },
    {
      id: 'boxing_intensity',
      layer: 'sport',
      sportKey: 'boxing',
      slot: 2,
      title: 'Mão Pesada',
      subtitle: 'Sessões de alta intensidade (RPE ≥ 7)',
      description: 'Treinos intensos de saco, manopla ou condicionamento de combate.',
      metricKey: 'sport_intense_sessions',
      metricUnit: 'sessões',
      accentColor: '#FF6B4A',
      levels: makeLevels([8, 24, 55, 100, 170], (v) => `${v} sessões intensas`),
    },
    {
      id: 'boxing_volume',
      layer: 'sport',
      sportKey: 'boxing',
      slot: 3,
      title: 'Sobrevivente de Rounds',
      subtitle: 'Volume acumulado de assaltos no gongo',
      description: 'Total de rounds registrados nas suas sessões de boxe.',
      metricKey: 'boxing_rounds_total',
      metricUnit: 'rounds',
      accentColor: '#FF6B4A',
      levels: makeLevels([30, 100, 250, 550, 1000], (v) => `${v} rounds concluídos`),
    },
    {
      id: 'boxing_mastery',
      layer: 'sport',
      sportKey: 'boxing',
      slot: 4,
      title: 'Instinto de Ringue',
      subtitle: 'Sparring e repertório técnico catalogado',
      description: 'Sessões com sparring ou combinações/fundamentos registrados.',
      metricKey: 'boxing_ring_craft',
      metricUnit: 'sessões',
      accentColor: '#FF6B4A',
      levels: makeLevels([8, 22, 50, 95, 160], (v) => `${v} sessões técnicas/sparring`),
    },
  ],

  jiujitsu: [
    {
      id: 'jiujitsu_base',
      layer: 'sport',
      sportKey: 'jiujitsu',
      slot: 1,
      title: 'Presença no Tatame',
      subtitle: 'Assiduidade real de kimono ou no-gi',
      description: 'Dias distintos de treino de Jiu-Jitsu registrado.',
      metricKey: 'sport_valid_days',
      metricUnit: 'treinos',
      accentColor: '#F59E0B',
      levels: makeLevels([10, 30, 70, 130, 220], (v) => `${v} presenças no tatame`),
    },
    {
      id: 'jiujitsu_intensity',
      layer: 'sport',
      sportKey: 'jiujitsu',
      slot: 2,
      title: 'Pressão de Guarda',
      subtitle: 'Treinos duros e alta exigência isométrica',
      description: 'Sessões intensas de tatame (RPE ≥ 7) sustentadas com consistência.',
      metricKey: 'sport_intense_sessions',
      metricUnit: 'sessões',
      accentColor: '#F59E0B',
      levels: makeLevels([8, 24, 55, 100, 170], (v) => `${v} treinos de pressão`),
    },
    {
      id: 'jiujitsu_volume',
      layer: 'sport',
      sportKey: 'jiujitsu',
      slot: 3,
      title: 'Maratona de Rolas',
      subtitle: 'Volume acumulado de rolas e tempo de luta',
      description: 'Total de rolas (ou blocos equivalentes de combate) acumulados.',
      metricKey: 'jiujitsu_rolls_total',
      metricUnit: 'rolas',
      accentColor: '#F59E0B',
      levels: makeLevels([20, 70, 180, 400, 750], (v) => `${v} rolas acumulados`),
    },
    {
      id: 'jiujitsu_mastery',
      layer: 'sport',
      sportKey: 'jiujitsu',
      slot: 4,
      title: 'Jogo Solto',
      subtitle: 'Variedade técnica, passagens, raspagens e finalizações',
      description: 'Sessões com posições, técnicas ou submissões registradas no repertório.',
      metricKey: 'jiujitsu_tech_sessions',
      metricUnit: 'sessões',
      accentColor: '#F59E0B',
      levels: makeLevels([8, 22, 50, 95, 160], (v) => `${v} treinos técnicos`),
    },
  ],

  cycling: [
    {
      id: 'cycling_base',
      layer: 'sport',
      sportKey: 'cycling',
      slot: 1,
      title: 'Giro Constante',
      subtitle: 'Regularidade sobre duas rodas',
      description: 'Dias distintos de pedal concluído.',
      metricKey: 'sport_valid_days',
      metricUnit: 'pedais',
      accentColor: '#34D399',
      levels: makeLevels([10, 30, 70, 130, 220], (v) => `${v} pedais válidos`),
    },
    {
      id: 'cycling_intensity',
      layer: 'sport',
      sportKey: 'cycling',
      slot: 2,
      title: 'Escalador / Potência',
      subtitle: 'Força nos pedais, subidas e intensidade alta',
      description: 'Pedais intensos (RPE ≥ 7) e superações de velocidade/potência.',
      metricKey: 'sport_intense_sessions',
      metricUnit: 'sessões',
      accentColor: '#34D399',
      levels: makeLevels([8, 24, 55, 100, 170], (v) => `${v} pedais fortes`),
    },
    {
      id: 'cycling_volume',
      layer: 'sport',
      sportKey: 'cycling',
      slot: 3,
      title: 'Estradeiro',
      subtitle: 'Quilometragem total acumulada no selim',
      description: 'Distância total registrada em sessões de ciclismo.',
      metricKey: 'cycling_distance_km',
      metricUnit: 'km',
      accentColor: '#34D399',
      levels: makeLevels([100, 350, 900, 2000, 4000], (v) => `${v} km pedalados`),
    },
    {
      id: 'cycling_mastery',
      layer: 'sport',
      sportKey: 'cycling',
      slot: 4,
      title: 'Ritmo de Pelotão',
      subtitle: 'Endurance longo (≥ 60 min) sustentado',
      description: 'Pedais de 60 minutos ou mais sustentando cadência e velocidade.',
      metricKey: 'cycling_long_sessions',
      metricUnit: 'pedais',
      accentColor: '#34D399',
      levels: makeLevels([8, 22, 50, 95, 160], (v) => `${v} pedais ≥ 60 min`),
    },
  ],

  swimming: [
    {
      id: 'swimming_base',
      layer: 'sport',
      sportKey: 'swimming',
      slot: 1,
      title: 'Fluidez',
      subtitle: 'Constância na piscina ou águas abertas',
      description: 'Dias distintos de natação concluída.',
      metricKey: 'sport_valid_days',
      metricUnit: 'treinos',
      accentColor: '#38BDF8',
      levels: makeLevels([10, 30, 70, 130, 220], (v) => `${v} treinos na água`),
    },
    {
      id: 'swimming_intensity',
      layer: 'sport',
      sportKey: 'swimming',
      slot: 2,
      title: 'Sprint na Raia',
      subtitle: 'Séries fortes e evolução de pace por 100m',
      description: 'Treinos intensos (RPE ≥ 7) e quebras de ritmo na água.',
      metricKey: 'sport_intense_sessions',
      metricUnit: 'sessões',
      accentColor: '#38BDF8',
      levels: makeLevels([8, 24, 55, 100, 170], (v) => `${v} treinos fortes`),
    },
    {
      id: 'swimming_volume',
      layer: 'sport',
      sportKey: 'swimming',
      slot: 3,
      title: 'Fundo Aquático',
      subtitle: 'Metragem total nadada',
      description: 'Metros totais acumulados nas sessões de natação.',
      metricKey: 'swimming_distance_m',
      metricUnit: 'm',
      accentColor: '#38BDF8',
      levels: makeLevels([5000, 18000, 45000, 100000, 200000], (v) => `${v.toLocaleString('pt-BR')} m`),
    },
    {
      id: 'swimming_mastery',
      layer: 'sport',
      sportKey: 'swimming',
      slot: 4,
      title: 'Eficiência de Braçada',
      subtitle: 'SWOLF, deslize e sessões técnicas ≥ 40 min',
      description: 'Sessões longas ou com telemetria técnica de piscina registrada.',
      metricKey: 'swimming_efficiency_sessions',
      metricUnit: 'sessões',
      accentColor: '#38BDF8',
      levels: makeLevels([8, 22, 50, 95, 160], (v) => `${v} sessões eficientes`),
    },
  ],

  football: [
    {
      id: 'football_base',
      layer: 'sport',
      sportKey: 'football',
      slot: 1,
      title: 'Ritmo de Jogo',
      subtitle: 'Presença em partidas e treinos coletivos',
      description: 'Dias distintos jogando ou treinando futebol.',
      metricKey: 'sport_valid_days',
      metricUnit: 'jogos',
      accentColor: '#C8FF47',
      levels: makeLevels([5, 15, 34, 70, 120], (v) => `${v} partidas/treinos`),
    },
    {
      id: 'football_intensity',
      layer: 'sport',
      sportKey: 'football',
      slot: 2,
      title: 'Explosão em Campo',
      subtitle: 'Partidas de alta intensidade e sprints repetidos',
      description: 'Jogos intensos (RPE ≥ 7) e participações decisivas.',
      metricKey: 'sport_intense_sessions',
      metricUnit: 'jogos',
      accentColor: '#C8FF47',
      levels: makeLevels([8, 22, 50, 95, 160], (v) => `${v} jogos intensos`),
    },
    {
      id: 'football_volume',
      layer: 'sport',
      sportKey: 'football',
      slot: 3,
      title: 'Fôlego de Partida',
      subtitle: 'Minutos totais jogados em alto giro',
      description: 'Minutos acumulados em campo, society ou quadra.',
      metricKey: 'sport_duration_minutes',
      metricUnit: 'min',
      accentColor: '#C8FF47',
      levels: makeLevels([300, 900, 2100, 4500, 8000], (v) => `${v} min em campo`),
    },
    {
      id: 'football_mastery',
      layer: 'sport',
      sportKey: 'football',
      slot: 4,
      title: 'Regularidade Competitiva',
      subtitle: 'Semanas ativas consecutivas e impacto coletivo',
      description: 'Partidas completas (≥ 60 min) ou com gols/assistências registrados.',
      metricKey: 'football_competitive_sessions',
      metricUnit: 'jogos',
      accentColor: '#C8FF47',
      levels: makeLevels([8, 22, 50, 95, 160], (v) => `${v} atuações completas`),
    },
  ],

  futevolei: [
    {
      id: 'futevolei_base',
      layer: 'sport',
      sportKey: 'futevolei',
      slot: 1,
      title: 'Ritmo de Jogo',
      subtitle: 'Constância na areia',
      description: 'Dias distintos jogando ou treinando futevôlei.',
      metricKey: 'sport_valid_days',
      metricUnit: 'sessões',
      accentColor: '#F59E0B',
      levels: makeLevels([5, 15, 34, 70, 120], (v) => `${v} treinos na areia`),
    },
    {
      id: 'futevolei_intensity',
      layer: 'sport',
      sportKey: 'futevolei',
      slot: 2,
      title: 'Explosão na Areia',
      subtitle: 'Impulsão e intensidade sob sol e areia fofa',
      description: 'Sessões intensas (RPE ≥ 7) exigindo potência reativa.',
      metricKey: 'sport_intense_sessions',
      metricUnit: 'sessões',
      accentColor: '#F59E0B',
      levels: makeLevels([8, 22, 50, 95, 160], (v) => `${v} sessões explosivas`),
    },
    {
      id: 'futevolei_volume',
      layer: 'sport',
      sportKey: 'futevolei',
      slot: 3,
      title: 'Fôlego de Partida',
      subtitle: 'Sets e minutos acumulados na quadra de areia',
      description: 'Sets disputados (ou blocos de jogo equivalentes) registrados.',
      metricKey: 'futevolei_sets_total',
      metricUnit: 'sets',
      accentColor: '#F59E0B',
      levels: makeLevels([15, 50, 130, 280, 520], (v) => `${v} sets disputados`),
    },
    {
      id: 'futevolei_mastery',
      layer: 'sport',
      sportKey: 'futevolei',
      slot: 4,
      title: 'Regularidade Competitiva',
      subtitle: 'Fundamentos, ataques e vitórias consistentes',
      description: 'Sessões com fundamentos técnicos ou sets vencidos registrados.',
      metricKey: 'futevolei_mastery_sessions',
      metricUnit: 'sessões',
      accentColor: '#F59E0B',
      levels: makeLevels([8, 22, 50, 95, 160], (v) => `${v} sessões técnicas`),
    },
  ],

  fitdance: [
    {
      id: 'fitdance_base',
      layer: 'sport',
      sportKey: 'fitdance',
      slot: 1,
      title: 'No Ritmo',
      subtitle: 'Aulas concluídas com presença e energia',
      description: 'Dias distintos de FitDance concluído.',
      metricKey: 'sport_valid_days',
      metricUnit: 'aulas',
      accentColor: '#A78BFA',
      levels: makeLevels([10, 30, 70, 130, 220], (v) => `${v} aulas concluídas`),
    },
    {
      id: 'fitdance_intensity',
      layer: 'sport',
      sportKey: 'fitdance',
      slot: 2,
      title: 'Queima Máxima',
      subtitle: 'Alto gasto calórico e entrega cardiovascular',
      description: 'Aulas intensas (RPE ≥ 7 ou ≥ 7 kcal/min).',
      metricKey: 'fitdance_burn_sessions',
      metricUnit: 'aulas',
      accentColor: '#A78BFA',
      levels: makeLevels([8, 24, 55, 100, 170], (v) => `${v} aulas intensas`),
    },
    {
      id: 'fitdance_volume',
      layer: 'sport',
      sportKey: 'fitdance',
      slot: 3,
      title: 'Maratona de Hits',
      subtitle: 'Coreografias / músicas e tempo ativo acumulados',
      description: 'Total estimado de músicas dançadas nas suas aulas.',
      metricKey: 'fitdance_songs_total',
      metricUnit: 'músicas',
      accentColor: '#A78BFA',
      levels: makeLevels([60, 200, 500, 1100, 2000], (v) => `${v} músicas dançadas`),
    },
    {
      id: 'fitdance_mastery',
      layer: 'sport',
      sportKey: 'fitdance',
      slot: 4,
      title: 'Coreógrafo',
      subtitle: 'Domínio de coreografia nível 4–5',
      description: 'Aulas registradas com alto domínio técnico/coreográfico.',
      metricKey: 'fitdance_mastery_sessions',
      metricUnit: 'aulas',
      accentColor: '#A78BFA',
      levels: makeLevels([8, 22, 50, 95, 160], (v) => `${v} aulas dominadas`),
    },
  ],
};

// ==========================================
// CAMADA C — SINERGIAS & GERADOR DE BUILD
// ==========================================

interface NamedSynergySpec {
  id: string;
  sports: [SportKey, SportKey];
  title: string;
  subtitle: string;
  description: string;
  accentColor: string;
}

const NAMED_PAIR_SYNERGIES: readonly NamedSynergySpec[] = [
  {
    id: 'syn_strength_boxing',
    sports: ['strength', 'boxing'],
    title: 'Poder de Nocaute',
    subtitle: 'Musculação + Boxe em equilíbrio',
    description:
      'Evolui a cada semana em que você treina Musculação e Boxe mantendo força explosiva e articulações íntegras.',
    accentColor: '#FF6B4A',
  },
  {
    id: 'syn_running_boxing',
    sports: ['running', 'boxing'],
    title: 'Gás de 12º Round',
    subtitle: 'Corrida + Boxe combinados',
    description:
      'Sobe quando você sustenta rodagem de corrida e rounds de boxe na mesma semana sem cair de rendimento.',
    accentColor: '#F59E0B',
  },
  {
    id: 'syn_strength_running',
    sports: ['strength', 'running'],
    title: 'Motor Híbrido',
    subtitle: 'Força + Endurance aeróbico',
    description:
      'Premia semanas combinando hipertrofia/força e corrida sem perder potência nem economia de corrida.',
    accentColor: '#C8FF47',
  },
  {
    id: 'syn_boxing_jiujitsu',
    sports: ['boxing', 'jiujitsu'],
    title: 'Trocação & Queda',
    subtitle: 'Striking + Grappling integrados',
    description:
      'Evolui fechando semanas com treinos de Boxe e Jiu-Jitsu em harmonia de arsenal marcial.',
    accentColor: '#FF6B4A',
  },
  {
    id: 'syn_strength_jiujitsu',
    sports: ['strength', 'jiujitsu'],
    title: 'Tanque de Guerra',
    subtitle: 'Pegada, força isométrica e tatame',
    description:
      'Combina sessões semanais de Musculação e Jiu-Jitsu blindando carcaça, cervical e lombar.',
    accentColor: '#F59E0B',
  },
  {
    id: 'syn_running_jiujitsu',
    sports: ['running', 'jiujitsu'],
    title: 'Gás de Combate',
    subtitle: 'Base aeróbica para rolas longos',
    description:
      'Sobe ao sustentar Corrida e Jiu-Jitsu na mesma semana, acelerando a recuperação entre rolas.',
    accentColor: '#34D399',
  },
  {
    id: 'syn_running_cycling',
    sports: ['running', 'cycling'],
    title: 'Transição Bike-Run',
    subtitle: 'Pernas adaptadas do pedal para o asfalto',
    description:
      'Evolui em semanas com Ciclismo e Corrida combinados como base de duathlon/triathlon.',
    accentColor: '#34D399',
  },
  {
    id: 'syn_running_swimming',
    sports: ['running', 'swimming'],
    title: 'Pulmão Anfíbio',
    subtitle: 'Fôlego cruzado água + pista',
    description:
      'Combina semanas ativas de Natação e Corrida com baixo impacto articular.',
    accentColor: '#38BDF8',
  },
  {
    id: 'syn_cycling_swimming',
    sports: ['cycling', 'swimming'],
    title: 'Endurance Extremo',
    subtitle: 'Motor aeróbico contínuo água + estrada',
    description:
      'Evolui mantendo Natação e Ciclismo ativos na mesma semana.',
    accentColor: '#38BDF8',
  },
  {
    id: 'syn_strength_fitdance',
    sports: ['strength', 'fitdance'],
    title: 'Cardio-Força & Estética',
    subtitle: 'Tônus muscular + ritmo coreográfico',
    description:
      'Sobe combinando treinos de Musculação e aulas de FitDance na mesma semana.',
    accentColor: '#9B7BFF',
  },
  {
    id: 'syn_strength_football',
    sports: ['strength', 'football'],
    title: 'Arranque Blindado',
    subtitle: 'Potência muscular aplicada ao campo',
    description:
      'Combina Musculação e Futebol na mesma semana protegendo posteriores e joelhos.',
    accentColor: '#C8FF47',
  },
  {
    id: 'syn_strength_futevolei',
    sports: ['strength', 'futevolei'],
    title: 'Impulsão de Areia',
    subtitle: 'Força reativa para atacar na rede',
    description:
      'Evolui mantendo Musculação e Futevôlei ativos na mesma semana.',
    accentColor: '#F59E0B',
  },
];

const SOLO_STRENGTH_SPECIALIZATIONS: readonly TalentNodeCatalogItem[] = [
  {
    id: 'syn_solo_strength_ppl',
    layer: 'synergy',
    connectedSports: ['strength'],
    slot: 1,
    title: 'Tríade Push · Pull · Legs',
    subtitle: 'Frequência profunda dedicada 100% ao ferro',
    description:
      'Especialização exclusiva do Forjador de Ferro: evolui a cada semana com 3 ou mais sessões de musculação.',
    metricKey: 'solo_strength_dense_weeks',
    metricUnit: 'semanas',
    accentColor: '#9B7BFF',
    levels: makeLevels([2, 6, 14, 28, 48], (v) => `${v} semanas com 3+ treinos`, SYNERGY_TALENT_XP_BY_LEVEL),
  },
  {
    id: 'syn_solo_strength_symmetry',
    layer: 'synergy',
    connectedSports: ['strength'],
    slot: 2,
    title: 'Simetria 5 Poses',
    subtitle: 'Volume equilibrado e proporção estética',
    description:
      'Sobe combinando semanas densas de séries válidas com check-ins corporais / 5 Poses.',
    metricKey: 'solo_strength_symmetry_weeks',
    metricUnit: 'ciclos',
    accentColor: '#C8FF47',
    levels: makeLevels([2, 5, 12, 24, 40], (v) => `${v} ciclos de volume denso`, SYNERGY_TALENT_XP_BY_LEVEL),
  },
];

function buildFallbackPairSynergy(a: SportKey, b: SportKey): TalentNodeCatalogItem {
  const metaA = SPORT_TALENT_META[a];
  const metaB = SPORT_TALENT_META[b];
  const domA = metaA.domain;
  const domB = metaB.domain;

  let title = `Sinergia ${metaA.name} + ${metaB.name}`;
  if (
    (domA === 'strength' && domB === 'endurance') ||
    (domB === 'strength' && domA === 'endurance')
  ) {
    title = `Potência & Endurance (${metaA.name} + ${metaB.name})`;
  } else if (domA === 'combat' || domB === 'combat') {
    title = `Condicionamento de Luta (${metaA.name} + ${metaB.name})`;
  } else if (domA === 'rhythm' || domB === 'rhythm') {
    title = `Coordenação Explosiva (${metaA.name} + ${metaB.name})`;
  } else if (domA === 'skill_team' || domB === 'skill_team') {
    title = `Agilidade Atlética (${metaA.name} + ${metaB.name})`;
  }

  const sorted = [a, b].sort() as [SportKey, SportKey];
  return {
    id: `syn_pair_${sorted[0]}_${sorted[1]}`,
    layer: 'synergy',
    connectedSports: [a, b],
    slot: 1,
    title,
    subtitle: `${metaA.name} + ${metaB.name} na mesma semana`,
    description: `Evolui sempre que você conclui pelo menos 1 treino válido de ${metaA.name} e 1 de ${metaB.name} dentro da mesma semana.`,
    metricKey: `pair_weeks:${sorted[0]}:${sorted[1]}`,
    metricUnit: 'semanas',
    accentColor: '#9B7BFF',
    levels: makeLevels(
      [2, 5, 12, 24, 42],
      (v) => `${v} semanas combinadas`,
      SYNERGY_TALENT_XP_BY_LEVEL
    ),
  };
}

export function resolveSynergyCatalogForSports(activeSports: SportKey[]): {
  synergies: TalentNodeCatalogItem[];
  capstone: TalentNodeCatalogItem | null;
} {
  const unique = Array.from(new Set(activeSports));

  if (unique.length === 0) {
    return { synergies: [], capstone: null };
  }

  if (unique.length === 1) {
    if (unique[0] === 'strength') {
      return { synergies: [...SOLO_STRENGTH_SPECIALIZATIONS], capstone: null };
    }
    return { synergies: [], capstone: null };
  }

  const pairs: Array<[SportKey, SportKey]> = [];
  for (let i = 0; i < unique.length; i++) {
    for (let j = i + 1; j < unique.length; j++) {
      pairs.push([unique[i], unique[j]]);
    }
  }

  // Para manter a árvore mobile limpa (máx. 6 pontes visíveis mesmo com 5+ esportes),
  // priorizamos pares nomeados e depois os primeiros pares ativos.
  const resolved = pairs.map(([a, b]) => {
    const named = NAMED_PAIR_SYNERGIES.find(
      (spec) =>
        (spec.sports[0] === a && spec.sports[1] === b) ||
        (spec.sports[0] === b && spec.sports[1] === a)
    );
    if (named) {
      const sorted = [a, b].sort() as [SportKey, SportKey];
      return {
        id: named.id,
        layer: 'synergy' as const,
        connectedSports: [a, b],
        slot: 1 as const,
        title: named.title,
        subtitle: named.subtitle,
        description: named.description,
        metricKey: `pair_weeks:${sorted[0]}:${sorted[1]}`,
        metricUnit: 'semanas',
        accentColor: named.accentColor,
        levels: makeLevels(
          [2, 5, 12, 24, 42],
          (v) => `${v} semanas combinadas`,
          SYNERGY_TALENT_XP_BY_LEVEL
        ),
      } satisfies TalentNodeCatalogItem;
    }
    return buildFallbackPairSynergy(a, b);
  });

  const synergies = resolved.slice(0, 6);

  const capstone: TalentNodeCatalogItem | null =
    unique.length >= 3
      ? {
          id: 'capstone_total_synergy',
          layer: 'capstone',
          connectedSports: unique,
          slot: 4,
          title: 'Sinergia Total',
          subtitle: 'Nó Supremo da Build Multiesportiva',
          description:
            'Sobe quando você fecha semanas completas treinando pelo menos 3 dos seus ramos ativos em equilíbrio.',
          metricKey: 'capstone_multi_sport_weeks',
          metricUnit: 'semanas',
          accentColor: '#C8FF47',
          levels: makeLevels(
            [1, 4, 10, 20, 36],
            (v) => `${v} semanas completas da Build`,
            SYNERGY_TALENT_XP_BY_LEVEL
          ),
        }
      : null;

  return { synergies, capstone };
}

const SOLO_BUILD_LABELS: Record<SportKey, { id: string; name: string; tagline: string }> = {
  strength: {
    id: 'iron_forger',
    name: 'Forjador de Ferro',
    tagline: 'Foco absoluto em força bruta, hipertrofia e simetria muscular.',
  },
  running: {
    id: 'road_strider',
    name: 'Corredor de Elite',
    tagline: 'Cadência, economia aeróbica e velocidade pura no asfalto.',
  },
  boxing: {
    id: 'ring_striker',
    name: 'Pugilista de Ringue',
    tagline: 'Guarda afiada, potência nos punhos e fôlego para todos os rounds.',
  },
  jiujitsu: {
    id: 'mat_strategist',
    name: 'Estrategista de Tatame',
    tagline: 'Pressão, alavancas e resistência isométrica implacável.',
  },
  cycling: {
    id: 'road_engine',
    name: 'Motor de Estrada',
    tagline: 'Potência sustentável no pedal e resistência de longo curso.',
  },
  swimming: {
    id: 'aquatic_glider',
    name: 'Torpedo Aquático',
    tagline: 'Hidrodinâmica, deslize limpo e pulmão profundo.',
  },
  football: {
    id: 'pitch_playmaker',
    name: 'Maestro de Campo',
    tagline: 'Arranque, leitura de jogo e fôlego de 90 minutos.',
  },
  futevolei: {
    id: 'sand_specialist',
    name: 'Especialista da Areia',
    tagline: 'Impulsão reativa, controle técnico e resistência sob o sol.',
  },
  fitdance: {
    id: 'stage_dynamo',
    name: 'Dínamo de Palco',
    tagline: 'Coordenação, energia cardiovascular e domínio coreográfico.',
  },
};

export function resolveAthleteBuild(activeSports: SportKey[]): AthleteBuildDTO {
  const unique = Array.from(new Set(activeSports));
  const set = new Set<SportKey>(unique);
  const { synergies, capstone } = resolveSynergyCatalogForSports(unique);
  const synergyCount = synergies.length + (capstone ? 1 : 0);

  if (unique.length === 0) {
    return {
      id: 'uncalibrated',
      name: 'Atleta em Calibração',
      tagline: 'Selecione pelo menos 1 modalidade para formar sua Árvore de Talentos.',
      accentColor: '#94A3B8',
      activeSports: [],
      branchesCount: 0,
      synergyCount: 0,
      hasCapstone: false,
    };
  }

  if (unique.length === 1) {
    const solo = SOLO_BUILD_LABELS[unique[0]];
    return {
      id: solo.id,
      name: solo.name,
      tagline: solo.tagline,
      accentColor: SPORT_TALENT_META[unique[0]].accentColor,
      activeSports: unique,
      branchesCount: 1,
      synergyCount,
      hasCapstone: false,
    };
  }

  const has = (k: SportKey) => set.has(k);
  const only = (...keys: SportKey[]) => unique.length === keys.length && keys.every(has);

  if (only('boxing', 'strength', 'running')) {
    return {
      id: 'hybrid_combat',
      name: 'Combate Híbrido',
      tagline: 'Potência de nocaute, carcaça blindada e gás para o último round.',
      accentColor: '#C8FF47',
      activeSports: unique,
      branchesCount: unique.length,
      synergyCount,
      hasCapstone: Boolean(capstone),
    };
  }

  if (
    has('boxing') &&
    has('jiujitsu') &&
    (unique.length === 2 || (unique.length === 3 && has('strength')))
  ) {
    return {
      id: 'martial_artist_mma',
      name: 'Artista Marcial / MMA',
      tagline: 'Domínio completo em pé, no chão e na preparação física de luta.',
      accentColor: '#FF6B4A',
      activeSports: unique,
      branchesCount: unique.length,
      synergyCount,
      hasCapstone: Boolean(capstone),
    };
  }

  if (only('running', 'cycling', 'swimming')) {
    return {
      id: 'triathlete_iron_engine',
      name: 'Triatleta / Iron Engine',
      tagline: 'Motor aeróbico triplo conectando água, pedal e corrida.',
      accentColor: '#38BDF8',
      activeSports: unique,
      branchesCount: unique.length,
      synergyCount,
      hasCapstone: Boolean(capstone),
    };
  }

  if (only('strength', 'running') || only('strength', 'cycling') || only('strength', 'swimming')) {
    return {
      id: 'hybrid_athlete',
      name: 'Atleta Híbrido',
      tagline: 'Força máxima e capacidade cardiovascular evoluindo juntas sem interferência.',
      accentColor: '#C8FF47',
      activeSports: unique,
      branchesCount: unique.length,
      synergyCount,
      hasCapstone: Boolean(capstone),
    };
  }

  if (only('strength', 'fitdance')) {
    return {
      id: 'rhythm_aesthetics',
      name: 'Ritmo & Estética',
      tagline: 'Hipertrofia esculpida somada a alto gasto calórico e fluidez.',
      accentColor: '#9B7BFF',
      activeSports: unique,
      branchesCount: unique.length,
      synergyCount,
      hasCapstone: Boolean(capstone),
    };
  }

  const domains = new Set(unique.map((s) => SPORT_PHYSIOLOGICAL_DOMAIN[s]));
  if (domains.has('combat') && (domains.has('strength') || domains.has('endurance'))) {
    return {
      id: 'combat_hybrid_specialist',
      name: 'Combate Híbrido',
      tagline: 'Artes marciais potencializadas por força estrutural e condicionamento.',
      accentColor: '#FF6B4A',
      activeSports: unique,
      branchesCount: unique.length,
      synergyCount,
      hasCapstone: Boolean(capstone),
    };
  }

  if (unique.length === 2 && domains.size === 1 && domains.has('endurance')) {
    return {
      id: 'endurance_specialist',
      name: 'Motor de Endurance',
      tagline: 'Volume aeróbico cruzado com altíssima resistência cardiovascular.',
      accentColor: '#34D399',
      activeSports: unique,
      branchesCount: unique.length,
      synergyCount,
      hasCapstone: false,
    };
  }

  if (domains.has('skill_team') && domains.has('strength')) {
    return {
      id: 'explosive_competitor',
      name: 'Competidor Explosivo',
      tagline: 'Potência física de academia traduzida em domínio de quadra, areia ou campo.',
      accentColor: '#C8FF47',
      activeSports: unique,
      branchesCount: unique.length,
      synergyCount,
      hasCapstone: Boolean(capstone),
    };
  }

  return {
    id: 'polyathlete',
    name: 'Poliatleta',
    tagline: 'Versatilidade multiesportiva conectando diferentes domínios fisiológicos.',
    accentColor: '#C8FF47',
    activeSports: unique,
    branchesCount: unique.length,
    synergyCount,
    hasCapstone: Boolean(capstone),
  };
}

/**
 * Gera uma prévia estática imediata (nível 0) da Árvore de Talentos para o Onboarding
 * antes mesmo de consultar o backend.
 */
export function previewTalentTreeStructure(activeSports: SportKey[]) {
  const unique = Array.from(new Set(activeSports));
  const build = resolveAthleteBuild(unique);
  const { synergies, capstone } = resolveSynergyCatalogForSports(unique);
  const branches = unique.map((sportKey) => ({
    sportKey,
    sportName: SPORT_TALENT_META[sportKey].name,
    accentColor: SPORT_TALENT_META[sportKey].accentColor,
    domain: SPORT_TALENT_META[sportKey].domain,
    nodes: SPORT_TALENT_BRANCHES_CATALOG[sportKey],
  }));

  return {
    build,
    coreNodes: CORE_TALENT_NODES,
    branches,
    synergies,
    capstone,
  };
}
