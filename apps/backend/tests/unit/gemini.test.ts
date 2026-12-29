import { describe, it, expect, vi, afterEach } from 'vitest';
import type { GoogleGenAI } from '@google/genai';
import {
  generateGeminiWithFallback,
  resolveGeminiModelChain,
  shouldFallbackOnGeminiError,
} from '../../src/config/gemini.js';
import { env } from '../../src/config/env.js';

describe('Gemini client — shouldFallbackOnGeminiError e generateGeminiWithFallback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolve cadeia padrão de 4 níveis: helium -> hydrogen -> 3.8-flash -> 3.5-flash-lite', () => {
    expect(env.GEMINI_MODEL).toBe('gemini-4-helium');
    expect(env.GEMINI_FALLBACK_MODEL).toBe('gemini-4-hydrogen');
    expect(resolveGeminiModelChain(env.GEMINI_MODEL)).toEqual([
      'gemini-4-helium',
      'gemini-4-hydrogen',
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
    ]);
  });

  it('aciona fallback em 503, 429 e timeout', async () => {
    expect(shouldFallbackOnGeminiError({ status: 503, message: 'Service Unavailable' })).toBe(true);
    expect(shouldFallbackOnGeminiError({ status: 429, message: 'RESOURCE_EXHAUSTED' })).toBe(true);
    expect(shouldFallbackOnGeminiError(new Error('Timeout after 20000ms calling model gemini-4-helium'))).toBe(true);

    for (const err of [
      Object.assign(new Error('503 Service Unavailable'), { status: 503 }),
      Object.assign(new Error('429 Too Many Requests'), { status: 429 }),
      new Error('Timeout after 20000ms calling model gemini-4-helium'),
    ]) {
      const generateContent = vi
        .fn()
        .mockRejectedValueOnce(err)
        .mockResolvedValueOnce({ text: '{"ok":true}', modelVersion: 'fallback-v1' });

      const client = { models: { generateContent } } as unknown as GoogleGenAI;

      const result = await generateGeminiWithFallback(client, {
        primaryModel: 'gemini-4-helium',
        fallbackModel: 'gemini-4-hydrogen',
        contents: 'test prompt',
      });

      expect(generateContent).toHaveBeenCalledTimes(2);
      expect(result.isFallback).toBe(true);
      expect(result.modelUsed).toContain('gemini-4-hydrogen');
    }
  });

  it('NÃO aciona fallback em erros determinísticos 400 (INVALID_ARGUMENT) e 401 (API_KEY_INVALID)', async () => {
    const err400 = Object.assign(new Error('INVALID_ARGUMENT: bad schema'), { status: 400 });
    const err401 = Object.assign(new Error('API_KEY_INVALID'), { status: 401 });

    expect(shouldFallbackOnGeminiError(err400)).toBe(false);
    expect(shouldFallbackOnGeminiError(err401)).toBe(false);

    for (const err of [err400, err401]) {
      const generateContent = vi.fn().mockRejectedValueOnce(err);
      const client = { models: { generateContent } } as unknown as GoogleGenAI;

      await expect(
        generateGeminiWithFallback(client, {
          primaryModel: 'gemini-4-helium',
          fallbackModel: 'gemini-4-hydrogen',
          contents: 'test prompt',
        })
      ).rejects.toThrow(err.message);

      expect(generateContent).toHaveBeenCalledTimes(1);
    }
  });

  it('percorre toda a cadeia de 4 níveis automaticamente quando fallbackModel é omitido', async () => {
    const err503 = Object.assign(new Error('503 Unavailable'), { status: 503 });
    const generateContent = vi
      .fn()
      .mockRejectedValueOnce(err503) // 1. gemini-4-helium falha
      .mockRejectedValueOnce(err503) // 2. gemini-4-hydrogen falha
      .mockRejectedValueOnce(err503) // 3. gemini-3.8-flash falha
      .mockResolvedValueOnce({ text: '{"ok":true}' }); // 4. gemini-3.5-flash-lite salva

    const client = { models: { generateContent } } as unknown as GoogleGenAI;

    const result = await generateGeminiWithFallback(client, {
      primaryModel: 'gemini-4-helium',
      contents: 'test prompt',
    });

    expect(generateContent).toHaveBeenCalledTimes(4);
    expect(generateContent.mock.calls.map((c) => c[0].model)).toEqual([
      'gemini-4-helium',
      'gemini-4-hydrogen',
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
    ]);
    expect(result.isFallback).toBe(true);
    expect(result.modelUsed).toBe('gemini-3.5-flash-lite');
  });

  it('aplica thinkingLevel LOW por padrão em todas as chamadas e permite sobrescrita explícita', async () => {
    const generateContent = vi.fn().mockResolvedValue({
      text: '{"ok":true}',
      usageMetadata: {
        promptTokenCount: 120,
        candidatesTokenCount: 45,
        thoughtsTokenCount: 30,
        totalTokenCount: 195,
      },
    });
    const client = { models: { generateContent } } as unknown as GoogleGenAI;

    await generateGeminiWithFallback(client, {
      primaryModel: 'gemini-4-helium',
      contents: 'prompt default',
      config: { responseMimeType: 'application/json' },
      traceLabel: 'unit-default-low',
    });

    expect(generateContent.mock.calls[0][0].config.thinkingConfig).toEqual({
      thinkingLevel: 'LOW',
    });

    await generateGeminiWithFallback(client, {
      primaryModel: 'gemini-4-helium',
      contents: 'prompt override',
      config: { thinkingConfig: { thinkingLevel: 'MEDIUM' } },
    });

    expect(generateContent.mock.calls[1][0].config.thinkingConfig).toEqual({
      thinkingLevel: 'MEDIUM',
    });
  });
});
