const tracking = require("../services/trackingService");

/**
 * REST transport for live tracking (the WebSocket channel mirrors it).
 * Frontend uses WS when available and falls back to POST /position polling.
 */
const startTracking = async (req, res, next) => {
  try {
    const { requestId } = req.params;
    const { lat, lng } = req.body || {};
    const journey = await tracking.startJourney({
      userId: req.user.user_id,
      requestId: Number(requestId),
      lat: lat != null ? Number(lat) : null,
      lng: lng != null ? Number(lng) : null,
    });
    res.status(201).json({ success: true, message: "Journey started", data: journey });
  } catch (err) { next(err); }
};

const postPosition = async (req, res, next) => {
  try {
    const { requestId } = req.params;
    const { lat, lng, accuracy, speed } = req.body || {};
    if (lat == null || lng == null) {
      return res.status(400).json({ success: false, message: "lat and lng are required" });
    }
    const journey = await tracking.postPositionByDonor({
      userId: req.user.user_id,
      requestId: Number(requestId),
      lat: Number(lat),
      lng: Number(lng),
      accuracyM: accuracy != null ? Number(accuracy) : null,
      speedKmh: speed != null ? Number(speed) : null,
    });
    res.status(200).json({ success: true, data: journey });
  } catch (err) { next(err); }
};

const getTracking = async (req, res, next) => {
  try {
    const { requestId } = req.params;
    const data = await tracking.getJourneyByRequest(Number(requestId), req.user);
    if (!data) {
      return res.status(404).json({ success: false, message: "No journey started for this request yet" });
    }
    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
};

const setSharing = async (req, res, next) => {
  try {
    const { requestId } = req.params;
    const { enabled } = req.body || {};
    if (typeof enabled !== "boolean") {
      return res.status(400).json({ success: false, message: "enabled must be true or false" });
    }
    const data = await tracking.setSharing({
      userId: req.user.user_id,
      requestId: Number(requestId),
      enabled,
    });
    res.status(200).json({ success: true, message: enabled ? "Sharing resumed" : "Sharing paused", data });
  } catch (err) { next(err); }
};

const confirmArrival = async (req, res, next) => {
  try {
    const { requestId } = req.params;
    const data = await tracking.confirmArrival({
      userId: req.user.user_id,
      role: req.user.role,
      requestId: Number(requestId),
    });
    res.status(200).json({ success: true, message: "Arrival recorded", data });
  } catch (err) { next(err); }
};

module.exports = { startTracking, postPosition, getTracking, setSharing, confirmArrival };
