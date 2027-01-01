/**
 * Lightweight in-memory Stale-While-Revalidate (SWR) cache & in-flight request deduplicator.
 * Lets page navigations paint instantaneously (0ms) with cached data while refreshing fresh rows
 * silently in the background, and prevents duplicate concurrent Supabase requests for the same key.
 */

type CacheEntry<T = unknown> = {
  data: T;
  at: number;
};

const store = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();
const MAX_ENTRIES = 80;

/** Reads the last cached value synchronously (or null if never loaded). */
export function peekCache<T>(key: string): T | null {
  const hit = store.get(key);
  return hit ? (hit.data as T) : null;
}

/** Stores a fresh value in memory (evicting the oldest entry if the map grows large). */
export function writeCache<T>(key: string, data: T): void {
  if (store.size >= MAX_ENTRIES && !store.has(key)) {
    const oldest = store.keys().next().value;
    if (oldest !== undefined) store.delete(oldest);
  }
  store.set(key, { data, at: Date.now() });
}

/**
 * Runs `fetcher` with concurrent in-flight deduplication and caches the resolved value.
 * If `maxAgeMs` is provided and the cached entry is fresher than `maxAgeMs`, returns it directly.
 */
export function cachedFetch<T>(key: string, fetcher: () => Promise<T>, maxAgeMs = 0): Promise<T> {
  if (maxAgeMs > 0) {
    const hit = store.get(key);
    if (hit && Date.now() - hit.at < maxAgeMs) return Promise.resolve(hit.data as T);
  }
  const running = inflight.get(key);
  if (running) return running as Promise<T>;

  const p = fetcher()
    .then((data) => {
      writeCache(key, data);
      inflight.delete(key);
      return data;
    })
    .catch((err) => {
      inflight.delete(key);
      throw err;
    });

  inflight.set(key, p);
  return p;
}

/** Drops cached entries matching a prefix (or clears everything when omitted). */
export function clearCache(prefix?: string): void {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}
