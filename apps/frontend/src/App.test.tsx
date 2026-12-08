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
import { TelemetryInsightCard } from './components/ui/TelemetryInsightCard';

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

  it('renderiza o insight estruturado recolhido e expandido sem repetir o headline no cabeçalho aberto', () => {
    const content = JSON.stringify({
      headline: 'Rounds em alta com esforço estável',
      verdictTag: 'progressao',
      executiveSummary: 'A duração aumentou mantendo a carga interna estável.',
      highlights: [
        { label: 'Rounds', status: 'up', detail: '12 vs 10 rounds.' },
        { label: 'Duração', status: 'stable', detail: '45 min vs 45 min.' },
      ],
      physiologyAndRecovery: ['Carga interna de 420 AU.', 'Sem lesões ativas registradas.'],
      actions: ['Mantenha 12 rounds com RPE até 7.', 'Descanse 90 s entre blocos técnicos.'],
    });
    const collapsed = renderToString(
      <TelemetryInsightCard contextLabel="Análise IA" content={content} />
    );
    expect(collapsed).toContain('Rounds em alta com esforço estável');
    expect(collapsed).not.toContain('Resumo Executivo');

    const expanded = renderToString(
      <TelemetryInsightCard contextLabel="Análise IA" content={content} defaultExpanded />
    );
    expect(expanded).toContain('Resumo Executivo');
    expect(expanded).toContain('Fadiga &amp; Recuperação');
    expect(expanded).not.toContain('Rounds em alta com esforço estável');
  });

  it('exibe texto legado e nunca mostra JSON inválido cru', () => {
    const legacy = renderToString(
      <TelemetryInsightCard contextLabel="Análise IA" content="Treino registrado com sucesso." defaultExpanded />
    );
    expect(legacy).toContain('Treino registrado com sucesso.');
    expect(legacy).toContain('Toque em ↻ para atualizar');

    const invalidJson = renderToString(
      <TelemetryInsightCard contextLabel="Análise IA" content='{"headline":"broken"}' defaultExpanded />
    );
    expect(invalidJson).toContain('Esta análise antiga não pôde ser interpretada.');
    expect(invalidJson).not.toContain('{"headline"');
  });
});
