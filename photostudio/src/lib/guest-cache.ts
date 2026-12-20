// Small per-process cache for the guest read path.
//
// Guest requests are read-mostly: the event row and the "how many photos are
// indexed" counts change slowly, but every request used to re-read them from
// Postgres. Caching them for a few seconds removes 3 of the 4 sequential
// round trips a guest search makes, which is where most of the guest latency
// comes from (each round trip is ~30 ms from the app to the database).
//
// The cache stores the in-flight promise, so a burst of concurrent requests
// for the same slug results in one database call rather than a stampede.
// It is per process; with more than one app instance a write can take up to
// one TTL to be seen. Studio writes invalidate their own process immediately
// (see invalidateGuestEvent), which is enough for the single-instance setup
// this app ships with.

type Entry = { expiresAt: number; value: Promise<unknown> };

const store = new Map<string, Entry>();
const MAX_ENTRIES = 1000;

export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.expiresAt > now) {
    return hit.value as Promise<T>;
  }

  const value = load().catch((err) => {
    store.delete(key);
    throw err;
  });

  if (store.size >= MAX_ENTRIES) {
    for (const [k, entry] of store) {
      if (entry.expiresAt <= now) store.delete(k);
    }
    if (store.size >= MAX_ENTRIES) {
      const oldest = store.keys().next();
      if (!oldest.done) store.delete(oldest.value);
    }
  }

  store.set(key, { expiresAt: now + ttlMs, value });
  return value as Promise<T>;
}

export function invalidateCacheKey(key: string): void {
  store.delete(key);
}

export function invalidateGuestEvent(slug: string): void {
  store.delete(`event:${slug}`);
  store.delete(`counts:${slug}`);
}
