const dotenv = require("dotenv");
dotenv.config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const http = require("http");

const pool = require("./config/db");
const { initWebSocket } = require("./services/websocketService");
const { rateLimit } = require("./middleware/rateLimitMiddleware");
const { errorHandler, notFound } = require("./middleware/errorHandler");

const authRoutes = require("./routes/authRoutes");
const bloodRequestRoutes = require("./routes/bloodRequestRoutes");
const dashboardRequest = require("./routes/dashBoardRequest");
const notificationRoutes = require("./routes/notificationRoutes");
const bloodBankRoutes = require("./routes/bloodBankRoutes");
const campRoutes = require("./routes/campRoutes");
const hospitalRoutes = require("./routes/hospitalRoutes");
const adminRoutes = require("./routes/adminRoutes");
const insightRoutes = require("./routes/insightRoutes");

const app = express();

// ---------- middleware ----------
app.disable("x-powered-by");
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors());
app.use(compression());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// coarse per-IP limiter for the whole API (fine-grained limiters live on
// sensitive routes such as login/OTP). Generous ceiling: authenticated app
// traffic is bursty and often shares one NAT IP; per-route limiters guard
// the sensitive endpoints. Set RATE_LIMIT_GLOBAL=0 to disable (benchmarks).
const globalMax = Number(process.env.RATE_LIMIT_GLOBAL || 3000);
if (globalMax > 0) {
  app.use("/api", rateLimit({ windowMs: 60 * 1000, max: globalMax }));
}

// ---------- health ----------
app.get("/", (req, res) => {
  res.status(200).json({ success: true, message: "Welcome to BloodLink API 🚑" });
});
app.get("/api/health", async (req, res) => {
  try {
    const t0 = Date.now();
    await pool.query("SELECT 1");
    res.status(200).json({
      success: true,
      status: "healthy",
      db: { connected: true, latency_ms: Date.now() - t0 },
      uptime_s: Math.round(process.uptime()),
    });
  } catch (err) {
    res.status(503).json({ success: false, status: "degraded", db: { connected: false, error: err.message } });
  }
});

// ---------- routes ----------
app.use("/api/auth", authRoutes);
app.use("/api/blood-requests", bloodRequestRoutes);
app.use("/api/dashboard", dashboardRequest);
app.use("/api/notifications", notificationRoutes);
app.use("/api/blood-banks", bloodBankRoutes);
app.use("/api/camps", campRoutes);
app.use("/api/hospitals", hospitalRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api", insightRoutes);

app.use(notFound);
app.use(errorHandler);

// ---------- server + websocket ----------
const PORT = process.env.PORT || 5002;
const server = http.createServer(app);
initWebSocket(server);

// fail-soft startup: the API still boots (serving /api/health 503) when the
// database is briefly unavailable, instead of crashing the deployment.
pool
  .query("SELECT 1")
  .then(() => console.log("✅ PostgreSQL Connected Successfully"))
  .catch((err) => console.error("❌ Database Connection Failed:", err.message));

const instance = server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});

// daily out-of-app outreach jobs (re-engagement, eligibility, camp +
// inventory reminders); no-op when SCHEDULER_ENABLED=0
require("./services/schedulerService").start();

// ---------- graceful shutdown ----------
const shutdown = (signal) => {
  console.log(`\n${signal} received — closing server…`);
  instance.close(() => {
    pool.end().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(0), 8000).unref();
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

module.exports = app;
