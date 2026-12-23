import { describe, expect, it } from 'vitest';
import {
  computeBackdropOpacity,
  computeBottomSheetDragOffset,
  shouldDismissBottomSheet,
} from './AppBottomSheet';

describe('AppBottomSheet — física de arraste da barrinha (drag-to-dismiss)', () => {
  it('acompanha o arraste para baixo 1:1 e aplica resistência elástica (rubber-band) ao puxar para cima', () => {
    expect(computeBottomSheetDragOffset(0)).toBe(0);
    expect(computeBottomSheetDragOffset(42)).toBe(42);
    expect(computeBottomSheetDragOffset(160)).toBe(160);

    // Puxar para cima tem resistência elástica limitada a -18px
    const slightUp = computeBottomSheetDragOffset(-10);
    expect(slightUp).toBeLessThan(0);
    expect(slightUp).toBeGreaterThan(-10);

    const strongUp = computeBottomSheetDragOffset(-300);
    expect(strongUp).toBe(-18);
  });

  it('fecha ao atingir distância suficiente ou em flick rápido para baixo, e faz snap-back abaixo do limiar', () => {
    // Distância curta e devagar -> snap-back (não fecha)
    expect(
      shouldDismissBottomSheet({
        offsetY: 45,
        velocityY: 0.12,
        sheetHeight: 480,
      })
    ).toBe(false);

    // Puxou para cima -> não fecha
    expect(
      shouldDismissBottomSheet({
        offsetY: -12,
        velocityY: 0,
        sheetHeight: 480,
      })
    ).toBe(false);

    // Arraste longo para baixo -> fecha
    expect(
      shouldDismissBottomSheet({
        offsetY: 150,
        velocityY: 0.1,
        sheetHeight: 480,
      })
    ).toBe(true);

    // Flick rápido para baixo mesmo com distância curta -> fecha
    expect(
      shouldDismissBottomSheet({
        offsetY: 36,
        velocityY: 0.85,
        sheetHeight: 480,
      })
    ).toBe(true);
  });

  it('reduz suavemente a opacidade do backdrop conforme o sheet desce', () => {
    expect(computeBackdropOpacity(0, 400)).toBe(1);
    expect(computeBackdropOpacity(-10, 400)).toBe(1);

    const mid = computeBackdropOpacity(200, 400);
    expect(mid).toBeGreaterThan(0.4);
    expect(mid).toBeLessThan(0.7);

    // Nunca fica menor que 0.15 durante o arraste
    expect(computeBackdropOpacity(999, 400)).toBe(0.15);
  });
});
