/**
 * Lightweight in-process rate limiter (sliding window).
 * Suitable for a single node / small cluster. For multi-instance
 * deployments swap the store for Redis (same interface, see
 * server/README.md — Scalability).
 */
const buckets = new Map(); // key -> Array<timestamp>
const redis = require("../services/redisService");

function rateLimit({ windowMs = 60000, max = 100, key = null, message } = {}) {
  // periodic cleanup so the map does not grow forever
  if (!rateLimit._cleanTimer) {
    rateLimit._cleanTimer = setInterval(() => {
      const cutoff = Date.now() - 10 * 60 * 1000;
      for (const [k, arr] of buckets) {
        const recent = arr.filter((t) => t > cutoff);
        if (recent.length === 0) buckets.delete(k);
        else buckets.set(k, recent);
      }
    }, 5 * 60 * 1000);
    rateLimit._cleanTimer.unref();
  }

  return async (req, res, next) => {
    const keyPart = typeof key === "function" ? key(req) : key;
    const identity =
      (keyPart ? `${keyPart}:` : "") +
      (req.user?.user_id || req.ip || req.socket?.remoteAddress || "unknown");

    // Cluster-wide limiting when Redis is configured (REDIS_URL).
    if (redis.enabled()) {
      const result = await redis.rateLimitHit(identity, windowMs, max);
      if (!result.allowed) {
        res.set("Retry-After", String(Math.ceil(windowMs / 1000)));
        return res.status(429).json({
          success: false,
          message: message || "Too many requests. Please slow down.",
        });
      }
      return next();
    }

    // Single-instance fallback: in-process sliding window.
    const now = Date.now();
    const arr = (buckets.get(identity) || []).filter((t) => t > now - windowMs);

    if (arr.length >= max) {
      const retryAfter = Math.ceil((arr[0] + windowMs - now) / 1000);
      res.set("Retry-After", String(retryAfter));
      return res.status(429).json({
        success: false,
        message: message || "Too many requests. Please slow down.",
      });
    }

    arr.push(now);
    buckets.set(identity, arr);
    next();
  };
}

module.exports = { rateLimit };
