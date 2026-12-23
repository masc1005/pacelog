import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import {
  BottomNav,
  isBottomNavRouteActive,
  isVirtualKeyboardViewport,
} from './BottomNav';

describe('BottomNav — estabilidade iOS/mobile, detecção de teclado e rotas ativas', () => {
  it('identifica corretamente todas as abas e subrotas associadas', () => {
    expect(isBottomNavRouteActive('/', '/', true)).toBe(true);
    expect(isBottomNavRouteActive('/sessions', '/', true)).toBe(false);

    expect(isBottomNavRouteActive('/sessions', '/sessions', false)).toBe(true);
    expect(isBottomNavRouteActive('/strength/active', '/sessions', false)).toBe(true);
    expect(isBottomNavRouteActive('/schedule', '/sessions', false)).toBe(true);

    expect(isBottomNavRouteActive('/progress', '/progress', false)).toBe(true);
    expect(isBottomNavRouteActive('/goals/123', '/progress', false)).toBe(true);
    expect(isBottomNavRouteActive('/insights', '/progress', false)).toBe(true);

    expect(isBottomNavRouteActive('/profile', '/profile', false)).toBe(true);
    expect(isBottomNavRouteActive('/gear', '/profile', false)).toBe(true);
    expect(isBottomNavRouteActive('/settings', '/profile', false)).toBe(true);
  });

  it('detecta teclado virtual apenas quando há campo editável focado e queda real do visualViewport', () => {
    expect(
      isVirtualKeyboardViewport({
        windowInnerHeight: 844,
        visualViewportHeight: 520,
        hasEditableFocus: true,
      })
    ).toBe(true);

    // Sem foco em input (ex.: barra do Safari retraindo/expandindo) não deve esconder a nav
    expect(
      isVirtualKeyboardViewport({
        windowInnerHeight: 844,
        visualViewportHeight: 650,
        hasEditableFocus: false,
      })
    ).toBe(false);

    // Pequena variação de barra do navegador com input focado não dispara falso positivo
    expect(
      isVirtualKeyboardViewport({
        windowInnerHeight: 844,
        visualViewportHeight: 790,
        hasEditableFocus: true,
      })
    ).toBe(false);
  });

  it('renderiza BottomNav estável sem transform-gpu e com proteção de toque (touch-manipulation)', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/sessions']}>
        <BottomNav onOpenSessionCreator={() => {}} />
      </MemoryRouter>
    );

    expect(html).toContain('Navegação principal');
    expect(html).toContain('touch-manipulation');
    expect(html).not.toContain('transform-gpu');
  });
});
