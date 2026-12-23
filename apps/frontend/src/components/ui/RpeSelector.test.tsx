import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  SESSION_RPE_DESCRIPTIONS_BY_SPORT,
  SESSION_RPE_GLOBAL_SCALE,
  getSessionRpeDescriptor,
} from '@pacelog/shared';
import { RpeSelector, getRpeColor } from './RpeSelector';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('getSessionRpeDescriptor (@pacelog/shared)', () => {
  it('retorna mensagens específicas por esporte no mesmo RPE preservando rótulo global e faixa semântica', () => {
    const running7 = getSessionRpeDescriptor(7, 'running');
    const boxing7 = getSessionRpeDescriptor(7, 'boxing');
    const fitdance7 = getSessionRpeDescriptor(7, 'fitdance');
    const jiujitsu7 = getSessionRpeDescriptor(7, 'jiujitsu');

    for (const item of [running7, boxing7, fitdance7, jiujitsu7]) {
      expect(item.level).toBe(7);
      expect(item.label).toBe('Muito Difícil');
      expect(item.tone).toBe('amber');
    }

    expect(running7.description).toBe('Ritmo forte de prova, fala entrecortada');
    expect(boxing7.description).toBe('Rounds duros ou sparring técnico em ritmo alto');
    expect(fitdance7.description).toBe('Sequência puxada, poucas pausas e fôlego curto');
    expect(jiujitsu7.description).toBe('Rolas duros, pegada queimando e fôlego curto');

    // Todas as descrições são distintas entre si
    const uniqueDescriptions = new Set([
      running7.description,
      boxing7.description,
      fitdance7.description,
      jiujitsu7.description,
    ]);
    expect(uniqueDescriptions.size).toBe(4);
  });

  it('cobre todas as 4 faixas semânticas da escala CR-10 e normaliza fallback default para esportes customizados', () => {
    expect(getSessionRpeDescriptor(1).tone).toBe('emerald');
    expect(getSessionRpeDescriptor(3).tone).toBe('emerald');
    expect(getSessionRpeDescriptor(4).tone).toBe('sky');
    expect(getSessionRpeDescriptor(6).tone).toBe('sky');
    expect(getSessionRpeDescriptor(7).tone).toBe('amber');
    expect(getSessionRpeDescriptor(8).tone).toBe('amber');
    expect(getSessionRpeDescriptor(9).tone).toBe('coral');
    expect(getSessionRpeDescriptor(10).tone).toBe('coral');

    // Case-insensitive e espaços
    expect(getSessionRpeDescriptor(8, '  BOXING  ').description).toBe(
      SESSION_RPE_DESCRIPTIONS_BY_SPORT.boxing[8]
    );

    // Fallback limpo para esporte customizado ou ausente
    const custom = getSessionRpeDescriptor(6, 'crossfit');
    const missing = getSessionRpeDescriptor(6, undefined);
    const nullable = getSessionRpeDescriptor(6, null);

    expect(custom.description).toBe(SESSION_RPE_DESCRIPTIONS_BY_SPORT.default[6]);
    expect(missing.description).toBe(SESSION_RPE_DESCRIPTIONS_BY_SPORT.default[6]);
    expect(nullable.description).toBe(SESSION_RPE_DESCRIPTIONS_BY_SPORT.default[6]);
    expect(SESSION_RPE_GLOBAL_SCALE[6].label).toBe('Difícil+');
  });

  it('aplica clamp e arredondamento seguros para valores decimais ou fora da faixa 1..10', () => {
    expect(getSessionRpeDescriptor(-5, 'running').level).toBe(1);
    expect(getSessionRpeDescriptor(0, 'running').level).toBe(1);
    expect(getSessionRpeDescriptor(15, 'running').level).toBe(10);
    expect(getSessionRpeDescriptor(7.6, 'boxing').level).toBe(8);
    expect(getSessionRpeDescriptor(4.4, 'cycling').level).toBe(4);
    expect(getSessionRpeDescriptor(Number.NaN, 'swimming').level).toBe(1);
  });
});

describe('RpeSelector — SSR, paleta Precision Telemetry v2 e cálculo sRPE', () => {
  it('renderiza descrição do esporte, grade 5x2 sem slider, sRPE em AU e sem textos legados', () => {
    const html = renderToStaticMarkup(
      <RpeSelector
        rpe={7}
        onChangeRpe={() => {}}
        durationMinutes={60}
        sportSlug="boxing"
        notes=""
        onChangeNotes={() => {}}
      />
    );

    // Ausência dos textos legados e do slider redundante
    expect(html).not.toContain('reps na reserva');
    expect(html).not.toContain('Foster TRIMP');
    expect(html).not.toContain('type="range"');

    // Rótulo global + descrição específica da modalidade + grade 5x2 tátil
    expect(html).toContain('7 • Muito Difícil');
    expect(html).toContain('Rounds duros ou sparring técnico em ritmo alto');
    expect(html).toContain('grid-cols-5');
    expect(html).toContain('h-11');

    // Nomenclatura corrigida e cálculo sRPE em AU
    expect(html).toContain('CARGA INTERNA PREVISTA');
    expect(html).toContain('sRPE (60 min × RPE 7)');
    expect(html).toContain('420 AU');
  });

  it('adapta a mensagem ao trocar de modalidade (running e customizado) e usa paleta Precision Telemetry v2', () => {
    const runningHtml = renderToStaticMarkup(
      <RpeSelector
        rpe={3}
        onChangeRpe={() => {}}
        durationMinutes={45}
        sportSlug="running"
        notes=""
        onChangeNotes={() => {}}
      />
    );
    expect(runningHtml).toContain('3 • Moderado');
    expect(runningHtml).toContain('Rodagem confortável, conversa em frases completas');
    expect(runningHtml).toContain('sRPE (45 min × RPE 3)');
    expect(runningHtml).toContain('135 AU');

    const customHtml = renderToStaticMarkup(
      <RpeSelector
        rpe={9}
        onChangeRpe={() => {}}
        durationMinutes={50}
        sportSlug="crossfit"
        notes=""
        onChangeNotes={() => {}}
      />
    );
    expect(customHtml).toContain('9 • Quase Máximo');
    expect(customHtml).toContain('Respiração no limite, quase sem reserva');
    expect(customHtml).toContain('450 AU');

    // Paleta Precision Telemetry v2 (sem laranja legado #FF6B35)
    expect(getRpeColor(2)).toBe('#34D399');
    expect(getRpeColor(5)).toBe('#38BDF8');
    expect(getRpeColor(8)).toBe('#F59E0B');
    expect(getRpeColor(10)).toBe('#FF6B4A');
  });

  it('preserva intactas as descrições de reps na reserva no SetRpePickerSheet da musculação', () => {
    const sheetPath = resolve(
      __dirname,
      '../../features/strength/components/SetRpePickerSheet.tsx'
    );
    const content = readFileSync(sheetPath, 'utf-8');
    expect(content).toContain('reps na reserva');
  });
});
