const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const { rateLimit } = require("../middleware/rateLimitMiddleware");
const {
  register,
  login,
  getProfile,
  updateProfile,
  deleteProfile,
  changePassword,
  updatePreferences,
  getPreferences,
} = require("../controllers/authController");
const {
  requestEmailOtp,
  verifyEmailOtp,
  requestPhoneOtp,
  verifyPhoneOtp,
  getVerificationStatus,
} = require("../controllers/verificationController");

const otpLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  key: (req) => `otp:${(req.body?.email || "").toLowerCase() || req.ip}`,
  message: "OTP request limit reached. Wait a minute.",
});
// brute-force guard per ACCOUNT (not per IP) — institutions behind one NAT
// can onboard many donors at once without tripping a shared bucket
const loginLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 10,
  key: (req) => `login:${(req.body?.email || "").toLowerCase()}`,
  message: "Too many login attempts for this account. Try again in a few minutes.",
});

router.post("/register", otpLimiter, register);
router.post("/login", loginLimiter, login);

// OTP verification attempts: limited per ACCOUNT (not per IP) so batch
// onboarding can't lock a shared network out; code guessing is capped by
// the 5-attempt + 5-min expiry rules per issued code.
const verifyLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 12,
  key: (req) => `otpv:${(req.body?.email || "").toLowerCase() || req.ip}`,
  message: "Too many verification attempts. Wait a minute.",
});

// OTP verification (works with the register response email or JWT)
router.post("/verify/email/request", otpLimiter, requestEmailOtp);
router.post("/verify/email", verifyLimiter, verifyEmailOtp);
router.post("/verify/phone/request", otpLimiter, requestPhoneOtp);
router.post("/verify/phone", verifyLimiter, verifyPhoneOtp);
router.post("/verify/status", getVerificationStatus);

// Protected routes
router.get("/profile", authMiddleware, getProfile);
router.put("/profile", authMiddleware, updateProfile);
router.delete("/profile", authMiddleware, deleteProfile);
router.patch("/password", authMiddleware, changePassword);
router.put("/preferences", authMiddleware, updatePreferences);
router.get("/preferences", authMiddleware, getPreferences);

module.exports = router;
