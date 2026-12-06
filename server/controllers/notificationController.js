const pool = require("../config/db");

const {
  saveSubscription: savePushSubscription,
  removeSubscription: removePushSubscription,
} = require("../services/webPushService");

// Get all notifications for logged-in user
const getNotifications = async (req, res) => {
  try {
    const userId = req.user.user_id;

    const result = await pool.query(
      `SELECT
          notification_id,
          title,
          message,
          type,
          related_request_id,
          is_read,
          created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId],
    );
    console.log("Notifications fetched:", result.rows); // Debugging log
    res.status(200).json({
      success: true,
      count: result.rowCount,
      notifications: result.rows,
    });
  } catch (error) {
    console.error("Get notifications error:", error);

    res.status(500).json({
      success: false,
      message: "Internal Server Error.",
    });
  }
};

// Get unread notifications
const getUnreadNotifications = async (req, res) => {
  try {
    const userId = req.user.user_id;

    const result = await pool.query(
      `SELECT
          notification_id,
          title,
          message,
          type,
          related_request_id,
          is_read,
          created_at
       FROM notifications
       WHERE user_id = $1
         AND is_read = false
       ORDER BY created_at DESC`,
      [userId],
    );

    res.status(200).json({
      success: true,
      count: result.rowCount,
      notifications: result.rows,
    });
  } catch (error) {
    console.error("Get unread notifications error:", error);

    res.status(500).json({
      success: false,
      message: "Internal Server Error.",
    });
  }
};

// Mark one notification as read
const markNotificationAsRead = async (req, res) => {
  try {
    const userId = req.user.user_id;
    const { notificationId } = req.params;

    const result = await pool.query(
      `UPDATE notifications
       SET is_read = true
       WHERE notification_id = $1
         AND user_id = $2
       RETURNING *`,
      [notificationId, userId],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Notification not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Notification marked as read.",
      notification: result.rows[0],
    });
  } catch (error) {
    console.error("Mark notification error:", error);

    res.status(500).json({
      success: false,
      message: "Internal Server Error.",
    });
  }
};

// Mark all notifications as read
const markAllNotificationsAsRead = async (req, res) => {
  try {
    const userId = req.user.user_id;

    const result = await pool.query(
      `UPDATE notifications
       SET is_read = true
       WHERE user_id = $1
         AND is_read = false`,
      [userId],
    );

    res.status(200).json({
      success: true,
      message: "All notifications marked as read.",
      updated_count: result.rowCount,
    });
  } catch (error) {
    console.error("Mark all notifications error:", error);

    res.status(500).json({
      success: false,
      message: "Internal Server Error.",
    });
  }
};

// Register a Web Push subscription for the logged-in user.
// Called from the frontend once the browser grants Notification permission.
const subscribePush = async (req, res) => {
  try {
    const userId = req.user.user_id;
    const { endpoint, keys } = req.body || {};

    if (!endpoint || !keys || !keys.p256dh || !keys.auth) {
      return res.status(400).json({
        success: false,
        message: "endpoint and keys {p256dh, auth} are required.",
      });
    }

    const subscription = await savePushSubscription(userId, {
      endpoint,
      keys,
      userAgent: req.get("user-agent"),
    });

    res.status(201).json({ success: true, data: subscription });
  } catch (error) {
    console.error("Push subscribe error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error." });
  }
};

// Remove a Web Push subscription (logout / permissions revoked).
const unsubscribePush = async (req, res) => {
  try {
    const userId = req.user.user_id;
    const { endpoint } = req.body || {};

    if (!endpoint) {
      return res
        .status(400)
        .json({ success: false, message: "endpoint is required." });
    }

    await removePushSubscription(userId, endpoint);
    res.json({ success: true, message: "Subscription removed." });
  } catch (error) {
    console.error("Push unsubscribe error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error." });
  }
};

// Public: the VAPID public key the browser needs to subscribe to push.
// Returns null when push is not configured (dev transports active).
const getVapidPublicKey = async (req, res) => {
  res.json({
    success: true,
    publicKey: process.env.VAPID_PUBLIC_KEY || null,
  });
};

// Transparency + debugging: the user's own out-of-app delivery log
// (what left the app on their behalf: push / sms / email attempts).
const getOutboundDeliveries = async (req, res) => {
  try {
    const userId = req.user.user_id;
    const limit = Math.min(Number(req.query.limit || 50), 200);

    const result = await pool.query(
      `SELECT delivery_id, channel, template_key, ref_type, ref_id,
              status, transport, error, created_at
         FROM notification_deliveries
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT $2`,
      [userId, limit],
    );

    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error("Outbound deliveries error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error." });
  }
};

module.exports = {
  getNotifications,
  getUnreadNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  subscribePush,
  unsubscribePush,
  getVapidPublicKey,
  getOutboundDeliveries,
};
