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
  traceLabel?: string;
}

export const DEFAULT_GEMINI_TIMEOUT_MS = 25_000;
export const DEFAULT_GEMINI_THINKING_LEVEL = 'LOW' as const;

export const DEFAULT_GEMINI_PRIMARY_MODEL = 'gemini-4-helium';
export const DEFAULT_GEMINI_FALLBACK_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
] as const;

function logGeminiTokenUsage(response: any, model: string, traceLabel?: string): void {
  const usage = response?.usageMetadata;
  if (!usage || typeof usage !== 'object') return;

  logger.info(`[GeminiUsage]${traceLabel ? ` ${traceLabel}` : ''} (${model})`, {
    model: response?.modelVersion ? `${model} (${response.modelVersion})` : model,
    traceLabel: traceLabel ?? null,
    promptTokens: usage.promptTokenCount ?? null,
    outputTokens: usage.candidatesTokenCount ?? null,
    thoughtTokens: usage.thoughtsTokenCount ?? null,
    cachedTokens: usage.cachedContentTokenCount ?? null,
    totalTokens: usage.totalTokenCount ?? null,
  });
}

function parseModelList(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
}

/**
 * Monta a cadeia ordenada e deduplicada de modelos Gemini:
 * 1. primaryModel
 * 2. fallbackModels / fallbackModel explícitos (se informados) OU cadeia configurada em env
 *    (padrão: gemini-4-helium -> gemini-4-hydrogen -> gemini-3.8-flash -> gemini-3.5-flash-lite)
 */
export function resolveGeminiModelChain(
  primaryModel: string,
  options?: { fallbackModel?: string; fallbackModels?: string[] }
): string[] {
  const primary = primaryModel.trim() || env.GEMINI_MODEL.trim() || DEFAULT_GEMINI_PRIMARY_MODEL;

  let fallbacks: string[];
  if (options?.fallbackModels && options.fallbackModels.length > 0) {
    fallbacks = options.fallbackModels.map((m) => m.trim()).filter(Boolean);
  } else if (options?.fallbackModel?.trim()) {
    fallbacks = parseModelList(options.fallbackModel);
  } else {
    fallbacks = [
      ...parseModelList(env.GEMINI_FALLBACK_MODEL),
      ...parseModelList(env.GEMINI_FALLBACK_MODELS),
      ...DEFAULT_GEMINI_FALLBACK_MODELS,
    ];
  }

  return Array.from(new Set([primary, ...fallbacks].filter(Boolean)));
}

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
    const baseConfig = params.config ?? {};
    const configWithThinking =
      baseConfig.thinkingConfig !== undefined
        ? baseConfig
        : {
            ...baseConfig,
            thinkingConfig: { thinkingLevel: DEFAULT_GEMINI_THINKING_LEVEL },
          };

    const response = await Promise.race([
      client.models.generateContent({
        model: params.model,
        contents: params.contents,
        config: {
          ...configWithThinking,
          abortSignal: controller.signal,
        },
      }),
      timeoutPromise,
    ]);

    logGeminiTokenUsage(response, params.model, params.traceLabel);
    return response;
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
 * percorre a cadeia de modelos de fallback em ordem (padrão:
 * gemini-4-helium -> gemini-4-hydrogen -> gemini-3.8-flash -> gemini-3.5-flash-lite),
 * retornando `{ response, modelUsed, isFallback }` sem mutar estado de instância.
 */
export async function generateGeminiWithFallback(
  client: GoogleGenAI | null,
  options: {
    primaryModel: string;
    fallbackModel?: string;
    fallbackModels?: string[];
    contents: any;
    config?: Record<string, any>;
    timeoutMs?: number;
    fallbackTimeoutMs?: number;
    traceLabel?: string;
  }
): Promise<GeminiFallbackResult> {
  const {
    primaryModel,
    fallbackModel,
    fallbackModels,
    contents,
    config,
    timeoutMs,
    fallbackTimeoutMs,
    traceLabel,
  } = options;

  const modelChain = resolveGeminiModelChain(primaryModel, {
    fallbackModel,
    fallbackModels,
  });

  let lastError: unknown;

  for (let i = 0; i < modelChain.length; i++) {
    const model = modelChain[i];
    const isPrimary = i === 0;
    const isLast = i === modelChain.length - 1;
    const effectiveTimeoutMs = isPrimary
      ? timeoutMs
      : (fallbackTimeoutMs ?? Math.min(timeoutMs ?? DEFAULT_GEMINI_TIMEOUT_MS, 22_000));

    try {
      const response = await generateGeminiContentWithTimeout(client, {
        model,
        contents,
        config,
        timeoutMs: effectiveTimeoutMs,
        traceLabel,
      });
      const modelUsed = response?.modelVersion
        ? `${model} (${response.modelVersion})`
        : model;
      return { response, modelUsed, isFallback: !isPrimary };
    } catch (err) {
      lastError = err;

      if (isLast || !shouldFallbackOnGeminiError(err)) {
        throw err;
      }

      const nextModel = modelChain[i + 1];
      logger.warn(
        `[GeminiClient]${traceLabel ? ` ${traceLabel}:` : ''} model ${model} failed (${i + 1}/${modelChain.length}), trying fallback ${nextModel}:`,
        err
      );
    }
  }

  throw lastError;
}
