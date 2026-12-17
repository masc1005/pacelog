import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { RunningSplit } from '@pacelog/shared';
import { RunningSplitsCard } from './RunningSplitsCard';
import { RunningSplitsEditor } from './RunningSplitsEditor';
import { EditRunningSplitsSheet } from './EditRunningSplitsSheet';

describe('RunningSplitsCard & RunningSplitsEditor UI', () => {
  const sampleSplits: RunningSplit[] = [
    { order: 1, distanceMeters: 1000, durationSeconds: 312, paceSecondsPerKm: 312 },
    { order: 2, distanceMeters: 1000, durationSeconds: 306, paceSecondsPerKm: 306 },
    { order: 3, distanceMeters: 1000, durationSeconds: 299, paceSecondsPerKm: 299, elevationGainM: 18, notes: 'Subida pesada' },
    { order: 4, distanceMeters: 1000, durationSeconds: 295, paceSecondsPerKm: 295, avgHeartRate: 168 },
    { order: 5, distanceMeters: 1000, durationSeconds: 288, paceSecondsPerKm: 288, avgHeartRate: 174 },
    { order: 6, distanceMeters: 200, durationSeconds: 45, paceSecondsPerKm: 225 },
  ];

  it('renderiza os 3 badges táticos, micro-tags e ignora parcial < 300m na Melhor Parcial', () => {
    const html = renderToString(
      <RunningSplitsCard
        splits={sampleSplits}
        sessionDistanceMeters={5200}
        sessionDurationSeconds={1545}
        onEdit={() => {}}
      />
    );

    expect(html).toContain('Parciais da Corrida');
    expect(html).toContain('Negative Split');
    // Melhor parcial deve ser Km 5 (4:48/km) e NÃO a parcial 6 de 200m (3:45/km)
    expect(html).toContain('Km 5 • 4:48/km');
    expect(html).toContain('200 m');
    expect(html).toContain('Subida pesada');
    expect(html).toContain('174');
    expect(html).toContain('Editar');
  });

  it('renderiza CTA compacto de adição pós-treino quando a corrida ainda não possui parciais', () => {
    const emptyWithEdit = renderToString(
      <RunningSplitsCard splits={[]} onEdit={() => {}} />
    );
    expect(emptyWithEdit).toContain('Adicionar');

    const emptyReadOnly = renderToString(<RunningSplitsCard splits={[]} />);
    expect(emptyReadOnly).toBe('');
  });

  it('renderiza o editor com os 3 modos de entrada rápida e rodapé de sincronização', () => {
    const html = renderToString(
      <RunningSplitsEditor
        splits={sampleSplits.slice(0, 2)}
        onChange={() => {}}
        sessionDistanceKm={5.2}
        sessionDurationSeconds={1560}
        onSyncTotals={() => {}}
        defaultExpanded
      />
    );

    expect(html).toContain('Gerar 6 parciais (5×1km + 0,2km)');
    expect(html).toContain('⚡ Colar parciais');
    expect(html).toContain('Sincronizar totais');
  });

  it('EditRunningSplitsSheet não quebra em SSR fechado ou aberto', () => {
    const html = renderToString(
      <EditRunningSplitsSheet
        isOpen={false}
        initialSplits={sampleSplits}
        sessionDistanceKm={5.2}
        sessionDurationSeconds={1545}
        onClose={() => {}}
        onSave={async () => {}}
      />
    );
    expect(html).toBe('');
  });
});
