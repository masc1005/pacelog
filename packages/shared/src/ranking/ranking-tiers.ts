import type { RankingTier, RankUniverse } from './ranking.types.js';

/**
 * Fator de escala aplicado aos thresholds `minPoints` para sub-ranks individuais por esporte.
 * Permite progressão realista para atletas multiesportivos sem banalizar a subida.
 */
export const SPORT_RANK_SCALE = 0.45;

export const RANK_UNIVERSE_LABELS: Record<RankUniverse, string> = {
  base: 'Base',
  aot: 'Attack on Titan',
  naruto: 'Naruto',
  saint_seiya: 'Cavaleiros do Zodíaco',
  dragon_ball: 'Dragon Ball',
};

/**
 * Escada hardcore de 25 patamares com curva exponencial inspirada em universos de anime
 * (Base, Attack on Titan, Naruto, Cavaleiros do Zodíaco e Dragon Ball),
 * alinhada à paleta escura PRECISION TELEMETRY v2.
 */
export const RANKING_TIERS: readonly RankingTier[] = [
  {
    level: 1,
    universe: 'base',
    title: 'Humano Comum',
    shortLabel: 'Humano Comum',
    tagline: 'Poder de luta 5 — ponto de partida fora do sofá',
    minPoints: 0,
    maxPoints: 149,
    accentColor: '#8F9380',
  },
  {
    level: 2,
    universe: 'aot',
    title: 'Recruta das Muralhas',
    shortLabel: 'Recruta',
    tagline: 'Cadete do 104º Esquadrão aprendendo a sobreviver ao treino',
    minPoints: 150,
    maxPoints: 349,
    accentColor: '#94A3B8',
  },
  {
    level: 3,
    universe: 'naruto',
    title: 'Estudante da Academia',
    shortLabel: 'Academia',
    tagline: 'Primeiros passos de disciplina, ainda sem constância',
    minPoints: 350,
    maxPoints: 649,
    accentColor: '#5CA9E6',
  },
  {
    level: 4,
    universe: 'aot',
    title: 'Soldado da Tropa de Exploração',
    shortLabel: 'Tropa Expl.',
    tagline: 'Já encara a rotina sob pressão sem recuar',
    minPoints: 650,
    maxPoints: 1049,
    accentColor: '#38BDF8',
  },
  {
    level: 5,
    universe: 'naruto',
    title: 'Genin',
    shortLabel: 'Genin',
    tagline: 'Primeiras missões reais e ritmo semanal formado',
    minPoints: 1050,
    maxPoints: 1549,
    accentColor: '#22D3EE',
  },
  {
    level: 6,
    universe: 'saint_seiya',
    title: 'Aspirante do Santuário',
    shortLabel: 'Aspirante',
    tagline: 'Treino bruto sem armadura, forjando resistência para despertar o Cosmo',
    minPoints: 1550,
    maxPoints: 2199,
    accentColor: '#2DD4BF',
  },
  {
    level: 7,
    universe: 'naruto',
    title: 'Chunin',
    shortLabel: 'Chunin',
    tagline: 'Controle de ritmo, técnica sólida e evolução visível',
    minPoints: 2200,
    maxPoints: 2999,
    accentColor: '#34D399',
  },
  {
    level: 8,
    universe: 'aot',
    title: 'Ackerman',
    shortLabel: 'Ackerman',
    tagline: 'Ápice físico humano — reflexo, técnica e intensidade fora da curva',
    minPoints: 3000,
    maxPoints: 3999,
    accentColor: '#10B981',
  },
  {
    level: 9,
    universe: 'aot',
    title: 'Titã de Ataque',
    shortLabel: 'Titã Ataque',
    tagline: 'Força bruta colossal, volume alto e recuperação acelerada',
    minPoints: 4000,
    maxPoints: 5199,
    accentColor: '#818CF8',
  },
  {
    level: 10,
    universe: 'naruto',
    title: 'Jonin / Anbu',
    shortLabel: 'Jonin / Anbu',
    tagline: 'Elite operacional com domínio de múltiplas frentes',
    minPoints: 5200,
    maxPoints: 6599,
    accentColor: '#9B7BFF',
  },
  {
    level: 11,
    universe: 'saint_seiya',
    title: 'Cavaleiro de Bronze',
    shortLabel: 'Cav. Bronze',
    tagline: 'Despertou o Cosmo; sente o cansaço, mas nunca abandona o treino',
    minPoints: 6600,
    maxPoints: 8299,
    accentColor: '#C084FC',
  },
  {
    level: 12,
    universe: 'naruto',
    title: 'Sannin / Kage',
    shortLabel: 'Sannin / Kage',
    tagline: 'Referência de consistência e alto rendimento sustentado',
    minPoints: 8300,
    maxPoints: 10299,
    accentColor: '#E879F9',
  },
  {
    level: 13,
    universe: 'dragon_ball',
    title: 'Guerreiro Z',
    shortLabel: 'Guerreiro Z',
    tagline: 'Quebrou o teto biológico humano na base do treino pesado',
    minPoints: 10300,
    maxPoints: 12599,
    accentColor: '#FB923C',
  },
  {
    level: 14,
    universe: 'saint_seiya',
    title: 'Cavaleiro de Prata',
    shortLabel: 'Cav. Prata',
    tagline: 'Velocidade supersônica e carga muito acima da média',
    minPoints: 12600,
    maxPoints: 15299,
    accentColor: '#CBD5E1',
  },
  {
    level: 15,
    universe: 'naruto',
    title: 'Modo Sábio / Jinchuriki',
    shortLabel: 'Modo Sábio',
    tagline: 'Energia quase inesgotável e aderência pesada de longo prazo',
    minPoints: 15300,
    maxPoints: 18499,
    accentColor: '#FF6B4A',
  },
  {
    level: 16,
    universe: 'dragon_ball',
    title: 'Saiyajin de Elite',
    shortLabel: 'Saiyajin Elite',
    tagline: 'Efeito Zenkai — volta mais forte após cada ciclo de sobrecarga',
    minPoints: 18500,
    maxPoints: 22199,
    accentColor: '#F97316',
  },
  {
    level: 17,
    universe: 'naruto',
    title: 'Rikudou (Seis Caminhos)',
    shortLabel: 'Rikudou',
    tagline: 'Patamar máximo do universo ninja',
    minPoints: 22200,
    maxPoints: 26499,
    accentColor: '#F59E0B',
  },
  {
    level: 18,
    universe: 'saint_seiya',
    title: 'Cavaleiro de Ouro',
    shortLabel: 'Cav. Ouro',
    tagline: 'Sétimo Sentido desperto — velocidade da luz nas 12 Casas',
    minPoints: 26500,
    maxPoints: 31499,
    accentColor: '#FFB800',
  },
  {
    level: 19,
    universe: 'dragon_ball',
    title: 'Super Saiyajin',
    shortLabel: 'Super Saiyajin',
    tagline: 'Quebra lendária de platô e salto real de performance',
    minPoints: 31500,
    maxPoints: 37499,
    accentColor: '#FACC15',
  },
  {
    level: 20,
    universe: 'saint_seiya',
    title: 'Oitavo Sentido (Arayashiki)',
    shortLabel: 'Arayashiki',
    tagline: 'Domínio mental e físico que ultrapassa a exaustão extrema',
    minPoints: 37500,
    maxPoints: 44499,
    accentColor: '#FDE047',
  },
  {
    level: 21,
    universe: 'dragon_ball',
    title: 'Super Saiyajin 3',
    shortLabel: 'SSJ 3',
    tagline: 'Força e volume levados ao limite da forma mortal',
    minPoints: 44500,
    maxPoints: 52499,
    accentColor: '#BEF264',
  },
  {
    level: 22,
    universe: 'saint_seiya',
    title: 'Armadura Divina',
    shortLabel: 'Armad. Divina',
    tagline: 'Cosmo elevado ao nível dos deuses em consistência de anos',
    minPoints: 52500,
    maxPoints: 61999,
    accentColor: '#EAB308',
  },
  {
    level: 23,
    universe: 'dragon_ball',
    title: 'Super Saiyajin Blue',
    shortLabel: 'SSJ Blue',
    tagline: 'Ki Divino — intensidade brutal com controle técnico cirúrgico',
    minPoints: 62000,
    maxPoints: 72999,
    accentColor: '#00E5FF',
  },
  {
    level: 24,
    universe: 'saint_seiya',
    title: 'Deus do Olimpo',
    shortLabel: 'Deus Olimpo',
    tagline: 'Cosmo supremo — disciplina e evolução raras',
    minPoints: 73000,
    maxPoints: 85999,
    accentColor: '#A3E635',
  },
  {
    level: 25,
    universe: 'dragon_ball',
    title: 'Instinto Superior',
    shortLabel: 'Instinto Sup.',
    tagline: 'Topo absoluto — o corpo executa em perfeição automática',
    minPoints: 86000,
    maxPoints: null,
    accentColor: '#C8FF47',
  },
] as const;

export function getRankingTierByLevel(level: number): RankingTier {
  const found = RANKING_TIERS.find((t) => t.level === level);
  return found ?? RANKING_TIERS[0];
}

export function getScaledRankingTiers(scale = 1): RankingTier[] {
  if (scale === 1) {
    return [...RANKING_TIERS];
  }

  const safeScale = Math.max(0.05, scale);
  const scaledMinPoints = RANKING_TIERS.map((tier, idx) =>
    idx === 0 ? 0 : Math.max(idx, Math.round(tier.minPoints * safeScale))
  );

  return RANKING_TIERS.map((tier, idx) => {
    const minPoints = scaledMinPoints[idx];
    const nextMin = idx < RANKING_TIERS.length - 1 ? scaledMinPoints[idx + 1] : null;
    return {
      ...tier,
      minPoints,
      maxPoints: nextMin !== null ? Math.max(minPoints, nextMin - 1) : null,
    };
  });
}

export interface ResolvedTierProgression {
  tier: RankingTier;
  nextTier: RankingTier | null;
  pointsToNextTier: number;
  progressPercent: number;
}

/**
 * Resolve de forma determinística o patamar atual (1 a 25), o próximo patamar,
 * os pontos restantes e o percentual de progresso dentro da faixa atual.
 * Aceita `options.scale` (ex: `SPORT_RANK_SCALE`) para sub-ranks por modalidade.
 */
export function resolveTierByPoints(
  rawPoints: number,
  options?: { scale?: number }
): ResolvedTierProgression {
  const safePoints = Math.max(0, Math.round(Number.isFinite(rawPoints) ? rawPoints : 0));
  const ladder = getScaledRankingTiers(options?.scale ?? 1);

  let tierIndex = 0;
  for (let i = ladder.length - 1; i >= 0; i--) {
    if (safePoints >= ladder[i].minPoints) {
      tierIndex = i;
      break;
    }
  }

  const tier = ladder[tierIndex];
  const nextTier = tierIndex < ladder.length - 1 ? ladder[tierIndex + 1] : null;

  if (!nextTier) {
    return {
      tier,
      nextTier: null,
      pointsToNextTier: 0,
      progressPercent: 100,
    };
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
