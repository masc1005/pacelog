import {
  ATHLETIC_DOMAINS,
  ATHLETIC_DOMAIN_META,
  DOMAIN_LADDERS,
  MULTIVERSE_UNIVERSE_LABELS,
  resolveSportDomain,
  type AthleticDomainId,
  type MultiverseUniverse,
} from './domains.catalog.js';

export const CONVERGENCE_BUILD_MODES = ['specialist', 'hybrid', 'polyathlete'] as const;
export type ConvergenceBuildMode = (typeof CONVERGENCE_BUILD_MODES)[number];

export const CONVERGENCE_ROUTE_IDS = [
  // 4 Especialistas (1 Domínio -> 50 níveis: 25 x Fase I/II)
  'specialist_strength',
  'specialist_combat',
  'specialist_endurance',
  'specialist_agility',
  // 6 Híbridas (2 Domínios -> 50 níveis)
  'caminho_taijutsu',
  'vanguarda_hibrida',
  'trilha_shinobi',
  'forca_fluxo',
  'reflexo_dominio',
  'respiracao_fluidez',
  // 1 Poliatleta / Avatar (3 ou 4 Domínios -> 60 níveis)
  'trilha_avatar',
] as const;

export type ConvergenceRouteId = (typeof CONVERGENCE_ROUTE_IDS)[number];

export interface ConvergenceMilestoneBand {
  bandIndex: number; // 1..10 (ou 11..12 na Era 6)
  era: 1 | 2 | 3 | 4 | 5 | 6;
  minLevel: number;
  maxLevel: number;
  baseTitle: string;
  universe: MultiverseUniverse;
  accentColor: string;
}

export interface ConvergenceRouteDefinition {
  id: ConvergenceRouteId;
  mode: ConvergenceBuildMode;
  name: string;
  tagline: string;
  guidingDomains: readonly AthleticDomainId[];
  maxLevel: 50 | 60;
  accentColor: string;
  bands: readonly ConvergenceMilestoneBand[];
}

export interface ConvergenceLevelStep {
  level: number;
  maxLevel: 50 | 60;
  era: 1 | 2 | 3 | 4 | 5 | 6;
  eraName: string;
  baseTitle: string;
  degreeRoman: string; // 'I'..'V' ou 'I'..'II'
  fullTitle: string; // ex: 'Mestre do Taijutsu I'
  universe: MultiverseUniverse;
  universeLabel: string;
  accentColor: string;
}

export const CONVERGENCE_ERA_NAMES: Record<1 | 2 | 3 | 4 | 5 | 6, string> = {
  1: 'Era 1 — Despertar Mortal',
  2: 'Era 2 — Forja Corporal & Técnica',
  3: 'Era 3 — Elite & Mestres',
  4: 'Era 4 — Super-Humanos & Lendas',
  5: 'Era 5 — Patamar Cósmico & Divino',
  6: 'Era 6 — Transcendência Absoluta',
};

const ROMAN_FIVE = ['I', 'II', 'III', 'IV', 'V'] as const;

type BandTuple = readonly [baseTitle: string, universe: MultiverseUniverse];

function makeTenBands(
  routeAccent: string,
  specs: readonly BandTuple[],
  era6Specs?: readonly [BandTuple, BandTuple]
): readonly ConvergenceMilestoneBand[] {
  const baseBands: ConvergenceMilestoneBand[] = specs.map(([baseTitle, universe], idx) => {
    const minLevel = idx * 5 + 1;
    const maxLevel = minLevel + 4;
    const era = (Math.floor(idx / 2) + 1) as 1 | 2 | 3 | 4 | 5;
    const accentColor =
      era === 1
        ? '#94A3B8'
        : era === 5
          ? '#C8FF47'
          : era === 4
            ? '#F59E0B'
            : routeAccent;
    return {
      bandIndex: idx + 1,
      era,
      minLevel,
      maxLevel,
      baseTitle,
      universe,
      accentColor,
    };
  });

  if (era6Specs) {
    baseBands.push(
      {
        bandIndex: 11,
        era: 6,
        minLevel: 51,
        maxLevel: 55,
        baseTitle: era6Specs[0][0],
        universe: era6Specs[0][1],
        accentColor: '#9B7BFF',
      },
      {
        bandIndex: 12,
        era: 6,
        minLevel: 56,
        maxLevel: 60,
        baseTitle: era6Specs[1][0],
        universe: era6Specs[1][1],
        accentColor: '#C8FF47',
      }
    );
  }

  return baseBands;
}

function makeSpecialistBands(domain: AthleticDomainId): readonly ConvergenceMilestoneBand[] {
  const ladder = DOMAIN_LADDERS[domain];
  // Cada um dos 25 patamares tem Fase I e Fase II (2 níveis cada = 50 níveis)
  return ladder.map((tier, idx) => ({
    bandIndex: idx + 1,
    era: tier.era,
    minLevel: idx * 2 + 1,
    maxLevel: idx * 2 + 2,
    baseTitle: tier.title,
    universe: tier.universe,
    accentColor: tier.accentColor,
  }));
}

export const CONVERGENCE_ROUTES: Record<ConvergenceRouteId, ConvergenceRouteDefinition> = {
  // ==========================================
  // 4 ROTAS ESPECIALISTAS (1 DOMÍNIO — 50 NÍVEIS)
  // ==========================================
  specialist_strength: {
    id: 'specialist_strength',
    mode: 'specialist',
    name: 'Soberania da Força',
    tagline: 'Foco absoluto na sala de pesos: cada patamar de Força forjado em Fase I e Fase II.',
    guidingDomains: ['strength'],
    maxLevel: 50,
    accentColor: '#9B7BFF',
    bands: makeSpecialistBands('strength'),
  },
  specialist_combat: {
    id: 'specialist_combat',
    mode: 'specialist',
    name: 'Mestria Marcial Pura',
    tagline: 'Dedicação integral às artes de combate, impacto, guarda e domínio de arena.',
    guidingDomains: ['combat'],
    maxLevel: 50,
    accentColor: '#FF6B4A',
    bands: makeSpecialistBands('combat'),
  },
  specialist_endurance: {
    id: 'specialist_endurance',
    mode: 'specialist',
    name: 'Horizonte Infinito',
    tagline: 'Especialista em fôlego, motor aeróbico contínuo e resistência inquebrável.',
    guidingDomains: ['endurance'],
    maxLevel: 50,
    accentColor: '#38BDF8',
    bands: makeSpecialistBands('endurance'),
  },
  specialist_agility: {
    id: 'specialist_agility',
    mode: 'specialist',
    name: 'Virtuose de Ritmo & Quadra',
    tagline: 'Domínio pleno de coordenação explosiva, leitura espacial e cadência.',
    guidingDomains: ['agility'],
    maxLevel: 50,
    accentColor: '#C8FF47',
    bands: makeSpecialistBands('agility'),
  },

  // ==========================================
  // 6 ROTAS HÍBRIDAS (2 DOMÍNIOS — 50 NÍVEIS)
  // ==========================================
  caminho_taijutsu: {
    id: 'caminho_taijutsu',
    mode: 'hybrid',
    name: 'Caminho do Taijutsu',
    tagline: 'Força bruta de ferro convertida em impacto marcial, carcaça blindada e pressão nos rounds.',
    guidingDomains: ['strength', 'combat'],
    maxLevel: 50,
    accentColor: '#FF6B4A',
    bands: makeTenBands('#FF6B4A', [
      ['Recruta de Arena', 'baki'],
      ['Desafiante Casca-Grossa', 'ippo'],
      ['Berserker de Combate', 'vikings'],
      ['Guarda Real', 'got'],
      ['Mestre do Taijutsu', 'naruto'],
      ['Costas de Demônio', 'baki'],
      ['Oito Portões', 'naruto'],
      ['Saiyajin de Elite', 'dragon_ball'],
      ['Quebrador de Limitador', 'opm'],
      ['Punho do Instinto Superior', 'dragon_ball'],
    ]),
  },

  vanguarda_hibrida: {
    id: 'vanguarda_hibrida',
    mode: 'hybrid',
    name: 'Vanguarda Híbrida',
    tagline: 'Potência muscular somada a motor aeróbico incansável sem perder força nem pace.',
    guidingDomains: ['strength', 'endurance'],
    maxLevel: 50,
    accentColor: '#38BDF8',
    bands: makeTenBands('#38BDF8', [
      ['Caçador Rank E', 'solo_leveling'],
      ['Patrulheiro da Noite', 'got'],
      ['Soldado da Tropa', 'aot'],
      ['Berserker Incansável', 'vikings'],
      ['Ackerman', 'aot'],
      ['Jarl de Valhalla', 'vikings'],
      ['Capitão (Bankai)', 'bleach'],
      ['Modo Sábio', 'naruto'],
      ['Herói Classe S', 'opm'],
      ['Cavaleiro de Ouro / Armadura Divina', 'saint_seiya'],
    ]),
  },

  trilha_shinobi: {
    id: 'trilha_shinobi',
    mode: 'hybrid',
    name: 'Trilha Shinobi / Caçador',
    tagline: 'Arsenal de luta sustentado por pulmão infinito para dominar até o último round.',
    guidingDomains: ['combat', 'endurance'],
    maxLevel: 50,
    accentColor: '#34D399',
    bands: makeTenBands('#34D399', [
      ['Estudante da Academia', 'naruto'],
      ['Genin', 'naruto'],
      ['Caçador Mizunoto', 'demon_slayer'],
      ['Chunin', 'naruto'],
      ['Jonin / Anbu', 'naruto'],
      ['Hashira (Pilar)', 'demon_slayer'],
      ['Sannin / Kage', 'naruto'],
      ['Caçador Rank S', 'solo_leveling'],
      ['Monarca das Sombras', 'solo_leveling'],
      ['Rikudou (Seis Caminhos)', 'naruto'],
    ]),
  },

  forca_fluxo: {
    id: 'forca_fluxo',
    mode: 'hybrid',
    name: 'Força & Fluxo',
    tagline: 'Explosão muscular aplicada à agilidade, arranque, impulsão e ritmo.',
    guidingDomains: ['strength', 'agility'],
    maxLevel: 50,
    accentColor: '#C8FF47',
    bands: makeTenBands('#C8FF47', [
      ['Recruta das Muralhas', 'aot'],
      ['Guerreiro de Escudos', 'vikings'],
      ['Guerreiro Kyoshi', 'avatar'],
      ['Supernova', 'one_piece'],
      ['Montador de Dragão', 'got'],
      ['Mestre de Haki', 'one_piece'],
      ['Yonkou', 'one_piece'],
      ['Gear 5', 'one_piece'],
      ['Rei dos Piratas', 'one_piece'],
      ['Instinto Superior', 'dragon_ball'],
    ]),
  },

  reflexo_dominio: {
    id: 'reflexo_dominio',
    mode: 'hybrid',
    name: 'Reflexo & Domínio',
    tagline: 'Tempo de reação de combate aliado a jogo de pernas, esquiva e coordenação fluida.',
    guidingDomains: ['combat', 'agility'],
    maxLevel: 50,
    accentColor: '#F59E0B',
    bands: makeTenBands('#F59E0B', [
      ['Novato do Dojo', 'base'],
      ['Aprendiz de Dobra', 'avatar'],
      ['Bloqueador de Chi', 'avatar'],
      ['Auror', 'harry_potter'],
      ['Dançarino da Guerra', 'got'],
      ['Feiticeiro Grau 1', 'jjk'],
      ['Mestre de Nen', 'hxh'],
      ['Bruxo Supremo', 'harry_potter'],
      ['Expansão de Domínio', 'jjk'],
      ['Fluxo do Instinto Superior', 'dragon_ball'],
    ]),
  },

  respiracao_fluidez: {
    id: 'respiracao_fluidez',
    mode: 'hybrid',
    name: 'Respiração & Fluidez',
    tagline: 'Resistência cardiovascular contínua em sintonia com agilidade, quadra e ritmo.',
    guidingDomains: ['endurance', 'agility'],
    maxLevel: 50,
    accentColor: '#38BDF8',
    bands: makeTenBands('#38BDF8', [
      ['Calouro de Hogwarts', 'harry_potter'],
      ['Aprendiz de Dobra', 'avatar'],
      ['Caçador Mizunoto', 'demon_slayer'],
      ['Cavaleiro de Bronze', 'saint_seiya'],
      ['Hashira Fluido', 'demon_slayer'],
      ['Mestre do Lótus Branco', 'avatar'],
      ['Cavaleiro de Prata', 'saint_seiya'],
      ['Bruxo Supremo', 'harry_potter'],
      ['Cavaleiro de Ouro', 'saint_seiya'],
      ['Armadura Divina', 'saint_seiya'],
    ]),
  },

  // ==========================================
  // 1 ROTA POLIATLETA / AVATAR (3–4 DOMÍNIOS — 60 NÍVEIS)
  // ==========================================
  trilha_avatar: {
    id: 'trilha_avatar',
    mode: 'polyathlete',
    name: 'Trilha do Avatar',
    tagline: 'Convergência poliatleta de múltiplos elementos físicos, com acesso à Era 6 (Nv. 51–60).',
    guidingDomains: ['strength', 'combat', 'endurance', 'agility'],
    maxLevel: 60,
    accentColor: '#C8FF47',
    bands: makeTenBands(
      '#C8FF47',
      [
        ['Humano Comum', 'base'],
        ['Genin', 'naruto'],
        ['Chunin', 'naruto'],
        ['Jonin', 'naruto'],
        ['Mestre do Lótus Branco', 'avatar'],
        ['Avatar dos 4 Elementos', 'avatar'],
        ['Estado Avatar', 'avatar'],
        ['Monarca das Sombras', 'solo_leveling'],
        ['Deus do Olimpo', 'saint_seiya'],
        ['Instinto Superior', 'dragon_ball'],
      ],
      [
        ['Transcendência Elemental', 'avatar'],
        ['Transcendência Absoluta', 'dragon_ball'],
      ]
    ),
  },
};

export function resolveHybridRouteForPair(
  a: AthleticDomainId,
  b: AthleticDomainId
): ConvergenceRouteDefinition {
  const pair = new Set<AthleticDomainId>([a, b]);
  if (pair.has('strength') && pair.has('combat')) return CONVERGENCE_ROUTES.caminho_taijutsu;
  if (pair.has('strength') && pair.has('endurance')) return CONVERGENCE_ROUTES.vanguarda_hibrida;
  if (pair.has('combat') && pair.has('endurance')) return CONVERGENCE_ROUTES.trilha_shinobi;
  if (pair.has('strength') && pair.has('agility')) return CONVERGENCE_ROUTES.forca_fluxo;
  if (pair.has('combat') && pair.has('agility')) return CONVERGENCE_ROUTES.reflexo_dominio;
  return CONVERGENCE_ROUTES.respiracao_fluidez;
}

export function resolveSpecialistRoute(domain: AthleticDomainId): ConvergenceRouteDefinition {
  if (domain === 'strength') return CONVERGENCE_ROUTES.specialist_strength;
  if (domain === 'combat') return CONVERGENCE_ROUTES.specialist_combat;
  if (domain === 'endurance') return CONVERGENCE_ROUTES.specialist_endurance;
  return CONVERGENCE_ROUTES.specialist_agility;
}

export function resolveConvergenceStep(
  route: ConvergenceRouteDefinition,
  rawLevel: number
): ConvergenceLevelStep {
  const level = Math.max(1, Math.min(route.maxLevel, Math.floor(rawLevel)));
  const band =
    route.bands.find((b) => level >= b.minLevel && level <= b.maxLevel) ??
    route.bands[route.bands.length - 1];

  const offset = level - band.minLevel;
  const degreeRoman =
    route.mode === 'specialist'
      ? offset === 0
        ? 'I'
        : 'II'
      : ROMAN_FIVE[Math.min(4, Math.max(0, offset))];

  return {
    level,
    maxLevel: route.maxLevel,
    era: band.era,
    eraName: CONVERGENCE_ERA_NAMES[band.era],
    baseTitle: band.baseTitle,
    degreeRoman,
    fullTitle: `${band.baseTitle} ${degreeRoman}`,
    universe: band.universe,
    universeLabel: MULTIVERSE_UNIVERSE_LABELS[band.universe],
    accentColor: band.accentColor,
  };
}

export function listAllRouteSteps(route: ConvergenceRouteDefinition): ConvergenceLevelStep[] {
  const steps: ConvergenceLevelStep[] = [];
  for (let lvl = 1; lvl <= route.maxLevel; lvl++) {
    steps.push(resolveConvergenceStep(route, lvl));
  }
  return steps;
}

// ==========================================
// COLEÇÃO DE TÍTULOS EQUIPÁVEIS DE SINERGIA
// ==========================================

export interface SynergyTitleDefinition {
  id: string;
  title: string;
  subtitle: string;
  universe: MultiverseUniverse;
  accentColor: string;
  requirements: ReadonlyArray<{ domain: AthleticDomainId; minLevel: number }>;
  /** Se definido, exige N quaisquer domínios no nível mínimo (ex: 3 ou 4 domínios) */
  anyDomainsCount?: { count: 3 | 4; minLevel: number };
}

export const SYNERGY_TITLES_CATALOG: readonly SynergyTitleDefinition[] = [
  {
    id: 'syn_punho_aco',
    title: 'Punho de Aço',
    subtitle: 'Força Nv. 5 + Combate Nv. 5',
    universe: 'ippo',
    accentColor: '#FF6B4A',
    requirements: [
      { domain: 'strength', minLevel: 5 },
      { domain: 'combat', minLevel: 5 },
    ],
  },
  {
    id: 'syn_demonio_arena',
    title: 'Demônio da Arena',
    subtitle: 'Força Nv. 12 + Combate Nv. 12',
    universe: 'baki',
    accentColor: '#FF6B4A',
    requirements: [
      { domain: 'strength', minLevel: 12 },
      { domain: 'combat', minLevel: 12 },
    ],
  },
  {
    id: 'syn_motor_imortal',
    title: 'Motor Imortal',
    subtitle: 'Força Nv. 6 + Fôlego Nv. 6',
    universe: 'aot',
    accentColor: '#38BDF8',
    requirements: [
      { domain: 'strength', minLevel: 6 },
      { domain: 'endurance', minLevel: 6 },
    ],
  },
  {
    id: 'syn_jarl_incansavel',
    title: 'Senhor da Vanguarda',
    subtitle: 'Força Nv. 12 + Fôlego Nv. 12',
    universe: 'vikings',
    accentColor: '#38BDF8',
    requirements: [
      { domain: 'strength', minLevel: 12 },
      { domain: 'endurance', minLevel: 12 },
    ],
  },
  {
    id: 'syn_sombra_incansavel',
    title: 'Sombra Incansável',
    subtitle: 'Combate Nv. 6 + Fôlego Nv. 6',
    universe: 'demon_slayer',
    accentColor: '#34D399',
    requirements: [
      { domain: 'combat', minLevel: 6 },
      { domain: 'endurance', minLevel: 6 },
    ],
  },
  {
    id: 'syn_cacador_supremo',
    title: 'Lâmina da Meia-Noite',
    subtitle: 'Combate Nv. 12 + Fôlego Nv. 12',
    universe: 'solo_leveling',
    accentColor: '#9B7BFF',
    requirements: [
      { domain: 'combat', minLevel: 12 },
      { domain: 'endurance', minLevel: 12 },
    ],
  },
  {
    id: 'syn_colosso_relampago',
    title: 'Colosso Relâmpago',
    subtitle: 'Força Nv. 6 + Agilidade Nv. 6',
    universe: 'one_piece',
    accentColor: '#C8FF47',
    requirements: [
      { domain: 'strength', minLevel: 6 },
      { domain: 'agility', minLevel: 6 },
    ],
  },
  {
    id: 'syn_reflexo_intocavel',
    title: 'Reflexo Intocável',
    subtitle: 'Combate Nv. 6 + Agilidade Nv. 6',
    universe: 'jjk',
    accentColor: '#F59E0B',
    requirements: [
      { domain: 'combat', minLevel: 6 },
      { domain: 'agility', minLevel: 6 },
    ],
  },
  {
    id: 'syn_vento_cortante',
    title: 'Vento Cortante',
    subtitle: 'Fôlego Nv. 6 + Agilidade Nv. 6',
    universe: 'avatar',
    accentColor: '#38BDF8',
    requirements: [
      { domain: 'endurance', minLevel: 6 },
      { domain: 'agility', minLevel: 6 },
    ],
  },
  {
    id: 'syn_mestre_triade',
    title: 'Mestre da Tríade',
    subtitle: '3 Domínios em Nv. 6 ou superior',
    universe: 'naruto',
    accentColor: '#9B7BFF',
    requirements: [],
    anyDomainsCount: { count: 3, minLevel: 6 },
  },
  {
    id: 'syn_avatar_desperto',
    title: 'Avatar Desperto',
    subtitle: 'Todos os 4 Domínios em Nv. 5 ou superior',
    universe: 'avatar',
    accentColor: '#C8FF47',
    requirements: [],
    anyDomainsCount: { count: 4, minLevel: 5 },
  },
  {
    id: 'syn_soberano_elementos',
    title: 'Soberano dos 4 Elementos',
    subtitle: 'Todos os 4 Domínios em Nv. 15 ou superior',
    universe: 'dragon_ball',
    accentColor: '#C8FF47',
    requirements: [],
    anyDomainsCount: { count: 4, minLevel: 15 },
  },
];

// ==========================================
// PREVIEW EM TEMPO REAL PARA O ONBOARDING
// ==========================================

export interface OnboardingConvergencePreview {
  activeDomains: AthleticDomainId[];
  guidingDomains: AthleticDomainId[];
  route: ConvergenceRouteDefinition;
  initialStep: ConvergenceLevelStep;
  isManualFocus: boolean;
}

export function previewOnboardingConvergence(
  selectedSportKeys: string[],
  manualFocusDomains?: AthleticDomainId[]
): OnboardingConvergencePreview {
  const domainSet = new Set<AthleticDomainId>();
  for (const key of selectedSportKeys) {
    domainSet.add(resolveSportDomain(key));
  }

  const activeDomains = ATHLETIC_DOMAINS.filter((d) => domainSet.has(d));
  const validManual = (manualFocusDomains ?? []).filter((d) => domainSet.has(d)).slice(0, 2);

  let route: ConvergenceRouteDefinition;
  let guidingDomains: AthleticDomainId[];
  const isManualFocus = validManual.length > 0;

  if (validManual.length === 1) {
    route = resolveSpecialistRoute(validManual[0]);
    guidingDomains = [validManual[0]];
  } else if (validManual.length === 2) {
    route = resolveHybridRouteForPair(validManual[0], validManual[1]);
    guidingDomains = [validManual[0], validManual[1]];
  } else if (activeDomains.length === 0) {
    route = CONVERGENCE_ROUTES.specialist_strength;
    guidingDomains = ['strength'];
  } else if (activeDomains.length === 1) {
    route = resolveSpecialistRoute(activeDomains[0]);
    guidingDomains = [activeDomains[0]];
  } else if (activeDomains.length === 2) {
    route = resolveHybridRouteForPair(activeDomains[0], activeDomains[1]);
    guidingDomains = [activeDomains[0], activeDomains[1]];
  } else {
    route = CONVERGENCE_ROUTES.trilha_avatar;
    guidingDomains = activeDomains;
  }

  return {
    activeDomains,
    guidingDomains,
    route,
    initialStep: resolveConvergenceStep(route, 1),
    isManualFocus,
  };
}
