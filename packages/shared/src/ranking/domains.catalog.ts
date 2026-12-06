import type { SportKey } from '../index.js';

export const ATHLETIC_DOMAINS = ['strength', 'combat', 'endurance', 'agility'] as const;
export type AthleticDomainId = (typeof ATHLETIC_DOMAINS)[number];

export const MULTIVERSE_UNIVERSES = [
  'base',
  'aot',
  'naruto',
  'saint_seiya',
  'dragon_ball',
  'avatar',
  'baki',
  'ippo',
  'solo_leveling',
  'opm',
  'demon_slayer',
  'one_piece',
  'jjk',
  'hxh',
  'bleach',
  'vikings',
  'got',
  'harry_potter',
] as const;

export type MultiverseUniverse = (typeof MULTIVERSE_UNIVERSES)[number];

export const MULTIVERSE_UNIVERSE_LABELS: Record<MultiverseUniverse, string> = {
  base: 'Base',
  aot: 'Attack on Titan',
  naruto: 'Naruto',
  saint_seiya: 'Cavaleiros do Zodíaco',
  dragon_ball: 'Dragon Ball',
  avatar: 'Avatar',
  baki: 'Baki',
  ippo: 'Hajime no Ippo',
  solo_leveling: 'Solo Leveling',
  opm: 'One-Punch Man',
  demon_slayer: 'Demon Slayer',
  one_piece: 'One Piece',
  jjk: 'Jujutsu Kaisen',
  hxh: 'Hunter x Hunter',
  bleach: 'Bleach',
  vikings: 'Vikings',
  got: 'Game of Thrones',
  harry_potter: 'Harry Potter',
};

export interface AthleticDomainMeta {
  id: AthleticDomainId;
  name: string;
  shortName: string;
  accentColor: string;
  nativeSports: readonly SportKey[];
  customExamples: string;
  xpSourcesSummary: string;
}

export const ATHLETIC_DOMAIN_META: Record<AthleticDomainId, AthleticDomainMeta> = {
  strength: {
    id: 'strength',
    name: 'Força',
    shortName: 'Força',
    accentColor: '#9B7BFF',
    nativeSports: ['strength'],
    customExamples: 'Calistenia, Powerlifting, CrossFit',
    xpSourcesSummary: 'Sessões, séries úteis, progressão de carga e consistência',
  },
  combat: {
    id: 'combat',
    name: 'Combate',
    shortName: 'Combate',
    accentColor: '#FF6B4A',
    nativeSports: ['boxing', 'jiujitsu'],
    customExamples: 'Muay Thai, Judô, MMA, Karatê',
    xpSourcesSummary: 'Sessões, rounds/rolas, RPE e evolução vs. baseline',
  },
  endurance: {
    id: 'endurance',
    name: 'Fôlego',
    shortName: 'Fôlego',
    accentColor: '#38BDF8',
    nativeSports: ['running', 'cycling', 'swimming'],
    customExamples: 'Remo, Triatlo, Trail Running',
    xpSourcesSummary: 'Sessões, volume/distância, ritmo e carga sRPE',
  },
  agility: {
    id: 'agility',
    name: 'Agilidade & Ritmo',
    shortName: 'Agilidade',
    accentColor: '#C8FF47',
    nativeSports: ['fitdance', 'football', 'futevolei'],
    customExamples: 'Basquete, Tênis, Beach Tennis, Escalada',
    xpSourcesSummary: 'Sessões, intensidade, coordenação/métricas e constância',
  },
};

export const OFFICIAL_SPORT_TO_DOMAIN: Record<SportKey, AthleticDomainId> = {
  strength: 'strength',
  boxing: 'combat',
  jiujitsu: 'combat',
  running: 'endurance',
  cycling: 'endurance',
  swimming: 'endurance',
  fitdance: 'agility',
  football: 'agility',
  futevolei: 'agility',
};

/**
 * Resolve o domínio atlético de qualquer esporte (nativo ou customizado).
 * Usa `explicitDomain` se válido; para nativos usa o mapa fixo; para customizados sem domínio salvo,
 * infere por palavras-chave com fallback seguro em `agility`.
 */
export function resolveSportDomain(
  sportKey: string,
  explicitDomain?: string | null,
  displayName?: string | null
): AthleticDomainId {
  if (explicitDomain && (ATHLETIC_DOMAINS as readonly string[]).includes(explicitDomain)) {
    return explicitDomain as AthleticDomainId;
  }

  if (sportKey in OFFICIAL_SPORT_TO_DOMAIN) {
    return OFFICIAL_SPORT_TO_DOMAIN[sportKey as SportKey];
  }

  const probe = `${sportKey} ${displayName ?? ''}`.toLowerCase();
  if (
    /muscula|calisten|powerlift|crossfit|weight|halter|ferro|levantamento|kettlebell/.test(probe)
  ) {
    return 'strength';
  }
  if (/muay|thai|judo|judô|mma|karat|taekwondo|kickbox|wrestl|luta|krav|sambo|capoeira/.test(probe)) {
    return 'combat';
  }
  if (/remo|triat|trail|maratona|corrida|bike|ciclismo|nata|aguas|endurance|cardio|spinning/.test(probe)) {
    return 'endurance';
  }
  return 'agility';
}

export interface DomainEraDefinition {
  era: 1 | 2 | 3 | 4 | 5;
  name: string;
  minLevel: number;
  maxLevel: number;
  accentColor: string;
}

export const DOMAIN_ERAS: readonly DomainEraDefinition[] = [
  { era: 1, name: 'Despertar Mortal', minLevel: 1, maxLevel: 5, accentColor: '#94A3B8' },
  { era: 2, name: 'Forja Corporal & Técnica', minLevel: 6, maxLevel: 10, accentColor: '#38BDF8' },
  { era: 3, name: 'Elite & Mestres', minLevel: 11, maxLevel: 15, accentColor: '#34D399' },
  { era: 4, name: 'Super-Humanos & Lendas', minLevel: 16, maxLevel: 20, accentColor: '#F59E0B' },
  { era: 5, name: 'Patamar Cósmico & Divino', minLevel: 21, maxLevel: 25, accentColor: '#C8FF47' },
];

/**
 * Curva exponencial de XP de Domínio (Nv. 1 → Nv. 25):
 * Calibrada para 1–2 meses chegarem aos níveis 5–7 de um domínio focado,
 * 1+ ano para alcançar a Era 4 (Nv. 16+) e anos de maestria até o Nv. 25.
 */
export const DOMAIN_LEVEL_MIN_XP: readonly number[] = [
  0, // Nv. 1
  110, // Nv. 2
  260, // Nv. 3
  480, // Nv. 4
  780, // Nv. 5
  1150, // Nv. 6
  1630, // Nv. 7
  2220, // Nv. 8
  2960, // Nv. 9
  3850, // Nv. 10
  4890, // Nv. 11
  6150, // Nv. 12
  7630, // Nv. 13
  9330, // Nv. 14
  11330, // Nv. 15
  13630, // Nv. 16
  16300, // Nv. 17
  19400, // Nv. 18
  22960, // Nv. 19
  27040, // Nv. 20
  31630, // Nv. 21
  36810, // Nv. 22
  42740, // Nv. 23
  49400, // Nv. 24
  57000, // Nv. 25
];

/** Teto de maestria plena (100% da barra do Nv. 25) */
export const DOMAIN_MASTERY_COMPLETE_XP = 65500;

export interface DomainTierDefinition {
  domain: AthleticDomainId;
  level: number; // 1..25
  era: 1 | 2 | 3 | 4 | 5;
  title: string;
  universe: MultiverseUniverse;
  universeLabel: string;
  minXp: number;
  maxXp: number;
  accentColor: string;
}

type RawDomainSpec = readonly [title: string, universe: MultiverseUniverse];

const RAW_STRENGTH_SPECS: readonly RawDomainSpec[] = [
  // Era 1 (1-5)
  ['Humano Comum', 'base'],
  ['Caçador Rank E', 'solo_leveling'],
  ['Recruta das Muralhas', 'aot'],
  ['Guerreiro de Escudos', 'vikings'],
  ['Ferreiro de Ferro', 'got'],
  // Era 2 (6-10)
  ['Guarda do Norte', 'got'],
  ['Lutador da Arena', 'baki'],
  ['Berserker', 'vikings'],
  ['Titã Blindado', 'aot'],
  ['Guarda Real', 'got'],
  // Era 3 (11-15)
  ['Titã de Ataque', 'aot'],
  ['Jarl de Valhalla', 'vikings'],
  ['Costas de Demônio', 'baki'],
  ['Cavaleiro de Bronze', 'saint_seiya'],
  ['Guerreiro Z', 'dragon_ball'],
  // Era 4 (16-20)
  ['Yonkou — Força Bruta', 'one_piece'],
  ['Herói Classe S', 'opm'],
  ['Saiyajin de Elite', 'dragon_ball'],
  ['Cavaleiro de Ouro', 'saint_seiya'],
  ['Super Saiyajin', 'dragon_ball'],
  // Era 5 (21-25)
  ['Super Saiyajin 3', 'dragon_ball'],
  ['Armadura Divina', 'saint_seiya'],
  ['Deus da Destruição', 'dragon_ball'],
  ['Quebrador de Limitador', 'opm'],
  ['Colosso do Instinto', 'dragon_ball'],
];

const RAW_COMBAT_SPECS: readonly RawDomainSpec[] = [
  // Era 1 (1-5)
  ['Novato do Dojo', 'base'],
  ['Herói Classe C', 'opm'],
  ['Estudante da Academia', 'naruto'],
  ['Desafiante de Ginásio', 'ippo'],
  ['Genin', 'naruto'],
  // Era 2 (6-10)
  ['Chunin', 'naruto'],
  ['Iniciante de Nen', 'hxh'],
  ['Espadachim Real', 'got'],
  ['Feiticeiro Grau 1', 'jjk'],
  ['Mão Pesada — Dempsey', 'ippo'],
  // Era 3 (11-15)
  ['Ackerman', 'aot'],
  ['Jonin / Anbu', 'naruto'],
  ['Mestre do Taijutsu', 'naruto'],
  ['Tenente — Shikai', 'bleach'],
  ['Caçador Rank S', 'solo_leveling'],
  // Era 4 (16-20)
  ['Sannin / Kage', 'naruto'],
  ['Mestre de Nen', 'hxh'],
  ['Capitão — Bankai', 'bleach'],
  ['Feiticeiro Grau Especial', 'jjk'],
  ['Oito Portões', 'naruto'],
  // Era 5 (21-25)
  ['Rikudou — Seis Caminhos', 'naruto'],
  ['Divisão Zero', 'bleach'],
  ['Monarca das Sombras', 'solo_leveling'],
  ['Super Saiyajin Blue', 'dragon_ball'],
  ['Punho do Instinto', 'dragon_ball'],
];

const RAW_ENDURANCE_SPECS: readonly RawDomainSpec[] = [
  // Era 1 (1-5)
  ['Calouro de Pista', 'base'],
  ['Patrulheiro da Noite', 'got'],
  ['Soldado da Tropa', 'aot'],
  ['Caçador Mizunoto', 'demon_slayer'],
  ['Aspirante do Santuário', 'saint_seiya'],
  // Era 2 (6-10)
  ['Respiração Constante', 'demon_slayer'],
  ['Corredor da Tropa', 'aot'],
  ['Mensageiro Shinobi', 'naruto'],
  ['Cavaleiro Errante', 'got'],
  ['Guardião de Valhalla', 'vikings'],
  // Era 3 (11-15)
  ['Hashira — Pilar', 'demon_slayer'],
  ['Marca do Caçador', 'demon_slayer'],
  ['Cavaleiro de Bronze', 'saint_seiya'],
  ['Mestre do Lótus Branco', 'avatar'],
  ['Modo Sábio', 'naruto'],
  // Era 4 (16-20)
  ['Cavaleiro de Prata', 'saint_seiya'],
  ['Montador de Dragão', 'got'],
  ['Jinchuriki', 'naruto'],
  ['Sétimo Sentido — Ouro', 'saint_seiya'],
  ['Oitavo Sentido', 'saint_seiya'],
  // Era 5 (21-25)
  ['Respiração do Sol', 'demon_slayer'],
  ['Estado Avatar Pleno', 'avatar'],
  ['Armadura Divina', 'saint_seiya'],
  ['Deus do Olimpo', 'saint_seiya'],
  ['Espírito do Instinto', 'dragon_ball'],
];

const RAW_AGILITY_SPECS: readonly RawDomainSpec[] = [
  // Era 1 (1-5)
  ['Calouro de Hogwarts', 'harry_potter'],
  ['Aprendiz de Dobra', 'avatar'],
  ['Passo Firme', 'base'],
  ['Explorador DMT', 'aot'],
  ['Bloqueador de Chi', 'avatar'],
  // Era 2 (6-10)
  ['Guerreiro Kyoshi', 'avatar'],
  ['Dançarino da Água', 'got'],
  ['Auror', 'harry_potter'],
  ['Dobrador de Metal', 'avatar'],
  ['Tenente Ágil — Shikai', 'bleach'],
  // Era 3 (11-15)
  ['Supernova', 'one_piece'],
  ['Relâmpago Amarelo', 'naruto'],
  ['Bruxo Supremo', 'harry_potter'],
  ['Haki da Observação', 'one_piece'],
  ['Avatar dos 4 Elementos', 'avatar'],
  // Era 4 (16-20)
  ['Capitão Relâmpago', 'bleach'],
  ['Expansão de Domínio', 'jjk'],
  ['Velocidade da Luz', 'saint_seiya'],
  ['Gear 5 — Ritmo Livre', 'one_piece'],
  ['Estado Avatar Fluido', 'avatar'],
  // Era 5 (21-25)
  ['Teletransporte Divino', 'dragon_ball'],
  ['Rei dos Piratas', 'one_piece'],
  ['Semideus do Fluxo', 'saint_seiya'],
  ['Soberano do Tempo', 'solo_leveling'],
  ['Fluxo do Instinto', 'dragon_ball'],
];

function buildDomainLadder(
  domain: AthleticDomainId,
  specs: readonly RawDomainSpec[]
): readonly DomainTierDefinition[] {
  const domainAccent = ATHLETIC_DOMAIN_META[domain].accentColor;
  return specs.map(([title, universe], idx) => {
    const level = idx + 1;
    const era = (Math.floor(idx / 5) + 1) as 1 | 2 | 3 | 4 | 5;
    const minXp = DOMAIN_LEVEL_MIN_XP[idx];
    const maxXp =
      idx < DOMAIN_LEVEL_MIN_XP.length - 1
        ? DOMAIN_LEVEL_MIN_XP[idx + 1]
        : DOMAIN_MASTERY_COMPLETE_XP;
    const accentColor =
      era === 1
        ? '#94A3B8'
        : era === 5
          ? '#C8FF47'
          : era === 4
            ? '#F59E0B'
            : domainAccent;

    return {
      domain,
      level,
      era,
      title,
      universe,
      universeLabel: MULTIVERSE_UNIVERSE_LABELS[universe],
      minXp,
      maxXp,
      accentColor,
    };
  });
}

export const DOMAIN_LADDERS: Record<AthleticDomainId, readonly DomainTierDefinition[]> = {
  strength: buildDomainLadder('strength', RAW_STRENGTH_SPECS),
  combat: buildDomainLadder('combat', RAW_COMBAT_SPECS),
  endurance: buildDomainLadder('endurance', RAW_ENDURANCE_SPECS),
  agility: buildDomainLadder('agility', RAW_AGILITY_SPECS),
};

export interface ResolvedDomainLevelProgress {
  domain: AthleticDomainId;
  xp: number;
  level: number; // 1..25
  era: 1 | 2 | 3 | 4 | 5;
  tier: DomainTierDefinition;
  nextTier: DomainTierDefinition | null;
  xpIntoLevel: number;
  xpForNextLevel: number;
  xpRemainingToNextLevel: number;
  progressPercent: number; // 0..100
  isMastered25: boolean;
}

export function resolveDomainProgressByXp(
  domain: AthleticDomainId,
  rawXp: number
): ResolvedDomainLevelProgress {
  const xp = Math.max(0, Math.floor(rawXp));
  const ladder = DOMAIN_LADDERS[domain];
  let currentIdx = 0;

  for (let i = ladder.length - 1; i >= 0; i--) {
    if (xp >= ladder[i].minXp) {
      currentIdx = i;
      break;
    }
  }

  const tier = ladder[currentIdx];
  const nextTier = currentIdx < ladder.length - 1 ? ladder[currentIdx + 1] : null;
  const span = Math.max(1, tier.maxXp - tier.minXp);
  const xpIntoLevel = Math.max(0, xp - tier.minXp);
  const rawPct = Math.round((xpIntoLevel / span) * 100);
  const progressPercent = Math.max(0, Math.min(100, rawPct));
  const isMastered25 = tier.level === 25 && xp >= DOMAIN_MASTERY_COMPLETE_XP;
  const xpRemainingToNextLevel = nextTier
    ? Math.max(0, nextTier.minXp - xp)
    : Math.max(0, DOMAIN_MASTERY_COMPLETE_XP - xp);

  return {
    domain,
    xp,
    level: tier.level,
    era: tier.era,
    tier,
    nextTier,
    xpIntoLevel,
    xpForNextLevel: span,
    xpRemainingToNextLevel,
    progressPercent,
    isMastered25,
  };
}
