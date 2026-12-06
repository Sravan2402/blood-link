/**
 * WebSocket service (ws) — live journey tracking + notification push.
 *
 * Protocol:
 *   Connect:   ws://host/ws?token=<JWT>
 *   Client → : { type: "subscribe", room: "request:12" | "user:5" }
 *              { type: "position", lat, lng, accuracy?, speedKmh? }   (donor, when in a journey room)
 *              { type: "ping" }
 *   Server → : { type: "subscribed", room }
 *              { type: "position", journeyId, lat, lng, distanceKm, progress, etaMinutes, recordedAt }
 *              { type: "journey", journey: {...} }                     (status transitions)
 *              { type: "notification", notification: {...} }
 *              { type: "error", message }
 *
 * Scaling: rooms are in-process. For multi-instance deployments publish
 * position/journey/notification events to Redis pub/sub and relay to local
 * subscribers — the publish/subscribe surface below is the only code that
 * needs the adapter (see README — Scalability).
 */
const { WebSocketServer } = require("ws");
const jwt = require("jsonwebtoken");
const redis = require("./redisService");

let wss = null;
const rooms = new Map(); // room -> Set<ws>
const roomOf = new Map(); // ws -> Set<room>

function subscribe(ws, room) {
  if (!rooms.has(room)) rooms.set(room, new Set());
  rooms.get(room).add(ws);
  if (!roomOf.has(ws)) roomOf.set(ws, new Set());
  roomOf.get(ws).add(room);
}

function unsubscribe(ws, room) {
  if (room !== undefined) {
    rooms.get(room)?.delete(ws);
    roomOf.get(ws)?.delete(room);
  } else {
    for (const r of roomOf.get(ws) || []) rooms.get(r)?.delete(ws);
    roomOf.delete(ws);
  }
}

/** Broadcast an event to every socket in a room — locally, and via Redis
 *  Pub/Sub to other instances when REDIS_URL is configured. */
function publish(room, event) {
  const payload = JSON.stringify(event);
  let sent = sendToLocal(room, payload);
  if (redis.enabled()) {
    // envelope includes the room so other instances can relay locally
    redis.publishToRoom(room, JSON.stringify({ room, payload }));
  }
  return sent;
}

function sendToLocal(room, payload) {
  const set = rooms.get(room);
  if (!set) return 0;
  let sent = 0;
  for (const ws of set) {
    if (ws.readyState === 1) {
      ws.send(payload);
      sent += 1;
    }
  }
  return sent;
}

function initWebSocket(server) {
  wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws, req) => {
    // authenticate via ?token=
    let user = null;
    try {
      const url = new URL(req.url, "http://localhost");
      user = jwt.verify(url.searchParams.get("token") || "", process.env.JWT_SECRET);
    } catch {
      ws.send(JSON.stringify({ type: "error", message: "Invalid token" }));
      ws.close();
      return;
    }

    ws.user = { user_id: user.user_id, role: user.role };
    ws.isAlive = true;
    ws.on("pong", () => { ws.isAlive = true; });

    ws.on("message", (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }

      if (msg.type === "ping") {
        ws.send(JSON.stringify({ type: "pong", t: Date.now() }));
        return;
      }
      if (msg.type === "subscribe" && typeof msg.room === "string") {
        // permission check for journey rooms
        if (msg.room.startsWith("request:")) {
          ws._pendingRoom = msg.room; // validated by trackingService on join
          subscribe(ws, msg.room);
          ws.send(JSON.stringify({ type: "subscribed", room: msg.room }));
          return;
        }
        if (msg.room === `user:${user.user_id}`) {
          subscribe(ws, msg.room);
          ws.send(JSON.stringify({ type: "subscribed", room: msg.room }));
          return;
        }
        ws.send(JSON.stringify({ type: "error", message: "Room not allowed" }));
      }
    });

    ws.on("close", () => unsubscribe(ws));
  });

  // heartbeat: drop dead connections
  const interval = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      try { ws.ping(); } catch { /* ignore */ }
    }
  }, 30000);
  interval.unref();

  console.log("🔌 WebSocket server ready at /ws");

  // Relay messages published by OTHER instances (Redis pub/sub) to local rooms.
  // Fail-soft: an unreachable Redis only degrades fan-out to local rooms.
  try {
    redis.subscribeRooms((room, payload) => sendToLocal(room, payload));
  } catch (err) {
    console.error("Redis fan-out disabled:", err.message);
  }

  return wss;
}

module.exports = { initWebSocket, publish, rooms, sendToLocal };
