import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { encodePolyline } from '@pacelog/shared';
import { LiveGpsTrackerPage } from '../pages/LiveGpsTrackerPage';
import { GpsOledOverlay } from '../components/GpsOledOverlay';
import { ImportGpxSheet } from '../components/ImportGpxSheet';
import { GpsRouteSvgPreview } from '../components/GpsRouteSvgPreview';
import { resolveGpsTileLayerConfig } from '../components/GpsRouteMap';

vi.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', name: 'Leoni' } }),
}));

vi.mock('../../../contexts/ToastContext', () => ({
  useToast: () => ({ addToast: vi.fn(), success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

vi.mock('../../../pwa/hooks/useSyncQueue', () => ({
  useSyncQueue: () => ({ enqueue: vi.fn() }),
}));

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

const BANNED_UI_JARGON = [
  'Carto Dark',
  'Wake Lock',
  'Canvas 2D',
  'Voz pt-BR',
  'PR #29',
  'IndexedDB',
  'Opacity',
  'Opção 1',
  'Opção 2',
  'Fallback',
  'Velocity Gradient',
];

describe('GPS Feature — SSR (react-dom/server) & UX Writing', () => {
  it('renderiza LiveGpsTrackerPage com alternância Gravar com GPS / Registro Manual, dica Acesso Guiado e zero jargão técnico', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/gps/track?sport=running']}>
        <LiveGpsTrackerPage />
      </MemoryRouter>
    );

    expect(html).toContain('Novo Treino');
    expect(html).toContain('Corrida');
    expect(html).toContain('Ciclismo');
    expect(html).toContain('Gravar com GPS');
    expect(html).toContain('Mapa ao vivo e parciais');
    expect(html).toContain('Registro Manual');
    expect(html).toContain('Esteira, indoor ou pós-treino');
    expect(html).toContain('Pausa automática');
    expect(html).toContain('Avisos por km');
    expect(html).toContain('Acesso Guiado');
    expect(html).toContain('Treinou no relógio?');
    expect(html).toContain('Importar .GPX');
    expect(html).toContain('Iniciar Corrida');

    for (const banned of BANNED_UI_JARGON) {
      expect(html).not.toContain(banned);
    }
  });

  it('renderiza GpsOledOverlay em fundo preto puro, sem transform-gpu e com copy padronizada', () => {
    const html = renderToStaticMarkup(
      <GpsOledOverlay
        isOpen
        sportSlug="running"
        movingDurationSeconds={1842}
        totalDistanceMeters={6420}
        primaryPaceOrSpeedLabel="4:47/km"
        onUnlock={vi.fn()}
      />
    );

    expect(html).toContain('Gravando • Modo OLED');
    expect(html).toContain('TELA PROTEGIDA');
    expect(html).toContain('Tempo em movimento');
    expect(html).toContain('30:42');
    expect(html).toContain('6,42');
    expect(html).toContain('4:47/km');
    expect(html).toContain('ECONOMIA DE BATERIA ATIVA');
    expect(html).toContain('Deslize para desbloquear');
    expect(html).toContain('3× BOTÃO LATERAL PARA ATIVAR OU SAIR DO ACESSO GUIADO');
    expect(html).not.toContain('transform-gpu');

    for (const banned of BANNED_UI_JARGON) {
      expect(html).not.toContain(banned);
    }
  });

  it('renderiza ImportGpxSheet e GpsRouteSvgPreview sem erros de SSR', () => {
    const sheetHtml = renderToStaticMarkup(
      <ImportGpxSheet
        isOpen
        sportSlug="cycling"
        onClose={vi.fn()}
        onImport={vi.fn()}
      />
    );
    expect(sheetHtml).toContain('Importar .GPX');
    expect(sheetHtml).toContain('Escolher arquivo .GPX');
    expect(sheetHtml).toContain('Continuar para Esforço');

    const encoded = encodePolyline([
      { lat: -23.5505, lng: -46.6333 },
      { lat: -23.5515, lng: -46.6345 },
      { lat: -23.5528, lng: -46.6328 },
    ]);
    const svgHtml = renderToStaticMarkup(
      <GpsRouteSvgPreview
        encodedPolyline={encoded}
        sportSlug="running"
        offlineHint="Modo offline"
      />
    );
    expect(svgHtml).toContain('<svg');
    expect(svgHtml).toContain('<path');
    expect(svgHtml).toContain('Modo offline');
  });

  it('resolveGpsTileLayerConfig usa CARTO autenticado quando há VITE_CARTO_API_KEY e OpenStreetMap escuro sem chave', () => {
    const withKey = resolveGpsTileLayerConfig('my-carto-key-123');
    expect(withKey.url).toContain('basemaps.cartocdn.com/dark_all');
    expect(withKey.url).toContain('?key=my-carto-key-123');
    expect(withKey.useDarkCssFilter).toBe(false);

    const withoutKey = resolveGpsTileLayerConfig('');
    expect(withoutKey.url).toBe('https://tile.openstreetmap.org/{z}/{x}/{y}.png');
    expect(withoutKey.useDarkCssFilter).toBe(true);
  });
});
