// Small session cache for summaries. Each caller owns its request/abort signal.
// Invalidating while a GET is in flight prevents that older response being cached.
export function createReadCache({ ttlMs = 30000, maxEntries = 20, now = Date.now } = {}) {
  const entries = new Map();
  let generation = 0;
  return {
    async read(key, loader, signal) {
      signal?.throwIfAborted();
      const hit = entries.get(key);
      if (hit && hit.expiresAt > now()) return hit.value;
      const started = generation;
      const value = await loader();
      signal?.throwIfAborted();
      if (started === generation) {
        entries.delete(key);
        entries.set(key, { value, expiresAt: now() + ttlMs });
        while (entries.size > maxEntries) entries.delete(entries.keys().next().value);
      }
      return value;
    },
    invalidate(predicate = () => true) {
      generation++;
      for (const [key, entry] of entries) if (predicate(entry.value, key)) entries.delete(key);
    },
  };
}
