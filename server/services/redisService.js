/**
 * Redis service — OPTIONAL coordination layer.
 *
 * Enabled automatically when REDIS_URL is set (Upstash / Redis Cloud /
 * self-hosted `redis-server`). Without REDIS_URL every helper transparently
 * falls back to the in-process implementation, so a single-instance
 * deployment needs no Redis at all.
 *
 * Used for (see README — Scalability):
 *   1. cluster-wide rate limiting   2. shared hot-query cache
 *   3. WebSocket pub/sub fan-out    4. token blacklist
 */
let Redis = null;
let client = null;
let subscriber = null;

const enabled = () =>
  Boolean(process.env.REDIS_URL && process.env.REDIS_URL !== "false");

function getClient() {
  if (!enabled()) return null;
  if (!client) {
    const IORedis = require("ioredis");
    Redis = IORedis;
    client = new IORedis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      connectTimeout: 6000,
      enableOfflineQueue: false, // never queue commands while disconnected
      retryStrategy: (times) => Math.min(times * 500, 5000), // retry forever, capped at 5 s
      lazyConnect: false,
      enableReadyCheck: false, // INFO not permitted on this Redis user
    });
    client.on("error", (err) => console.error("Redis error:", err.message));
    console.log("🧠 Redis enabled");
  }
  return client;
}

/* ---------------- cache ---------------- */

async function cacheGet(key) {
  const c = getClient();
  if (!c) return undefined;
  try {
    const raw = await c.get(key);
    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
}

async function cacheSet(key, value, ttlMs) {
  const c = getClient();
  if (!c) return;
  try {
    await c.set(
      key,
      JSON.stringify(value),
      "PX",
      Math.max(1, Math.round(ttlMs)),
    );
  } catch {
    /* cache write failures are non-fatal */
  }
}

async function cacheInvalidate(prefix) {
  const c = getClient();
  if (!c) return;
  try {
    let cursor = "0";
    do {
      const [next, keys] = await c.scan(
        cursor,
        "MATCH",
        `${prefix}*`,
        "COUNT",
        200,
      );
      cursor = next;
      if (keys.length) await c.del(...keys);
    } while (cursor !== "0");
  } catch {
    /* non-fatal */
  }
}

/* ---------------- rate limiting (sliding window, cluster-safe) ---------------- */

async function rateLimitHit(key, windowMs, max) {
  const c = getClient();
  if (!c) return { allowed: true, remaining: max }; // caller falls back in-process
  const now = Date.now();
  const member = `${now}-${Math.random()}`;
  const zkey = `rl:${key}`;
  try {
    const [[err1], [err2], [err3, count], [err4]] = await c
      .multi()
      .zremrangebyscore(zkey, 0, now - windowMs)
      .zadd(zkey, now, member)
      .zcard(zkey)
      .pexpire(zkey, windowMs)
      .exec();
    if (err1 || err2 || err3 || err4) throw new Error("pipeline");
    return { allowed: count <= max, remaining: Math.max(0, max - count) };
  } catch {
    return { allowed: true, remaining: max };
  }
}

/* ---------------- websocket pub/sub ---------------- */

const ROOM_CHANNEL = "bl:rooms:all";

async function publishToRoom(room, payload) {
  const c = getClient();
  if (!c) return;
  try {
    // single channel + envelope keeps subscriber plumbing simple
    await c.publish(ROOM_CHANNEL, JSON.stringify({ room, payload }));
  } catch {
    /* non-fatal */
  }
}

/** Relay Redis room messages to locally-connected sockets. onLocal(room, payload). */
function subscribeRooms(onLocal) {
  const c = getClient();
  if (!c) return;
  if (!subscriber) {
    try {
      subscriber = client.duplicate();
      // subscriber errors are non-fatal (Redis may be briefly unreachable)
      subscriber.on("error", () => {});
      // subscribe() rejects (not throws) when the socket is dead — the
      // .catch is what actually prevents an unhandled-rejection crash
      Promise.resolve(subscriber.subscribe(ROOM_CHANNEL)).catch((err) => {
        console.error(
          "Redis pub/sub subscribe failed (local fan-out only):",
          err.message,
        );
        try {
          subscriber?.disconnect();
        } catch {
          /* noop */
        }
        subscriber = null;
      });
      subscriber.on("message", (_channel, raw) => {
        try {
          const { room, payload } = JSON.parse(raw);
          onLocal(room, payload);
        } catch {
          /* ignore malformed */
        }
      });
    } catch (err) {
      // unreachable Redis must never take the API down at boot;
      // retry on the next subscribeRooms call
      console.error(
        "Redis pub/sub unavailable (fan-out degrades to local):",
        err.message,
      );
      try {
        subscriber?.disconnect();
      } catch {
        /* noop */
      }
      subscriber = null;
    }
  }
}

// ---------- session denylist (suspension / password change) ----------
// A suspended user or a password change must invalidate existing JWTs
// immediately, not wait out the 4-hour token TTL. Key: bl:deny:user:<id>.

/** Deny every token of a user for ttlS seconds (default = token lifetime). */
async function denyUser(userId, ttlS = 4 * 3600) {
  if (!enabled()) return;
  try {
    await client.set(`bl:deny:user:${userId}`, "1", "EX", ttlS);
  } catch {
    /* fail-soft */
  }
}

/** Clear a user's denylist entry (e.g. re-activation). */
async function clearDeny(userId) {
  if (!enabled()) return;
  try {
    await client.del(`bl:deny:user:${userId}`);
  } catch {
    /* fail-soft */
  }
}

/** True when the user's tokens were revoked. Fails open on Redis errors. */
async function isDenied(userId) {
  if (!enabled()) return false;
  try {
    return Boolean(await client.get(`bl:deny:user:${userId}`));
  } catch {
    return false;
  }
}

module.exports = {
  denyUser,
  clearDeny,
  isDenied,
  enabled,
  getClient,
  cacheGet,
  cacheSet,
  cacheInvalidate,
  rateLimitHit,
  publishToRoom,
  subscribeRooms,
  ROOM_CHANNEL,
};
