import { describe, it, expect, vi } from 'vitest';
import { generateBossDefeatNarrative } from '../../src/modules/ranking/boss-gate.generator.js';

describe('Boss Defeat Narrative — AI Prompt & Deterministic Fallback', () => {
  const sampleBoss = {
    bossName: 'Colosso de Ferro',
    bossTitle: 'Provação de Guerreiro • Rumo a Nv. 4',
    lockedLevel: 3,
    targetLevel: 4,
    sourceTierTitle: 'Guerreiro',
    targetTierTitle: 'Gladiador',
    universe: 'arena' as const,
    difficultyBadge: 'MODERADO • ERA 1',
    lore: 'Forjado nas correntes da arena para testar quem domina a carga.',
    drawnSportNames: ['Musculação'],
    completedConditions: [
      {
        label: 'Volume total em sessão única',
        sportName: 'Musculação',
        targetValue: 6000,
        currentValue: 6450,
        unit: 'kg',
      },
    ],
  };

  const sampleSessions = [
    {
      id: 'sess-decisive-1',
      sportKey: 'strength',
      startedAt: '2026-12-22T18:00:00.000Z',
      durationSeconds: 50 * 60,
      rpe: 8.5,
      sessionalLoad: 425,
      metrics: { totalVolumeKg: 6450 },
    },
  ];

  it('envia nome do herói, dados reais sem jargão de planilha e proibições de clichê no prompt do Gemini', async () => {
    let capturedPrompt = '';
    const fakeAiClient = {
      models: {
        generateContent: vi.fn(async (args: any) => {
          capturedPrompt = String(args.contents ?? '');
          return {
            text: JSON.stringify({
              narrative:
                'O Colosso de Ferro entrou na arena rindo, convencido de que a prova acabaria antes do aquecimento. Mal sabia ele que Leoni tinha acordado disposto a mover 6.450 kg de ferro ao longo de 50 minutos sem baixar o olhar uma única vez. Quando a última anilha bateu no chão, o gigante ficou sem discurso — e as portas do título de Gladiador se abriram com reverência.',
            }),
          };
        }),
      },
    } as any;

    const result = await generateBossDefeatNarrative({
      athleteName: 'Leoni Mascarenhas',
      boss: sampleBoss,
      decisiveSessions: sampleSessions,
      promoted: true,
      unlockedBankedXp: 120,
      aiClientOverride: fakeAiClient,
    });

    expect(capturedPrompt).toContain('Colosso de Ferro');
    expect(capturedPrompt).toContain('Herói: Leoni');
    expect(capturedPrompt).toContain('Guerreiro → Gladiador');
    expect(capturedPrompt).toContain('6450');
    expect(capturedPrompt).toContain('PALAVRAS E CLICHÊS ESTRITAMENTE PROIBIDOS');
    expect(capturedPrompt).not.toContain('"sRpeAu"');
    expect(result.narrative).toContain('Leoni');
    expect(result.narrative).toContain('6.450 kg');
    expect(result.modelUsed).not.toBe('deterministic-fallback');
  });

  it('usa fallback determinístico narrativo sem quebrar quando a IA está indisponível', async () => {
    const result = await generateBossDefeatNarrative({
      athleteName: 'Leoni',
      boss: sampleBoss,
      decisiveSessions: sampleSessions,
      promoted: false,
      unlockedBankedXp: 0,
      allowAI: false,
      aiClientOverride: null,
    });

    expect(result.modelUsed).toBe('deterministic-fallback');
    expect(result.narrative).toContain('Colosso de Ferro');
    expect(result.narrative).toContain('Leoni');
    expect(result.narrative).toContain('6.450 kg');
    expect(result.narrative).toContain('Gladiador');
  });
});
