/**
 * Cache leve em memória (Stale-While-Revalidate) para evitar skeleton/spinner
 * e cascata de requisições repetidas ao navegar entre abas (Home, Progresso, etc.).
 */
interface SwrEntry<T = unknown> {
  data: T;
  fetchedAt: number;
}

const store = new Map<string, SwrEntry>();
const inflight = new Map<string, Promise<unknown>>();
let activeUserId: string | null = null;

export function syncSwrCacheUser(userId: string | null) {
  if (activeUserId !== userId) {
    activeUserId = userId;
    store.clear();
    inflight.clear();
  }
}

export function getSwrEntry<T>(key: string, staleTimeMs = 30_000): { data: T; isFresh: boolean } | null {
  const entry = store.get(key) as SwrEntry<T> | undefined;
  if (!entry) return null;
  return {
    data: entry.data,
    isFresh: Date.now() - entry.fetchedAt < staleTimeMs,
  };
}

export function setSwrEntry<T>(key: string, data: T): void {
  store.set(key, { data, fetchedAt: Date.now() });
}

export function dedupeSwrFetch<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const promise = fetcher()
    .then((result) => {
      setSwrEntry(key, result);
      return result;
    })
    .finally(() => {
      if (inflight.get(key) === promise) {
        inflight.delete(key);
      }
    });

  inflight.set(key, promise);
  return promise;
}

export function invalidateSwrByPrefix(prefix: string): void {
  for (const key of Array.from(store.keys())) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}

export function clearAllSwrCache(): void {
  store.clear();
  inflight.clear();
}
