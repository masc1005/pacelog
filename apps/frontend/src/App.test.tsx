import { renderToString } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { App } from './App';
import { Button } from './components/ui/Button';
import { Input } from './components/ui/Input';
import { Badge } from './components/ui/Badge';
import { Card } from './components/ui/Card';
import { AppBottomSheet } from './components/ui/AppBottomSheet';
import { parseProgressInsight } from './components/ui/AIProgressInsight';
import { extractHeadline } from './components/ui/AICoachWidget';

describe('Frontend UI & Design System Component Tests', () => {
  it('deve exportar o componente App raiz corretamente', () => {
    expect(App).toBeDefined();
    expect(typeof App).toBe('function');
  });

  it('deve exportar os componentes do Design System corretamente', () => {
    expect(Button).toBeDefined();
    expect(Input).toBeDefined();
    expect(Badge).toBeDefined();
    expect(Card).toBeDefined();
    expect(AppBottomSheet).toBeDefined();
  });

  it('AppBottomSheet não deve quebrar renderização SSR quando fechado ou aberto sem document', () => {
    const closedHtml = renderToString(
      <AppBottomSheet isOpen={false} onClose={() => {}} title="Teste">
        <div>Conteúdo</div>
      </AppBottomSheet>
    );
    const openHtml = renderToString(
      <AppBottomSheet isOpen={true} onClose={() => {}} title="Teste">
        <div>Conteúdo</div>
      </AppBottomSheet>
    );
    expect(closedHtml).toBe('');
    expect(openHtml).toBe('');
  });

  it('deve fazer parse seguro de JSON nos cards de IA (válido, markdown fence e truncado)', () => {
    const valid = parseProgressInsight(
      '```json\n{"headline":"Carga estável","summary":"Boa recuperação","topProgress":[]}\n```'
    );
    expect(valid?.headline).toBe('Carga estável');
    expect(valid?.summary).toBe('Boa recuperação');

    const truncated = parseProgressInsight('{"headline":"Volume em alta na semana","summary":"Cont');
    expect(truncated?.headline).toBe('Volume em alta na semana');

    expect(extractHeadline('{"headline":"Foco técnico hoje","summary":" Mantenha RPE 7"}')).toBe(
      'Foco técnico hoje'
    );
    expect(extractHeadline('Texto direto sem JSON')).toBe('Texto direto sem JSON');
  });
});
