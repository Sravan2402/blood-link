/**
 * Tiny LRU + TTL cache for hot read-only queries (dashboard counters,
 * stock summaries). Reduces repeated aggregation work under load.
 * Single-process by design; for multi-instance use Redis with the same
 * get/set interface (see README — Scalability).
 */
class LRUCache {
  constructor(maxEntries = 200) {
    this.max = maxEntries;
    this.map = new Map();
  }
  get(key) {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.expires < Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    // refresh LRU position
    this.map.delete(key);
    this.map.set(key, hit);
    return hit.value;
  }
  set(key, value, ttlMs) {
    if (this.map.size >= this.max) {
      const oldest = this.map.keys().next().value;
      this.map.delete(oldest);
    }
    this.map.set(key, { value, expires: Date.now() + ttlMs });
  }
  invalidate(prefix) {
    for (const k of this.map.keys()) {
      if (!prefix || k.startsWith(prefix)) this.map.delete(k);
    }
  }
}

const cache = new LRUCache(300);
const redis = require("./redisService");

/** cached(key, ttlMs, loader) — Redis (cluster-shared) → LRU → loader. */
async function cached(key, ttlMs, loader) {
  // 1) process-local LRU
  const local = cache.get(key);
  if (local !== undefined) return local;
  // 2) shared Redis (when configured)
  const shared = await redis.cacheGet(key);
  if (shared !== undefined) {
    cache.set(key, shared, Math.min(ttlMs, 2000)); // short local mirror
    return shared;
  }
  // 3) loader + write-through
  const value = await loader();
  cache.set(key, value, ttlMs);
  if (redis.enabled()) await redis.cacheSet(key, value, ttlMs);
  return value;
}

/** Drop every local entry whose key starts with prefix (+ Redis SCAN drop). */
function invalidatePrefix(prefix) {
  for (const key of [...cache.map.keys()]) {
    if (key.startsWith(prefix)) cache.map.delete(key);
  }
  if (redis.enabled()) {
    redis.cacheInvalidate(prefix).catch(() => { /* fail-soft */ });
  }
}

module.exports = { cache, cached, invalidatePrefix };
