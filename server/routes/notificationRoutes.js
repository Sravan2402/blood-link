const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware.js");
const {
  getNotifications,
  getUnreadNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  subscribePush,
  unsubscribePush,
  getVapidPublicKey,
  getOutboundDeliveries,
} = require("../controllers/notificationController.js");

router.get("/", authMiddleware, getNotifications);

router.get("/unread", authMiddleware, getUnreadNotifications);

router.patch("/:notificationId/read", authMiddleware, markNotificationAsRead);

router.patch("/read-all", authMiddleware, markAllNotificationsAsRead);

// --- Out-of-app outreach (Web Push + delivery log) ---
router.get("/vapid-public-key", getVapidPublicKey);
router.post("/subscribe", authMiddleware, subscribePush);
router.post("/unsubscribe", authMiddleware, unsubscribePush);
router.get("/deliveries", authMiddleware, getOutboundDeliveries);

module.exports = router;
