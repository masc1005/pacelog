import { describe, it, expect, vi, afterEach } from 'vitest';
import type { GoogleGenAI } from '@google/genai';
import {
  generateGeminiWithFallback,
  shouldFallbackOnGeminiError,
} from '../../src/config/gemini.js';
import { env } from '../../src/config/env.js';

describe('Gemini client — shouldFallbackOnGeminiError e generateGeminiWithFallback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('aciona fallback em 503, 429 e timeout', async () => {
    expect(shouldFallbackOnGeminiError({ status: 503, message: 'Service Unavailable' })).toBe(true);
    expect(shouldFallbackOnGeminiError({ status: 429, message: 'RESOURCE_EXHAUSTED' })).toBe(true);
    expect(shouldFallbackOnGeminiError(new Error('Timeout after 20000ms calling model gemini-4-hydrogen'))).toBe(true);

    for (const err of [
      Object.assign(new Error('503 Service Unavailable'), { status: 503 }),
      Object.assign(new Error('429 Too Many Requests'), { status: 429 }),
      new Error('Timeout after 20000ms calling model gemini-4-hydrogen'),
    ]) {
      const generateContent = vi
        .fn()
        .mockRejectedValueOnce(err)
        .mockResolvedValueOnce({ text: '{"ok":true}', modelVersion: 'fallback-v1' });

      const client = { models: { generateContent } } as unknown as GoogleGenAI;

      const result = await generateGeminiWithFallback(client, {
        primaryModel: 'gemini-4-hydrogen',
        fallbackModel: 'gemini-3.8-flash',
        contents: 'test prompt',
      });

      expect(generateContent).toHaveBeenCalledTimes(2);
      expect(result.isFallback).toBe(true);
      expect(result.modelUsed).toContain('gemini-3.8-flash');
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
          primaryModel: 'gemini-4-hydrogen',
          fallbackModel: 'gemini-3.8-flash',
          contents: 'test prompt',
        })
      ).rejects.toThrow(err.message);

      expect(generateContent).toHaveBeenCalledTimes(1);
    }
  });

  it('usa env.GEMINI_FALLBACK_MODEL automaticamente quando fallbackModel é omitido', async () => {
    expect(env.GEMINI_MODEL).toBe('gemini-4-hydrogen');
    expect(env.GEMINI_FALLBACK_MODEL).toBe('gemini-3.8-flash');

    const generateContent = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('503 Unavailable'), { status: 503 }))
      .mockResolvedValueOnce({ text: '{"ok":true}' });

    const client = { models: { generateContent } } as unknown as GoogleGenAI;

    const result = await generateGeminiWithFallback(client, {
      primaryModel: 'gemini-4-hydrogen',
      contents: 'test prompt',
    });

    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(generateContent.mock.calls[1][0].model).toBe(env.GEMINI_FALLBACK_MODEL);
    expect(result.isFallback).toBe(true);
    expect(result.modelUsed).toBe(env.GEMINI_FALLBACK_MODEL);
  });
});
