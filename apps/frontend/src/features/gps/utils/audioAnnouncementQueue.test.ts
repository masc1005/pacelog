import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearVoiceAnnouncements, enqueueVoiceAnnouncement } from './audioAnnouncementQueue';

describe('fila de anúncios de voz', () => {
  afterEach(() => {
    clearVoiceAnnouncements();
    vi.unstubAllGlobals();
  });

  it('reproduz mensagens em ordem sem sobreposição', () => {
    class MockUtterance {
      lang = '';
      rate = 1;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(readonly text: string) {}
    }
    const speak = vi.fn();
    const cancel = vi.fn();
    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);
    vi.stubGlobal('window', { speechSynthesis: { speak, cancel } });

    expect(enqueueVoiceAnnouncement('Parcial concluída')).toBe(true);
    expect(enqueueVoiceAnnouncement('Desafio acertado')).toBe(true);
    expect(speak).toHaveBeenCalledTimes(1);

    const first = speak.mock.calls[0][0] as MockUtterance;
    expect(first.text).toBe('Parcial concluída');
    first.onend?.();

    expect(speak).toHaveBeenCalledTimes(2);
    expect((speak.mock.calls[1][0] as MockUtterance).text).toBe('Desafio acertado');
  });
});
