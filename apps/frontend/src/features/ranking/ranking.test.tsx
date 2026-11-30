import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { RANKING_TIERS, resolveTierByPoints } from '@pacelog/shared';
import { RankArchetypeEmblem } from './components/RankArchetypeEmblem';
import { RankingBadgePill } from './components/RankingBadgePill';

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: null }),
}));

describe('Ranking Frontend Components & Archetype Emblems', () => {
  it('renderiza todos os 7 emblemas SVG vetoriais (F -> S) no estado desbloqueado e bloqueado', () => {
    expect(RANKING_TIERS).toHaveLength(7);

    for (const tier of RANKING_TIERS) {
      const unlockedHtml = renderToString(
        <RankArchetypeEmblem
          emblemKey={tier.emblemKey}
          tierCode={tier.code}
          accentColor={tier.accentColor}
          size="md"
        />
      );
      expect(unlockedHtml).toContain('<svg');
      expect(unlockedHtml).toContain(tier.accentColor);

      const lockedHtml = renderToString(
        <RankArchetypeEmblem
          emblemKey={tier.emblemKey}
          tierCode={tier.code}
          accentColor={tier.accentColor}
          size="sm"
          locked
        />
      );
      expect(lockedHtml).toContain('<svg');
      expect(lockedHtml).toContain('#4B5563');
    }
  });

  it('renderiza a micro-pílula RankingBadgePill apontando para /progress?tab=rank', () => {
    const { tier } = resolveTierByPoints(320); // Rank D
    const html = renderToString(
      <MemoryRouter>
        <RankingBadgePill tier={tier} points={320} />
      </MemoryRouter>
    ).replace(/<!-- -->/g, '');

    expect(html).toContain('href="/progress?tab=rank"');
    expect(html).toContain('RANK D');
    expect(html).toContain(tier.shortLabel);
  });
});
