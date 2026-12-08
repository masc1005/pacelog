import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import {
  BuildPreviewCard,
  buildInitialClientTalentTree,
} from './components/BuildPreviewCard';
import { ConvergencePreviewCard } from './components/ConvergencePreviewCard';
import { OnboardingPage } from '../../pages/onboarding/OnboardingPage';
import { TalentTreeView } from '../ranking/components/TalentTreeView';

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Leo', email: 'leo@pacelog.app' },
  }),
  cacheUser: vi.fn(),
}));

vi.mock('../../contexts/ToastContext', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock('../../hooks/useSettings', () => ({
  useSettings: () => ({
    settings: { weekStart: 'monday' },
    userSports: [],
    loadUserSports: vi.fn().mockResolvedValue(undefined),
  }),
}));

vi.mock('../ranking/hooks/useTalentTree', () => ({
  useTalentTree: () => ({
    talentTree: null,
    isLoading: false,
    error: null,
    refresh: vi.fn(),
  }),
  invalidateFrontendTalentTreeCache: vi.fn(),
}));

describe('Onboarding Guiado & Build Preview Dinâmico', () => {
  it('renderiza o BuildPreviewCard reagindo ao vivo para Combate Híbrido (Boxe + Musculação + Corrida)', () => {
    const emptyHtml = renderToStaticMarkup(<BuildPreviewCard selectedSports={[]} />);
    expect(emptyHtml).toContain('Árvore de Talentos Aguardando');

    const hybridHtml = renderToStaticMarkup(
      <BuildPreviewCard selectedSports={['boxing', 'strength', 'running']} />
    );
    expect(hybridHtml).toContain('BUILD: COMBATE HÍBRIDO');
    expect(hybridHtml).toContain('3 Ramos + 4 Sinergias Desbloqueáveis');
    expect(hybridHtml).toContain('Sinergia Total');
    expect(hybridHtml).toContain('Boxe');
    expect(hybridHtml).toContain('Musculação');
    expect(hybridHtml).toContain('Corrida');

    const soloStrengthHtml = renderToStaticMarkup(
      <BuildPreviewCard selectedSports={['strength']} />
    );
    expect(soloStrengthHtml).toContain('BUILD: FORJADOR DE FERRO');
    expect(soloStrengthHtml).toContain('1 Ramo + 2 Sinergias Desbloqueáveis');

    const strengthRunningHtml = renderToStaticMarkup(
      <BuildPreviewCard selectedSports={['strength', 'running']} />
    );
    expect(strengthRunningHtml).toContain('ATLETA HÍBRIDO');
    expect(strengthRunningHtml).toContain('2 Ramos');

    const deduplicatedTree = buildInitialClientTalentTree(['strength', 'strength']);
    expect(deduplicatedTree.activeBranches).toHaveLength(1);
    expect(deduplicatedTree.build.name).toBe('Forjador de Ferro');
  });

  it('monta a Árvore de Talentos inicial Nv. 0 para o Passo 5 e renderiza na TalentTreeView', () => {
    const initialTree = buildInitialClientTalentTree(['boxing', 'strength', 'running']);
    expect(initialTree.build.name).toBe('Combate Híbrido');
    expect(initialTree.coreNodes).toHaveLength(3);
    expect(initialTree.activeBranches).toHaveLength(3);
    expect(initialTree.synergyNodes).toHaveLength(3);
    expect(initialTree.capstoneNode?.title).toBe('Sinergia Total');

    const html = renderToStaticMarkup(
      <MemoryRouter>
        <TalentTreeView externalTree={initialTree} compactHeader />
      </MemoryRouter>
    );
    expect(html).toContain('Combate Híbrido');
    expect(html).toContain('Chama da Constância');
    expect(html).toContain('Poder de Nocaute');
    expect(html).toContain('Gás de 12º Round');
    expect(html).toContain('Motor Híbrido');
    expect(html).toContain('Sinergia Total');
  });

  it('mostra rota e focos de convergência ao vivo no onboarding', () => {
    const automatic = renderToStaticMarkup(
      <ConvergencePreviewCard selectedSports={['boxing', 'strength', 'running', 'football']} />
    );
    expect(automatic).toContain('Trilha do Avatar');
    expect(automatic).toContain('Nv. 1 / 60');
    expect(automatic).toContain('Força');

    const focused = renderToStaticMarkup(
      <ConvergencePreviewCard
        selectedSports={['boxing', 'strength', 'running', 'football']}
        manualFocusDomains={['strength', 'combat']}
      />
    );
    expect(focused).toContain('Caminho do Taijutsu');
  });

  it('renderiza o Passo 1 do OnboardingPage com progresso 01/05 e campos biométricos', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/onboarding']}>
        <OnboardingPage />
      </MemoryRouter>
    );
    expect(html).toContain('01 / 05');
    expect(html).toContain('Calibração Biométrica');
    expect(html).toContain('value="Leo"');
    expect(html).toContain('Escolher Modalidades');
  });
});
