import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { getRankingTierByLevel, type DefeatedBossSummaryDTO } from '@pacelog/shared';
import { ShareCardButton } from '../components/ShareCardButton';
import { ShareCardSheetBody, ShareCardSheetFooter } from '../components/ShareCardSheet';
import { DEFAULT_SHARE_CARD_OPTIONS } from '../types/shareCard.types';
import {
  buildAthleteSignature,
  buildLevelUpShareCardData,
} from '../utils/shareCardMappers';
import { LevelUpModal, type LevelUpEventDTO } from '../../ranking/components/LevelUpModal';
import { DefeatedBossDetailSheet } from '../../ranking/components/DefeatedBossDetailSheet';

vi.mock('../../../components/ui/AppBottomSheet', () => ({
  AppBottomSheet: ({ isOpen, title, subtitle, children, footer }: any) =>
    isOpen ? (
      <div data-testid="mock-bottom-sheet">
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
        {children}
        {footer}
      </div>
    ) : null,
}));

describe('ShareCardSheet & ShareCardButton — SSR (react-dom/server)', () => {
  it('renderiza ShareCardButton em todas as variantes (icon, pill, primary)', () => {
    const html = renderToStaticMarkup(
      <div>
        <ShareCardButton variant="icon" label="Compartilhar treino" onClick={() => {}} />
        <ShareCardButton variant="pill" label="Compartilhar Card" onClick={() => {}} />
        <ShareCardButton variant="primary" label="Compartilhar Agora" onClick={() => {}} />
      </div>
    );

    expect(html).toContain('Compartilhar treino');
    expect(html).toContain('Compartilhar Card');
    expect(html).toContain('Compartilhar Agora');
  });

  it('renderiza os controles completos do ShareCardSheet (formatos, fundos, switches e ações)', () => {
    const tier = getRankingTierByLevel(12);
    const payload = buildLevelUpShareCardData({
      event: {
        userId: 'u1',
        previousLevel: 11,
        previousTitle: 'Aspirante',
        newLevel: 12,
        newTitle: tier.title,
        tagline: tier.tagline,
        accentColor: tier.accentColor,
        universe: tier.universe,
        points: 3016,
        levelsGained: 1,
      },
      athlete: buildAthleteSignature({ name: 'Leoni' }),
    });

    const canvasRef: React.RefObject<HTMLCanvasElement | null> = { current: null };
    const html = renderToStaticMarkup(
      <div>
        <ShareCardSheetBody
          payload={payload}
          options={DEFAULT_SHARE_CARD_OPTIONS}
          onChangeOptions={() => {}}
          canvasRef={canvasRef}
        />
        <ShareCardSheetFooter
          isExporting={null}
          onDownload={() => {}}
          onShare={() => {}}
        />
      </div>
    );

    expect(html).toContain('Stories 9:16');
    expect(html).toContain('Feed 4:5');
    expect(html).toContain('Telemetry Dark');
    expect(html).toContain('Sticker PNG');
    expect(html).toContain('Assinatura');
    expect(html).toContain('Carga / XP');
    expect(html).toContain('Grade +');
    expect(html).toContain('Baixar PNG');
    expect(html).toContain('Compartilhar');
  });

  it('renderiza botões de compartilhamento dentro de LevelUpModal e DefeatedBossDetailSheet', () => {
    const tier = getRankingTierByLevel(12);
    const levelEvent: LevelUpEventDTO = {
      userId: 'u1',
      previousLevel: 11,
      previousTitle: 'Aspirante do Santuário',
      newLevel: 12,
      newTitle: tier.title,
      tagline: tier.tagline,
      accentColor: tier.accentColor,
      universe: tier.universe,
      points: 3016,
      levelsGained: 1,
    };

    const levelUpHtml = renderToStaticMarkup(
      <MemoryRouter>
        <LevelUpModal event={levelEvent} onClose={vi.fn()} />
      </MemoryRouter>
    );
    expect(levelUpHtml).toContain('Compartilhar Conquista');

    const boss: DefeatedBossSummaryDTO = {
      id: 'boss-11',
      sourceTierLevel: 11,
      sourceTierTitle: 'Aspirante do Santuário',
      sourceUniverse: 'saint_seiya',
      lockedLevel: 11,
      targetLevel: 12,
      targetTierTitle: 'Guerreiro de Escudos',
      universe: 'saint_seiya',
      bossName: 'Misty de Lagarto',
      bossTitle: 'Cavaleiro de Prata',
      difficultyTier: 'dificil',
      difficultyBadge: 'DIFÍCIL • ERA 2',
      isEraMilestone: false,
      drawnSports: ['futevolei'],
      drawnSportNames: ['Futevôlei'],
      defeatNarrative: 'A defesa prateada cedeu sob o ritmo incansável na areia.',
      defeatNarrativeModelUsed: 'GEMINI 2.5 FLASH',
      defeatedAt: '2026-12-21T20:00:00.000Z',
      decisiveSessionIds: ['s1'],
      unlockedBankedXp: 0,
    };

    const bossHtml = renderToStaticMarkup(
      <DefeatedBossDetailSheet
        boss={boss}
        onClose={vi.fn()}
        onGenerateNarrative={vi.fn()}
      />
    );
    expect(bossHtml).toContain('Compartilhar Crônica');
    expect(bossHtml).toContain('Reescrever');
  });
});
