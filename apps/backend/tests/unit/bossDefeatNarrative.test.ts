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

  it('envia os dados reais das sessões decisivas e metas no prompt do Gemini e retorna a narrativa validada', async () => {
    let capturedPrompt = '';
    const fakeAiClient = {
      models: {
        generateContent: vi.fn(async (args: any) => {
          capturedPrompt = String(args.contents ?? '');
          return {
            text: JSON.stringify({
              narrative:
                'Na arena de ferro, você enfrentou o Colosso de Ferro com 6.450 kg de volume em 50 minutos (RPE 8,5), quebrando a meta de 6.000 kg e selando sua ascensão para o Nv. 4 (Gladiador).',
            }),
          };
        }),
      },
    } as any;

    const result = await generateBossDefeatNarrative({
      boss: sampleBoss,
      decisiveSessions: sampleSessions,
      promoted: true,
      unlockedBankedXp: 120,
      aiClientOverride: fakeAiClient,
    });

    expect(capturedPrompt).toContain('Colosso de Ferro');
    expect(capturedPrompt).toContain('Nv. 3 (Guerreiro) → Nv. 4 (Gladiador)');
    expect(capturedPrompt).toContain('6450');
    expect(capturedPrompt).toContain('425');
    expect(result.narrative).toContain('6.450 kg');
    expect(result.modelUsed).not.toBe('deterministic-fallback');
  });

  it('usa fallback determinístico factual sem quebrar quando a IA está indisponível', async () => {
    const result = await generateBossDefeatNarrative({
      boss: sampleBoss,
      decisiveSessions: sampleSessions,
      promoted: false,
      unlockedBankedXp: 0,
      allowAI: false,
      aiClientOverride: null,
    });

    expect(result.modelUsed).toBe('deterministic-fallback');
    expect(result.narrative).toContain('Colosso de Ferro');
    expect(result.narrative).toContain('6450 kg');
    expect(result.narrative).toContain('Nv. 4 (Gladiador)');
  });
});
