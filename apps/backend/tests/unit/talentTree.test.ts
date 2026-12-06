import { describe, expect, it } from 'vitest';
import {
  TalentTreeSchema,
  previewTalentTreeStructure,
  resolveAthleteBuild,
} from '@pacelog/shared';
import { computeTalentTreeFromData } from '../../src/modules/ranking/talent-tree.service.js';
import {
  computeRankingDetailsFromData,
  computeRankingSummaryFromData,
  type RankingSessionRecord,
} from '../../src/modules/ranking/ranking.service.js';

const BASE_REF = new Date('2026-10-18T12:00:00.000Z');
const MS_PER_DAY = 24 * 60 * 60 * 1000;

describe('Dynamic Talent Tree & Athlete Build Engine', () => {
  it('resolve builds clássicas e sinergias para todas as combinações de esportes', () => {
    const soloStrength = resolveAthleteBuild(['strength']);
    expect(soloStrength.name).toBe('Forjador de Ferro');
    expect(soloStrength.synergyCount).toBe(2); // Tríade PPL + Simetria 5 Poses

    const combatHybrid = resolveAthleteBuild(['boxing', 'strength', 'running']);
    expect(combatHybrid.name).toBe('Combate Híbrido');
    expect(combatHybrid.branchesCount).toBe(3);
    expect(combatHybrid.hasCapstone).toBe(true);
    expect(combatHybrid.synergyCount).toBe(4); // 3 pontes + 1 Nó Supremo

    const mma = resolveAthleteBuild(['boxing', 'jiujitsu', 'strength']);
    expect(mma.name).toBe('Artista Marcial / MMA');

    const ironEngine = resolveAthleteBuild(['running', 'cycling', 'swimming']);
    expect(ironEngine.name).toBe('Triatleta / Iron Engine');

    const hybrid = resolveAthleteBuild(['strength', 'running']);
    expect(hybrid.name).toBe('Atleta Híbrido');

    const rhythm = resolveAthleteBuild(['strength', 'fitdance']);
    expect(rhythm.name).toBe('Ritmo & Estética');

    const poly = resolveAthleteBuild(['swimming', 'football', 'fitdance']);
    expect(poly.name).toBe('Poliatleta');
    expect(poly.hasCapstone).toBe(true);

    const preview = previewTalentTreeStructure(['boxing', 'strength', 'running']);
    expect(preview.coreNodes).toHaveLength(3);
    expect(preview.branches).toHaveLength(3);
    expect(preview.synergies.map((s) => s.title)).toEqual(
      expect.arrayContaining(['Poder de Nocaute', 'Gás de 12º Round', 'Motor Híbrido'])
    );
    expect(preview.capstone?.title).toBe('Sinergia Total');
  });

  it('evolui nós do Tronco, Ramos, Sinergias e Nó Supremo a partir de sessões multiesportivas reais', () => {
    const sessions: RankingSessionRecord[] = [];
    // 6 semanas treinando Boxe + Musculação + Corrida na mesma semana
    for (let w = 0; w < 6; w++) {
      sessions.push(
        {
          id: `bx-${w}-1`,
          sportKey: 'boxing',
          startedAt: new Date(BASE_REF.getTime() - (w * 7 + 1) * MS_PER_DAY),
          durationSeconds: 3600,
          rpe: 8,
          metrics: { roundsCount: 10, sparring: true },
        },
        {
          id: `bx-${w}-2`,
          sportKey: 'boxing',
          startedAt: new Date(BASE_REF.getTime() - (w * 7 + 4) * MS_PER_DAY),
          durationSeconds: 3600,
          rpe: 7,
          metrics: { roundsCount: 8, techniquesFocus: ['jab-direto'] },
        },
        {
          id: `st-${w}`,
          sportKey: 'strength',
          startedAt: new Date(BASE_REF.getTime() - (w * 7 + 2) * MS_PER_DAY),
          durationSeconds: 3600,
          rpe: 8,
          metrics: { completedSets: 16, totalVolumeKg: 6500 },
        },
        {
          id: `rn-${w}-1`,
          sportKey: 'running',
          startedAt: new Date(BASE_REF.getTime() - (w * 7 + 3) * MS_PER_DAY),
          durationSeconds: 3000,
          rpe: 7,
          metrics: { distanceKm: 9 },
        },
        {
          id: `rn-${w}-2`,
          sportKey: 'running',
          startedAt: new Date(BASE_REF.getTime() - (w * 7 + 5) * MS_PER_DAY),
          durationSeconds: 3000,
          rpe: 7,
          metrics: { distanceKm: 8 },
        }
      );
    }

    const tree = computeTalentTreeFromData({
      sessions,
      userSports: [
        { sportKey: 'boxing', displayName: 'Boxe', isActive: true },
        { sportKey: 'strength', displayName: 'Musculação', isActive: true },
        { sportKey: 'running', displayName: 'Corrida', isActive: true },
      ],
      readinessCount: 10,
      physiqueAssessmentsCount: 2,
    });

    expect(TalentTreeSchema.safeParse(tree).success).toBe(true);
    expect(tree.build.name).toBe('Combate Híbrido');
    expect(tree.totalTalentLevels).toBeGreaterThan(5);
    expect(tree.totalTalentXp).toBeGreaterThan(300);

    // 6 semanas combinadas destrava Nv. 2 (meta 5) nas 3 pontes de sinergia e Nv. 2 (meta 4) no Nó Supremo
    for (const syn of tree.synergyNodes) {
      expect(syn.level).toBeGreaterThanOrEqual(2);
    }
    expect(tree.capstoneNode?.level).toBeGreaterThanOrEqual(2);
  });

  it('cumpre a Regra de Ouro: arquivar um esporte oculta o ramo na árvore sem apagar o histórico nem rebaixar o Rank Geral', () => {
    const sessions: RankingSessionRecord[] = [];
    for (let d = 0; d < 14; d++) {
      sessions.push({
        id: `box-hist-${d}`,
        sportKey: 'boxing',
        startedAt: new Date(BASE_REF.getTime() - d * 2 * MS_PER_DAY),
        durationSeconds: 3600,
        rpe: 8,
        metrics: { roundsCount: 10, sparring: true },
      });
    }
    for (let d = 0; d < 12; d++) {
      sessions.push({
        id: `run-hist-${d}`,
        sportKey: 'running',
        startedAt: new Date(BASE_REF.getTime() - (d * 2 + 1) * MS_PER_DAY),
        durationSeconds: 3000,
        rpe: 7,
        metrics: { distanceKm: 8 },
      });
    }

    const activeBothSports = [
      { sportKey: 'running', displayName: 'Corrida', isActive: true },
      { sportKey: 'boxing', displayName: 'Boxe', isActive: true },
    ];
    const archivedBoxingSports = [
      { sportKey: 'running', displayName: 'Corrida', isActive: true },
      { sportKey: 'boxing', displayName: 'Boxe', isActive: false },
    ];

    const rankWhenBothActive = computeRankingSummaryFromData({
      sessions,
      userSports: activeBothSports,
      referenceDate: BASE_REF,
    });
    const rankWhenBoxingArchived = computeRankingSummaryFromData({
      sessions,
      userSports: archivedBoxingSports,
      referenceDate: BASE_REF,
    });

    // O Rank Geral NÃO é rebaixado nem perde pontos ao desativar um esporte!
    expect(rankWhenBoxingArchived.overall.points).toBe(rankWhenBothActive.overall.points);
    expect(rankWhenBoxingArchived.overall.tier.level).toBe(rankWhenBothActive.overall.tier.level);

    const treeArchived = computeTalentTreeFromData({
      sessions,
      userSports: archivedBoxingSports,
    });
    expect(treeArchived.activeBranches.map((b) => b.sportKey)).toEqual(['running']);
    expect(treeArchived.archivedBranchesCount).toBe(1);
    expect(treeArchived.archivedTalentXp).toBeGreaterThan(0);

    // Ao reativar Boxe, o ramo volta intacto com todos os níveis desbloqueados
    const treeReactivated = computeTalentTreeFromData({
      sessions,
      userSports: activeBothSports,
    });
    const boxingBranch = treeReactivated.activeBranches.find((b) => b.sportKey === 'boxing');
    expect(boxingBranch).toBeDefined();
    expect(boxingBranch!.unlockedLevels).toBeGreaterThan(0);

    // Auditoria inclui o 5º pilar 'talents' e soma bate 100% com overall.points
    const details = computeRankingDetailsFromData({
      sessions,
      userSports: activeBothSports,
      referenceDate: BASE_REF,
    });
    const talentPillar = details.pillarsBreakdown.find((p) => p.key === 'talents');
    expect(talentPillar).toBeDefined();
    expect(talentPillar!.points).toBeGreaterThan(0);
    const sumPillars = details.pillarsBreakdown.reduce((acc, p) => acc + p.points, 0);
    expect(sumPillars).toBe(rankWhenBothActive.overall.points);
  });
});
