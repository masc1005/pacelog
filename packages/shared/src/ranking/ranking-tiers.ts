import type { RankingTier, RankTierCode } from './ranking.types.js';

/**
 * Escada progressiva de 7 patamares inspirada em tropos clássicos de evolução de anime,
 * alinhada à paleta escura PRECISION TELEMETRY:
 * Cinza (#8F9380) -> Azul (#5CA9E6) -> Ciano (#22D3EE) -> Roxo (#A855F7)
 * -> Laranja (#FF6B35) -> Amarelo/Dourado (#FFB800) -> Verde-Lima Neon (#D4F684)
 */
export const RANKING_TIERS: readonly RankingTier[] = [
  {
    code: 'F',
    title: 'Figurante de Fundo',
    shortLabel: 'Figurante',
    archetypeName: 'NPC do Episódio 1',
    tagline: 'NPC que cai no primeiro soco do episódio 1 — a jornada ainda vai começar.',
    minPoints: 0,
    maxPoints: 99,
    accentColor: '#8F9380',
    emblemKey: 'figurante_f',
  },
  {
    code: 'E',
    title: 'Recruta Desengonçado',
    shortLabel: 'Recruta',
    archetypeName: 'Novato da Base',
    tagline: 'Sobra vontade, falta fôlego — ainda tropeça no próprio cadarço.',
    minPoints: 100,
    maxPoints: 249,
    accentColor: '#5CA9E6',
    emblemKey: 'recruta_e',
  },
  {
    code: 'D',
    title: 'Aprendiz de Dojo',
    shortLabel: 'Aprendiz',
    archetypeName: 'Discípulo de Treinamento',
    tagline: 'Já aguenta o aquecimento pesado sem pedir arrego.',
    minPoints: 250,
    maxPoints: 499,
    accentColor: '#22D3EE',
    emblemKey: 'aprendiz_d',
  },
  {
    code: 'C',
    title: 'Lutador de Torneio Local',
    shortLabel: 'Competidor',
    archetypeName: 'Finalista das Preliminares',
    tagline: 'Passou das preliminares e já tem rival declarado no arco.',
    minPoints: 500,
    maxPoints: 849,
    accentColor: '#A855F7',
    emblemKey: 'torneio_c',
  },
  {
    code: 'B',
    title: 'Capitão de Esquadrão',
    shortLabel: 'Capitão',
    archetypeName: 'Líder da Vanguarda',
    tagline: 'Consistência pesada; entra em cena quando o treino aperta de verdade.',
    minPoints: 850,
    maxPoints: 1299,
    accentColor: '#FF6B35',
    emblemKey: 'capitao_b',
  },
  {
    code: 'A',
    title: 'Comandante de Elite',
    shortLabel: 'Elite',
    archetypeName: 'Caçador Classe S-Beta',
    tagline: 'Evolução constante em múltiplas frentes, aura intimidadora no radar.',
    minPoints: 1300,
    maxPoints: 1799,
    accentColor: '#FFB800',
    emblemKey: 'comandante_a',
  },
  {
    code: 'S',
    title: 'Lenda Absoluta',
    shortLabel: 'Lenda',
    archetypeName: 'Protagonista no Auge',
    tagline: 'Quebrou o limitador — nível final de temporada.',
    minPoints: 1800,
    maxPoints: null,
    accentColor: '#D4F684',
    emblemKey: 'lenda_s',
  },
] as const;

export function getRankingTierByCode(code: RankTierCode): RankingTier {
  const found = RANKING_TIERS.find((t) => t.code === code);
  return found ?? RANKING_TIERS[0];
}

export interface ResolvedTierProgression {
  tier: RankingTier;
  nextTier: RankingTier | null;
  pointsToNextTier: number;
  progressPercent: number;
}

/**
 * Resolve de forma determinística o tier atual, o próximo tier, os pontos restantes
 * e o percentual de progresso dentro da faixa atual.
 */
export function resolveTierByPoints(rawPoints: number): ResolvedTierProgression {
  const safePoints = Math.max(0, Math.round(Number.isFinite(rawPoints) ? rawPoints : 0));

  let tierIndex = 0;
  for (let i = RANKING_TIERS.length - 1; i >= 0; i--) {
    if (safePoints >= RANKING_TIERS[i].minPoints) {
      tierIndex = i;
      break;
    }
  }

  const tier = RANKING_TIERS[tierIndex];
  const nextTier = tierIndex < RANKING_TIERS.length - 1 ? RANKING_TIERS[tierIndex + 1] : null;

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
