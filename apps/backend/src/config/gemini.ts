import { GoogleGenAI } from '@google/genai';
import { env } from './env.js';

let sharedClient: GoogleGenAI | null | undefined;

/**
 * Retorna a instância singleton compartilhada do SDK GoogleGenAI.
 * Reutiliza a mesma instância entre serviços para evitar duplicação.
 */
export function getSharedGeminiClient(): GoogleGenAI | null {
  if (sharedClient !== undefined) {
    return sharedClient;
  }
  sharedClient = env.GEMINI_API_KEY
    ? new GoogleGenAI({ apiKey: env.GEMINI_API_KEY })
    : null;
  return sharedClient;
}

export interface GeminiGenerateParams {
  model: string;
  contents: any;
  config?: Record<string, any>;
  timeoutMs?: number;
}

export const DEFAULT_GEMINI_TIMEOUT_MS = 30_000;

/**
 * Executa `models.generateContent` com timeout real via `AbortController`
 * (cancelando a requisição HTTP subjacente) e fallback de race timer
 * para segurança em mocks ou runtimes sem suporte completo a abortSignal.
 */
export async function generateGeminiContentWithTimeout(
  client: GoogleGenAI | null,
  params: GeminiGenerateParams
): Promise<any> {
  if (!client) {
    throw new Error('Gemini AI not initialized');
  }

  const timeoutMs = params.timeoutMs ?? DEFAULT_GEMINI_TIMEOUT_MS;
  const controller = new AbortController();
  let timeoutHandle: NodeJS.Timeout | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      controller.abort();
      reject(new Error(`Timeout after ${timeoutMs}ms calling model ${params.model}`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([
      client.models.generateContent({
        model: params.model,
        contents: params.contents,
        config: {
          ...(params.config ?? {}),
          abortSignal: controller.signal,
        },
      }),
      timeoutPromise,
    ]);
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
}

export interface GeminiFallbackResult {
  response: any;
  modelUsed: string;
  isFallback: boolean;
}

/**
 * Executa chamada ao modelo primário com timeout real e, em caso de falha,
 * tenta o modelo de fallback, retornando `{ response, modelUsed, isFallback }`
 * sem mutar estado de instância.
 */
export async function generateGeminiWithFallback(
  client: GoogleGenAI | null,
  options: {
    primaryModel: string;
    fallbackModel: string;
    contents: any;
    config?: Record<string, any>;
    timeoutMs?: number;
    traceLabel?: string;
  }
): Promise<GeminiFallbackResult> {
  const { primaryModel, fallbackModel, contents, config, timeoutMs, traceLabel } = options;

  try {
    const response = await generateGeminiContentWithTimeout(client, {
      model: primaryModel,
      contents,
      config,
      timeoutMs,
    });
    const modelUsed = response?.modelVersion
      ? `${primaryModel} (${response.modelVersion})`
      : primaryModel;
    return { response, modelUsed, isFallback: false };
  } catch (primaryErr) {
    console.warn(
      `[GeminiClient]${traceLabel ? ` ${traceLabel}:` : ''} primary model ${primaryModel} failed, trying fallback ${fallbackModel}:`,
      primaryErr
    );
    const response = await generateGeminiContentWithTimeout(client, {
      model: fallbackModel,
      contents,
      config,
      timeoutMs,
    });
    const modelUsed = response?.modelVersion
      ? `${fallbackModel} (${response.modelVersion})`
      : fallbackModel;
    return { response, modelUsed, isFallback: true };
  }
}
