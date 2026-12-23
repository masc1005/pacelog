import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearChunkReloadGuard,
  isStaleChunkError,
  tryRecoverFromStaleChunk,
} from './chunkRecovery';

function createSessionStorageMock() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe('chunkRecovery — recuperação automática após deploy de novos chunks', () => {
  beforeEach(() => {
    vi.stubGlobal('sessionStorage', createSessionStorageMock());
    clearChunkReloadGuard();
  });

  it('identifica erros de MIME text/html e falha de import dinâmico em Safari, Chrome e Firefox', () => {
    expect(
      isStaleChunkError(
        new TypeError(
          "'text/html' is not a valid JavaScript MIME type for module script 'https://pacelog-5jp.pages.dev/assets/HomePage-A0opCSTW.js'."
        )
      )
    ).toBe(true);
    expect(
      isStaleChunkError(
        new TypeError('Failed to fetch dynamically imported module: https://app/assets/x.js')
      )
    ).toBe(true);
    expect(isStaleChunkError(new Error('Importing a module script failed.'))).toBe(true);
    expect(isStaleChunkError(new Error('Cannot read properties of undefined'))).toBe(false);
  });

  it('dispara reload uma única vez dentro do cooldown de 15s para evitar loop infinito', () => {
    const reload = vi.fn();
    const err = new TypeError(
      "'text/html' is not a valid JavaScript MIME type for module script 'https://pacelog-5jp.pages.dev/assets/HomePage-A0opCSTW.js'."
    );

    expect(tryRecoverFromStaleChunk(err, { nowMs: 1000, reload })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);

    // Nova tentativa dentro de 15s não entra em loop
    expect(tryRecoverFromStaleChunk(err, { nowMs: 5000, reload })).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);

    // Após 15s (próximo deploy), permite recuperar novamente
    expect(tryRecoverFromStaleChunk(err, { nowMs: 20_000, reload })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
