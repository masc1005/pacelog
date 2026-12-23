const CHUNK_RELOAD_STORAGE_KEY = 'pacelog:chunk-reload-at';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

const STALE_CHUNK_ERROR_PATTERNS = [
  /not a valid JavaScript MIME type/i,
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
  /Unable to preload CSS/i,
  /ChunkLoadError/i,
  /Loading chunk [\w-]+ failed/i,
];

function extractErrorMessage(error: unknown): string {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (error instanceof Error) {
    return `${error.name} ${error.message}`;
  }
  if (typeof error === 'object' && 'message' in error && typeof (error as any).message === 'string') {
    return String((error as any).message);
  }
  return '';
}

/**
 * Detecta falhas de carregamento de chunks dinâmicos causadas por um novo deploy
 * enquanto o navegador/PWA ainda mantém o bundle antigo em memória.
 */
export function isStaleChunkError(error: unknown): boolean {
  const msg = extractErrorMessage(error);
  if (!msg) return false;
  return STALE_CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(msg));
}

/**
 * Tenta recarregar o app automaticamente 1 única vez (com cooldown de 15s via sessionStorage)
 * para baixar o index.html e os chunks atualizados após um deploy, evitando loop infinito.
 */
export function tryRecoverFromStaleChunk(
  error: unknown,
  options?: { nowMs?: number; reload?: () => void }
): boolean {
  if (!isStaleChunkError(error)) return false;

  const nowMs = options?.nowMs ?? Date.now();
  try {
    if (typeof sessionStorage !== 'undefined') {
      const lastRaw = sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY);
      const lastMs = lastRaw ? Number.parseInt(lastRaw, 10) : 0;
      if (Number.isFinite(lastMs) && lastMs > 0 && nowMs - lastMs < CHUNK_RELOAD_COOLDOWN_MS) {
        return false;
      }
      sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(nowMs));
    }
  } catch {
    // Se sessionStorage falhar, não entra em loop automático
    return false;
  }

  if (options?.reload) {
    options.reload();
    return true;
  }

  if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
    window.location.reload();
    return true;
  }

  return false;
}

export function clearChunkReloadGuard(): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(CHUNK_RELOAD_STORAGE_KEY);
    }
  } catch {
    // Ignora falha de storage
  }
}
