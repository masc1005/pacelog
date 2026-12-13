import { MULTIVERSE_UNIVERSE_LABELS } from './domains.catalog.js';
import type { RankingTier, RankUniverse } from './ranking.types.js';

/**
 * Fator de escala aplicado aos thresholds `minPoints` para sub-ranks individuais por esporte.
 * Permite progressão realista para atletas multiesportivos sem banalizar a subida.
 */
export const SPORT_RANK_SCALE = 0.45;

/** Nível máximo da escada base fixa antes de entrar na Ascensão Infinita Contínua (`Nv. 51+` / `★1+`). */
export const BASE_RANKING_MAX_LEVEL = 50;

export const RANK_UNIVERSE_LABELS: Record<RankUniverse, string> = MULTIVERSE_UNIVERSE_LABELS;

export interface RankingEraBracket {
  era: 1 | 2 | 3 | 4 | 5;
  id: string;
  label: string;
  rangeLabel: string;
  minLevel: number;
  maxLevel: number;
  accentColor: string;
}

export const RANKING_ERAS: readonly RankingEraBracket[] = [
  {
    era: 1,
    id: 'era_1_mortal',
    label: 'Era 1 — Despertar Mortal',
    rangeLabel: 'Nv. 1–10',
    minLevel: 1,
    maxLevel: 10,
    accentColor: '#38BDF8',
  },
  {
    era: 2,
    id: 'era_2_forge',
    label: 'Era 2 — Forja Corporal & Técnica',
    rangeLabel: 'Nv. 11–20',
    minLevel: 11,
    maxLevel: 20,
    accentColor: '#34D399',
  },
  {
    era: 3,
    id: 'era_3_elite',
    label: 'Era 3 — Elite & Mestres',
    rangeLabel: 'Nv. 21–30',
    minLevel: 21,
    maxLevel: 30,
    accentColor: '#9B7BFF',
  },
  {
    era: 4,
    id: 'era_4_legends',
    label: 'Era 4 — Super-Humanos & Lendas',
    rangeLabel: 'Nv. 31–40',
    minLevel: 31,
    maxLevel: 40,
    accentColor: '#F59E0B',
  },
  {
    era: 5,
    id: 'era_5_cosmic',
    label: 'Era 5 — Patamar Cósmico & Divino',
    rangeLabel: 'Nv. 41–50',
    minLevel: 41,
    maxLevel: 50,
    accentColor: '#C8FF47',
  },
] as const;

const ASCENSION_COSMIC_UNIVERSES: readonly RankUniverse[] = [
  'dragon_ball',
  'saint_seiya',
  'solo_leveling',
  'opm',
  'one_piece',
  'naruto',
  'bleach',
  'avatar',
] as const;

const ASCENSION_ACCENT_CYCLE: readonly string[] = [
  '#C8FF47',
  '#38BDF8',
  '#9B7BFF',
  '#F59E0B',
  '#34D399',
] as const;

/**
 * Calcula o incremento de XP do passo `star` (`star >= 1`, onde `star = level - 50`) na Ascensão Infinita:
 * Fórmula suave sub-exponencial (`5500 * star^0.32` arredondada em múltiplos de 50 pts),
 * mantendo progressão desafiadora e sustentável sem jamais travar em parede impossível.
 */
export function getAscensionStepPoints(star: number, scale = 1): number {
  const safeStar = Math.max(1, Math.floor(star));
  const safeScale = Math.max(0.05, scale);
  const baseStep = Math.round((5500 * Math.pow(safeStar, 0.32)) / 50) * 50;
  return scale === 1 ? baseStep : Math.max(25, Math.round(baseStep * safeScale));
}

type RawLadderSpec = readonly [
  universe: RankUniverse,
  title: string,
  shortLabel: string,
  tagline: string,
  minPoints: number,
  accentColor: string,
];

const RAW_50_LADDER_SPECS: readonly RawLadderSpec[] = [
  // ==========================================
  // ERA 1 — DESPERTAR MORTAL (NV. 1–10)
  // ==========================================
  ['base', 'Humano Comum', 'Humano Comum', 'Poder de luta 5 — ponto de partida fora do sofá', 0, '#8F9380'],
  ['solo_leveling', 'Caçador Rank E', 'Rank E', 'Despertou para o sistema e aceitou a primeira missão diária', 150, '#94A3B8'],
  ['harry_potter', 'Aprendiz de Hogwarts', 'Aprendiz', 'Primeiros feitiços de disciplina e domínio da rotina básica', 310, '#60A5FA'],
  ['aot', 'Recruta das Muralhas', 'Recruta', 'Cadete do 104º Esquadrão aprendendo a suportar o desgaste', 485, '#5CA9E6'],
  ['naruto', 'Estudante da Academia', 'Academia', 'Fundamentos técnicos alinhados e foco em formação', 680, '#38BDF8'],
  ['ippo', 'Desafiante de Ginásio', 'Desafiante', 'Sombra, corda e suor diário forjando base cardiovascular', 895, '#22D3EE'],
  ['got', 'Patrulheiro da Muralha', 'Patrulheiro', 'Vigilância constante mesmo nos dias frios e sem motivação', 1135, '#06B6D4'],
  ['aot', 'Soldado da Tropa de Exploração', 'Tropa Expl.', 'Já encara sessões duras fora das muralhas sem recuar', 1400, '#14B8A6'],
  ['naruto', 'Genin', 'Genin', 'Primeiras missões reais concluídas e ritmo semanal formado', 1695, '#2DD4BF'],
  ['demon_slayer', 'Caçador Mizunoto', 'Mizunoto', 'Sobreviveu à Seleção Final e consolidou o hábito atlético', 2020, '#34D399'],

  // ==========================================
  // ERA 2 — FORJA CORPORAL & TÉCNICA (NV. 11–20)
  // ==========================================
  ['saint_seiya', 'Aspirante do Santuário', 'Aspirante', 'Treino bruto sem armadura, forjando carcaça para despertar o Cosmo', 2380, '#10B981'],
  ['vikings', 'Guerreiro de Escudos', 'Escudeiro', 'Parede firme de consistência e resistência sob impacto', 2780, '#4ADE80'],
  ['naruto', 'Chunin', 'Chunin', 'Controle tático de ritmo, leitura de esforço e evolução visível', 3225, '#34D399'],
  ['demon_slayer', 'Respiração Constante', 'Resp. Constante', 'Capacidade aeróbia e controle respiratório mantidos sob fadiga', 3715, '#22D3EE'],
  ['avatar', 'Guerreiro Kyoshi', 'Kyoshi', 'Equilíbrio, postura precisa e redirecionamento limpo de energia', 4255, '#38BDF8'],
  ['hxh', 'Iniciado em Nen', 'Iniciado Nen', 'Aura desperta — cada série e round executados com intenção real', 4850, '#60A5FA'],
  ['harry_potter', 'Auror de Combate', 'Auror', 'Reflexo afiado e prontidão tática contra qualquer desgaste', 5505, '#818CF8'],
  ['ippo', 'Mestre do Dempsey Roll', 'Dempsey Roll', 'Cadência implacável de tronco, pernas e potência repetida', 6220, '#9B7BFF'],
  ['aot', 'Ackerman', 'Ackerman', 'Instinto de combate desperto — reflexo e intensidade fora da curva', 7000, '#A78BFA'],
  ['vikings', 'Berserker de Valhalla', 'Berserker', 'Fúria controlada sob cargas altas e tolerância bruta ao esforço', 7850, '#C084FC'],

  // ==========================================
  // ERA 3 — ELITE & MESTRES (NV. 21–30)
  // ==========================================
  ['saint_seiya', 'Cavaleiro de Bronze', 'Cav. Bronze', 'Cosmo aceso — sente o cansaço, mas jamais abandona a arena', 8775, '#A855F7'],
  ['naruto', 'Jonin / Anbu', 'Jonin / Anbu', 'Operador de elite com domínio técnico em múltiplas frentes', 9775, '#9B7BFF'],
  ['baki', 'Campeão da Arena Subterrânea', 'Arena Baki', 'Forjado sem regras fáceis, com volume e densidade de veterano', 10855, '#E879F9'],
  ['bleach', 'Tenente — Shikai', 'Shikai', 'Liberação inicial de poder espiritual e precisão afiada', 12020, '#F472B6'],
  ['one_piece', 'Supernova do Novo Mundo', 'Supernova', 'Ambição inquebrável cruzando mares de alta carga semanal', 13275, '#FB7185'],
  ['jjk', 'Feiticeiro Grau 1', 'Grau 1', 'Referência operacional — domina a tensão crítica com frieza', 14625, '#FF6B4A'],
  ['aot', 'Titã de Ataque', 'Titã Ataque', 'Marcha incessante para frente com volume colossal e recuperação rápida', 16070, '#F97316'],
  ['demon_slayer', 'Hashira — Pilar', 'Hashira', 'Pilar máximo da tropa em disciplina, técnica respiratória e constância', 17615, '#FB923C'],
  ['dragon_ball', 'Guerreiro Z', 'Guerreiro Z', 'Quebrou o teto biológico humano na base da gravidade aumentada', 19265, '#F59E0B'],
  ['solo_leveling', 'Caçador Rank S', 'Rank S', 'Poder incomensurável pelos padrões comuns — um exército de um homem só', 21025, '#FBBF24'],

  // ==========================================
  // ERA 4 — SUPER-HUMANOS & LENDAS (NV. 31–40)
  // ==========================================
  ['saint_seiya', 'Cavaleiro de Prata', 'Cav. Prata', 'Velocidade supersônica e carga sustentada muito acima da média', 22900, '#CBD5E1'],
  ['naruto', 'Sannin / Kage', 'Sannin / Kage', 'Lenda viva de longevidade atlética e liderança pelo exemplo', 24890, '#F59E0B'],
  ['got', 'Senhor dos Dragões', 'Sr. Dragões', 'Soberania aérea e fogo contínuo em ciclos longos de periodização', 27000, '#FB923C'],
  ['avatar', 'Mestre do Lótus Branco', 'Lótus Branco', 'Sabedoria marcial que harmoniza força, fôlego, combate e fluidez', 29235, '#34D399'],
  ['hxh', 'Mestre de Nen', 'Mestre Nen', 'Domínio absoluto de Hatsu — eficiência máxima sem desperdício de energia', 31600, '#22D3EE'],
  ['baki', 'Costas de Demônio', 'Hanma', 'Anatomia esculpida por anos de sobrecarga progressiva implacável', 34100, '#FF6B4A'],
  ['bleach', 'Capitão — Bankai', 'Bankai', 'Liberação plena — multiplica potência e densidade nos momentos decisivos', 36735, '#9B7BFF'],
  ['jjk', 'Expansão de Domínio', 'Exp. Domínio', 'Grau Especial — impõe seu próprio ritmo e território sobre qualquer prova', 39510, '#A855F7'],
  ['opm', 'Herói Classe S', 'Classe S', 'Anomalia física capaz de resolver sozinho cargas de nível desastre', 42430, '#F97316'],
  ['dragon_ball', 'Saiyajin de Elite', 'Saiyajin Elite', 'Efeito Zenkai — renasce objetivamente mais forte após cada ciclo pesado', 45500, '#FACC15'],

  // ==========================================
  // ERA 5 — PATAMAR CÓSMICO & DIVINO (NV. 41–50)
  // ==========================================
  ['naruto', 'Modo Sábio & Oito Portões', 'Oito Portões', 'Energia natural inesgotável fundida ao limite máximo do taijutsu', 48725, '#FF6B4A'],
  ['saint_seiya', 'Cavaleiro de Ouro', 'Cav. Ouro', 'Sétimo Sentido desperto — execução na velocidade da luz nas 12 Casas', 52110, '#FFB800'],
  ['demon_slayer', 'Respiração do Sol', 'Resp. do Sol', 'A forma primordial — cada movimento conecta-se em ciclo perpétuo sem falha', 55660, '#F97316'],
  ['dragon_ball', 'Super Saiyajin', 'Super Saiyajin', 'Transformação lendária que rompe platôs históricos de performance', 59380, '#FACC15'],
  ['avatar', 'Estado Avatar Pleno', 'Estado Avatar', 'Convergência cósmica de todas as vidas e domínios atléticos em um só corpo', 63275, '#38BDF8'],
  ['naruto', 'Rikudou (Seis Caminhos)', 'Rikudou', 'Transcendência shinobi — equilíbrio supremo entre mente, chakra e físico', 67350, '#FDE047'],
  ['one_piece', 'Yonkou — Gear 5', 'Gear 5', 'Ápice da liberdade física, Haki do Conquistador e ritmo inesgotável', 71610, '#EAB308'],
  ['solo_leveling', 'Monarca das Sombras', 'Monarca', 'Soberano absoluto que transformou cada sessão vencida em legião eterna', 76060, '#9B7BFF'],
  ['opm', 'Quebrador de Limitador', 'Sem Limitador', 'Removeu o teto imposto pela biologia através de constância inumana', 80705, '#A3E635'],
  ['dragon_ball', 'Instinto Superior', 'Instinto Sup.', 'Ápice mortal superado — o corpo reage e evolui em perfeição automática', 86000, '#C8FF47'],
] as const;

const LEVEL_51_BASE_MIN_POINTS = 86000 + getAscensionStepPoints(1, 1);

/**
 * Escada principal de 50 patamares divididos em 5 Eras (10 níveis por Era),
 * incorporando todos os 18 universos do catálogo multiverso e emendando continuamente
 * na Ascensão Infinita (`Nv. 51+` / `Instinto Superior ★1+`).
 */
export const RANKING_TIERS: readonly RankingTier[] = RAW_50_LADDER_SPECS.map(
  ([universe, title, shortLabel, tagline, minPoints, accentColor], idx) => {
    const level = idx + 1;
    const era = (Math.floor(idx / 10) + 1) as 1 | 2 | 3 | 4 | 5;
    const nextMin =
      idx < RAW_50_LADDER_SPECS.length - 1
        ? RAW_50_LADDER_SPECS[idx + 1][4]
        : LEVEL_51_BASE_MIN_POINTS;

    return {
      level,
      era,
      isAscension: false,
      ascensionStars: 0,
      universe,
      title,
      shortLabel,
      tagline,
      minPoints,
      maxPoints: nextMin - 1,
      accentColor,
    };
  }
);

/**
 * Constrói deterministicamente qualquer patamar de Ascensão Infinita (`level >= 51`),
 * preservando o título máximo conquistado (`Instinto Superior ★k`) sem resetar a escada.
 */
export function buildAscensionRankingTier(level: number, scale = 1): RankingTier {
  const safeLevel = Math.max(BASE_RANKING_MAX_LEVEL + 1, Math.floor(level));
  const stars = safeLevel - BASE_RANKING_MAX_LEVEL;
  const safeScale = Math.max(0.05, scale);

  const base50Min =
    scale === 1
      ? RAW_50_LADDER_SPECS[BASE_RANKING_MAX_LEVEL - 1][4]
      : Math.max(
          BASE_RANKING_MAX_LEVEL - 1,
          Math.round(RAW_50_LADDER_SPECS[BASE_RANKING_MAX_LEVEL - 1][4] * safeScale)
        );

  let minPoints = base50Min;
  for (let s = 1; s <= stars; s++) {
    minPoints += getAscensionStepPoints(s, scale);
  }
  const nextMinPoints = minPoints + getAscensionStepPoints(stars + 1, scale);

  const universe =
    ASCENSION_COSMIC_UNIVERSES[(stars - 1) % ASCENSION_COSMIC_UNIVERSES.length];
  const accentColor =
    ASCENSION_ACCENT_CYCLE[(stars - 1) % ASCENSION_ACCENT_CYCLE.length];

  return {
    level: safeLevel,
    era: 5,
    isAscension: true,
    ascensionStars: stars,
    universe,
    title: `Instinto Superior ★${stars}`,
    shortLabel: `Ascensão ★${stars}`,
    tagline: `Ascensão Infinita ★${stars} — provação cósmica além do 50º patamar sem perder sua coroa`,
    minPoints,
    maxPoints: nextMinPoints - 1,
    accentColor,
  };
}

export function getScaledRankingTiers(scale = 1): RankingTier[] {
  if (scale === 1) {
    return [...RANKING_TIERS];
  }

  const safeScale = Math.max(0.05, scale);
  const scaledMinPoints = RANKING_TIERS.map((tier, idx) =>
    idx === 0 ? 0 : Math.max(idx, Math.round(tier.minPoints * safeScale))
  );
  const level51Min =
    scaledMinPoints[scaledMinPoints.length - 1] + getAscensionStepPoints(1, safeScale);

  return RANKING_TIERS.map((tier, idx) => {
    const minPoints = scaledMinPoints[idx];
    const nextMin =
      idx < RANKING_TIERS.length - 1 ? scaledMinPoints[idx + 1] : level51Min;
    return {
      ...tier,
      minPoints,
      maxPoints: Math.max(minPoints, nextMin - 1),
    };
  });
}

/**
 * Resolve qualquer nível (`1..50` fixos ou `51+` em Ascensão Infinita) com suporte opcional a `scale`.
 */
export function getRankingTierByLevel(level: number, scale = 1): RankingTier {
  const safeLevel = Math.max(1, Math.floor(Number.isFinite(level) ? level : 1));
  if (safeLevel <= BASE_RANKING_MAX_LEVEL) {
    const ladder = scale === 1 ? RANKING_TIERS : getScaledRankingTiers(scale);
    return ladder[safeLevel - 1] ?? ladder[0];
  }
  return buildAscensionRankingTier(safeLevel, scale);
}

export interface ResolvedTierProgression {
  tier: RankingTier;
  nextTier: RankingTier;
  pointsToNextTier: number;
  progressPercent: number;
}

/**
 * Resolve de forma determinística o patamar atual (`1..50` ou `51+` em Ascensão Infinita),
 * o próximo patamar (sempre presente graças à progressão infinita), os pontos restantes e o `%` da barra.
 */
export function resolveTierByPoints(
  rawPoints: number,
  options?: { scale?: number }
): ResolvedTierProgression {
  const safePoints = Math.max(0, Math.round(Number.isFinite(rawPoints) ? rawPoints : 0));
  const scale = options?.scale ?? 1;
  const ladder = getScaledRankingTiers(scale);

  let tier: RankingTier;
  let nextTier: RankingTier;

  const topBaseTier = ladder[ladder.length - 1];
  const level51Tier = buildAscensionRankingTier(BASE_RANKING_MAX_LEVEL + 1, scale);

  if (safePoints < level51Tier.minPoints) {
    let tierIndex = 0;
    for (let i = ladder.length - 1; i >= 0; i--) {
      if (safePoints >= ladder[i].minPoints) {
        tierIndex = i;
        break;
      }
    }
    tier = ladder[tierIndex];
    nextTier =
      tierIndex < ladder.length - 1 ? ladder[tierIndex + 1] : level51Tier;
  } else {
    // Busca progressiva nos degraus de Ascensão Infinita (51, 52, 53...)
    let currentAscLevel = BASE_RANKING_MAX_LEVEL + 1;
    let currentAscTier = level51Tier;
    // Limite de segurança de 10.000 estrelas contra inputs astronômicos artificiais
    while (
      currentAscLevel < BASE_RANKING_MAX_LEVEL + 10_000 &&
      currentAscTier.maxPoints !== null &&
      safePoints > currentAscTier.maxPoints
    ) {
      currentAscLevel += 1;
      currentAscTier = buildAscensionRankingTier(currentAscLevel, scale);
    }
    tier = currentAscTier;
    nextTier = buildAscensionRankingTier(currentAscLevel + 1, scale);
  }

  // Garante consistência caso safePoints esteja entre topBaseTier e level51Tier
  if (!tier) {
    tier = topBaseTier;
  }

  const span = Math.max(1, nextTier.minPoints - tier.minPoints);
  const gainedInTier = Math.max(0, safePoints - tier.minPoints);
  const progressPercent = Math.min(99, Math.max(0, Math.round((gainedInTier / span) * 100)));
  const pointsToNextTier = Math.max(0, nextTier.minPoints - safePoints);

  return {
    tier,
    nextTier,
    pointsToNextTier,
    progressPercent,
  };
}

export function resolveSportTierByPoints(rawPoints: number): ResolvedTierProgression {
  return resolveTierByPoints(rawPoints, { scale: SPORT_RANK_SCALE });
}
