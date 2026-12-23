export type SessionRpeLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type SessionRpeTone = 'emerald' | 'sky' | 'amber' | 'coral';

export type SessionRpeSportSlug =
  | 'running'
  | 'boxing'
  | 'jiujitsu'
  | 'cycling'
  | 'swimming'
  | 'football'
  | 'futevolei'
  | 'fitdance'
  | 'default';

export interface SessionRpeGlobalEntry {
  level: SessionRpeLevel;
  label: string;
  tone: SessionRpeTone;
}

export interface SessionRpeDescriptor {
  level: SessionRpeLevel;
  label: string;
  description: string;
  tone: SessionRpeTone;
}

export const SESSION_RPE_LEVELS: readonly SessionRpeLevel[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
] as const;

export const SESSION_RPE_GLOBAL_SCALE: Record<SessionRpeLevel, SessionRpeGlobalEntry> = {
  1: { level: 1, label: 'Muito Leve', tone: 'emerald' },
  2: { level: 2, label: 'Leve', tone: 'emerald' },
  3: { level: 3, label: 'Moderado', tone: 'emerald' },
  4: { level: 4, label: 'Um Pouco Difícil', tone: 'sky' },
  5: { level: 5, label: 'Difícil', tone: 'sky' },
  6: { level: 6, label: 'Difícil+', tone: 'sky' },
  7: { level: 7, label: 'Muito Difícil', tone: 'amber' },
  8: { level: 8, label: 'Intenso', tone: 'amber' },
  9: { level: 9, label: 'Quase Máximo', tone: 'coral' },
  10: { level: 10, label: 'Esforço Máximo', tone: 'coral' },
};

export const SESSION_RPE_DESCRIPTIONS_BY_SPORT: Record<
  SessionRpeSportSlug,
  Record<SessionRpeLevel, string>
> = {
  running: {
    1: 'Caminhada ou trote bem solto',
    2: 'Trote leve, respiração nasal tranquila',
    3: 'Rodagem confortável, conversa em frases completas',
    4: 'Base aeróbica firme, conversa em frases curtas',
    5: 'Ritmo constante, respiração controlada e rápida',
    6: 'Tempo run controlado, foco na cadência',
    7: 'Ritmo forte de prova, fala entrecortada',
    8: 'Tiros ou limiar alto, pernas e fôlego cobrando',
    9: 'Ritmo no limite, quase sem ar para manter o pace',
    10: 'Sprint final all-out, esgotamento total',
  },
  boxing: {
    1: 'Soltura articular e movimentação leve',
    2: 'Sombra tranquila, foco só em base e postura',
    3: 'Técnica cadenciada, respiração controlada',
    4: 'Saco e manopla em ritmo firme e constante',
    5: 'Rounds contínuos, suor moderado e guarda ativa',
    6: 'Combinações fortes, exige foco para manter a guarda',
    7: 'Rounds duros ou sparring técnico em ritmo alto',
    8: 'Sparring pesado, braços pesando e fôlego curto',
    9: 'Pressão máxima nos rounds finais, quase sem gás',
    10: 'Guerra no ringue, exaustão total',
  },
  jiujitsu: {
    1: 'Mobilidade e movimentação de aquecimento',
    2: 'Drill técnico bem solto, sem resistência',
    3: 'Posições e flow roll bem controlado',
    4: 'Rolas leves, ritmo contínuo e respiração firme',
    5: 'Rolas consistentes, pegada e isometria constantes',
    6: 'Treino forte, exigindo foco em transições e defesa',
    7: 'Rolas duros, pegada queimando e fôlego curto',
    8: 'Sparring intenso de competição, alta pressão',
    9: 'Rolas seguidos no limite, quase sem gás',
    10: 'Ritmo máximo de campeonato, esgotamento total',
  },
  cycling: {
    1: 'Giro bem leve para soltar as pernas',
    2: 'Pedal recreativo, respiração tranquila',
    3: 'Giro aeróbico confortável, conversa fácil',
    4: 'Ritmo firme no plano, cadência constante',
    5: 'Esforço contínuo, subidas moderadas',
    6: 'Ritmo forte de pelotão ou contra o vento',
    7: 'Limiar sustentado, pernas ardendo e fala curta',
    8: 'Subidas duras ou ataques fortes, pouco fôlego',
    9: 'Sprint ou escalada no limite das pernas',
    10: 'Esforço máximo, sem reserva para girar',
  },
  swimming: {
    1: 'Soltura na água, braçada bem leve',
    2: 'Nado contínuo fácil, respiração tranquila',
    3: 'Ritmo aeróbico confortável, técnica limpa',
    4: 'Séries firmes mantendo a eficiência da braçada',
    5: 'Ritmo constante, respiração mais exigida',
    6: 'Séries fortes, foco para não perder o deslize',
    7: 'Nado intenso, pouco descanso na borda',
    8: 'Tiros fortes, braços pesando e fôlego curto',
    9: 'Ritmo de prova no limite, quase sem ar',
    10: 'Sprint máximo na piscina, exaustão total',
  },
  football: {
    1: 'Aquecimento leve com bola',
    2: 'Roda de bobinho ou toque solto',
    3: 'Jogo cadenciado, movimentação confortável',
    4: 'Partida constante, trotes e marcação firme',
    5: 'Jogo movimentado, idas e voltas contínuas',
    6: 'Ritmo forte, arrancadas frequentes',
    7: 'Jogo puxado, poucas pausas para recuperar o ar',
    8: 'Partida intensa, sprints repetidos e pernas pesadas',
    9: 'Alta intensidade até o apito, quase sem gás',
    10: 'Jogo no limite máximo, esgotamento total',
  },
  futevolei: {
    1: 'Altinha bem solta para aquecer',
    2: 'Fundamentos leves na areia, sem desgaste',
    3: 'Jogos tranquilos, deslocamento confortável',
    4: 'Partidas firmes, boa movimentação na areia',
    5: 'Jogos constantes, areia começando a pesar',
    6: 'Disputa forte, ataques e defesas frequentes',
    7: 'Jogos longos e puxados, pernas e fôlego cobrando',
    8: 'Sequência intensa na areia, saltos exigentes',
    9: 'Pontos decisivos no limite, quase sem reserva',
    10: 'Exaustão total na areia',
  },
  fitdance: {
    1: 'Alongamento ou passos bem leves',
    2: 'Coreografias tranquilas, pouco desgaste',
    3: 'Aula solta e fluida, conversa fácil',
    4: 'Ritmo animado, suor leve e movimento firme',
    5: 'Aula ativa, cardio constante entre músicas',
    6: 'Coreografias intensas, exige foco e coordenação',
    7: 'Sequência puxada, poucas pausas e fôlego curto',
    8: 'Aula pesada com saltos, suor intenso',
    9: 'Ritmo no limite, pernas e fôlego pedindo pausa',
    10: 'Entrega máxima até a última música',
  },
  default: {
    1: 'Esforço mínimo ou recuperação ativa',
    2: 'Ritmo confortável, respiração tranquila',
    3: 'Ritmo moderado, conversa fácil',
    4: 'Esforço firme e sustentável, conversa curta',
    5: 'Respiração acelerada, esforço constante',
    6: 'Ritmo forte, exige foco para manter',
    7: 'Fala entrecortada, alta exigência física',
    8: 'Ritmo pesado, quase sem fôlego para falar',
    9: 'Respiração no limite, quase sem reserva',
    10: 'Limite absoluto, exaustão total',
  },
};

export function clampSessionRpeLevel(rpe: number): SessionRpeLevel {
  if (!Number.isFinite(rpe)) return 1;
  const rounded = Math.round(rpe);
  if (rounded <= 1) return 1;
  if (rounded >= 10) return 10;
  return rounded as SessionRpeLevel;
}

export function getSessionRpeDescriptor(
  rpe: number,
  sportSlug?: string | null
): SessionRpeDescriptor {
  const level = clampSessionRpeLevel(rpe);
  const globalEntry = SESSION_RPE_GLOBAL_SCALE[level];
  const normalizedSlug = sportSlug?.trim().toLowerCase() ?? '';
  const sportMap =
    Object.prototype.hasOwnProperty.call(SESSION_RPE_DESCRIPTIONS_BY_SPORT, normalizedSlug)
      ? SESSION_RPE_DESCRIPTIONS_BY_SPORT[normalizedSlug as SessionRpeSportSlug]
      : SESSION_RPE_DESCRIPTIONS_BY_SPORT.default;

  return {
    level,
    label: globalEntry.label,
    description: sportMap[level],
    tone: globalEntry.tone,
  };
}
