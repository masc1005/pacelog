import { GoogleGenAI } from '@google/genai';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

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

const NON_RETRYABLE_STATUSES = new Set([400, 401, 403]);
const NON_RETRYABLE_PATTERNS = [
  'INVALID_ARGUMENT',
  'API_KEY_INVALID',
  'PERMISSION_DENIED',
  'Gemini AI not initialized',
];

/**
 * Determina se um erro do modelo primário deve acionar o modelo de fallback.
 * Erros determinísticos de requisição/credencial (400/401/403, API key inválida, etc.)
 * falham rápido sem gastar cota adicional no fallback.
 */
export function shouldFallbackOnGeminiError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return true;
  const anyErr = err as {
    status?: number;
    statusCode?: number;
    code?: number | string;
    message?: string;
    error?: { code?: number | string; status?: string; message?: string };
  };

  const numericStatus = Number(
    anyErr.status ?? anyErr.statusCode ?? (typeof anyErr.code === 'number' ? anyErr.code : NaN) ?? (typeof anyErr.error?.code === 'number' ? anyErr.error.code : NaN)
  );
  if (NON_RETRYABLE_STATUSES.has(numericStatus)) {
    return false;
  }

  const combinedText = [
    anyErr.message,
    typeof anyErr.code === 'string' ? anyErr.code : '',
    anyErr.error?.status,
    anyErr.error?.message,
  ]
    .filter(Boolean)
    .join(' ');

  if (NON_RETRYABLE_PATTERNS.some((pattern) => combinedText.includes(pattern))) {
    return false;
  }

  return true;
}

/**
 * Executa chamada ao modelo primário com timeout real e, em caso de falha transitória,
 * tenta o modelo de fallback, retornando `{ response, modelUsed, isFallback }`
 * sem mutar estado de instância.
 */
export async function generateGeminiWithFallback(
  client: GoogleGenAI | null,
  options: {
    primaryModel: string;
    fallbackModel?: string;
    contents: any;
    config?: Record<string, any>;
    timeoutMs?: number;
    fallbackTimeoutMs?: number;
    traceLabel?: string;
  }
): Promise<GeminiFallbackResult> {
  const {
    primaryModel,
    contents,
    config,
    timeoutMs,
    fallbackTimeoutMs,
    traceLabel,
  } = options;
  const resolvedFallbackModel =
    options.fallbackModel?.trim() || env.GEMINI_FALLBACK_MODEL.trim() || 'gemini-3.5-flash-lite';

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
    if (!shouldFallbackOnGeminiError(primaryErr)) {
      throw primaryErr;
    }

    logger.warn(
      `[GeminiClient]${traceLabel ? ` ${traceLabel}:` : ''} primary model ${primaryModel} failed, trying fallback ${resolvedFallbackModel}:`,
      primaryErr
    );
    const response = await generateGeminiContentWithTimeout(client, {
      model: resolvedFallbackModel,
      contents,
      config,
      timeoutMs: fallbackTimeoutMs ?? timeoutMs,
    });
    const modelUsed = response?.modelVersion
      ? `${resolvedFallbackModel} (${response.modelVersion})`
      : resolvedFallbackModel;
    return { response, modelUsed, isFallback: true };
  }
}
