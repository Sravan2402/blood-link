const jwt = require("jsonwebtoken");
const pool = require("../config/db");
const redis = require("../services/redisService");

const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Access denied. No token provided.",
      });
    }

    const token = authHeader.split(" ")[1];

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.user = decoded;

    // Session revocation: a suspended user or a password change must kill
    // existing tokens immediately. Redis denylist when clustered (zero DB
    // cost); direct status recheck otherwise (correctness without Redis).
    if (redis.enabled()) {
      if (await redis.isDenied(req.user.user_id)) {
        return res.status(401).json({
          success: false,
          message: "Session revoked. Please sign in again.",
        });
      }
    } else {
      const status = await pool.query(
        "SELECT status FROM users WHERE user_id = $1",
        [req.user.user_id],
      );
      if (status.rowCount === 0 || status.rows[0].status !== "ACTIVE") {
        return res.status(401).json({
          success: false,
          message: "Session no longer valid. Please sign in again.",
        });
      }
    }

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }
};

module.exports = authMiddleware;
