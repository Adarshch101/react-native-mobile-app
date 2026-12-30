type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

export function createAsyncCache<T>(ttlMs: number, maxEntries: number) {
  const entries = new Map<string, CacheEntry<T>>();
  const pending = new Map<string, Promise<T>>();
  const ttl = Math.max(0, ttlMs);
  const capacity = Math.max(1, Math.floor(maxEntries));
  let generation = 0;

  return {
    get(key: string, load: () => Promise<T>): Promise<T> {
      const cached = entries.get(key);
      if (cached && cached.expiresAt > Date.now()) {
        entries.delete(key);
        entries.set(key, cached);
        return Promise.resolve(cached.value);
      }
      if (cached) entries.delete(key);

      const activeRequest = pending.get(key);
      if (activeRequest) return activeRequest;

      const requestGeneration = generation;
      let request: Promise<T>;
      try {
        request = load()
          .then((value) => {
            if (requestGeneration === generation && ttl > 0) {
              entries.delete(key);
              entries.set(key, { value, expiresAt: Date.now() + ttl });
              while (entries.size > capacity) {
                const oldestKey = entries.keys().next().value;
                if (oldestKey === undefined) break;
                entries.delete(oldestKey);
              }
            }
            return value;
          })
          .finally(() => {
            if (pending.get(key) === request) pending.delete(key);
          });
      } catch (error) {
        return Promise.reject(error);
      }
      pending.set(key, request);
      return request;
    },
    peek(key: string): T | undefined {
      const cached = entries.get(key);
      if (cached && cached.expiresAt > Date.now()) return cached.value;
      if (cached) entries.delete(key);
      return undefined;
    },
    delete(key: string) {
      entries.delete(key);
      pending.delete(key);
    },
    clear() {
      generation += 1;
      entries.clear();
      pending.clear();
    },
  };
}
