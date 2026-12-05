const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware.js");
const { authorize } = require("../middleware/roleMiddleware");
const {
  findDonorsProgressively,
  completeBloodRequest,
  createBloodRequest,
  getAllBloodRequests,
  getBloodRequestById,
  bloodAccepted,
  getMyBloodRequests,
  getOpenBloodRequests,
  respondToBloodRequest,
  getBloodRequestResponses,
  donationHistory,
  hospitalDonationHistory,
  nearbyDonors,
  cancelBloodRequest,
} = require("../controllers/bloodRequestController.js");
const tracking = require("../controllers/trackingController.js");

router.get("/test", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Blood request route is working",
  });
});
router.post("/", authMiddleware, authorize("HOSPITAL"), createBloodRequest);

router.get("/my", authMiddleware, getMyBloodRequests);
router.get("/", authMiddleware, getAllBloodRequests);
router.get("/open", authMiddleware, getOpenBloodRequests);

// ---- live tracking (REST transport; WebSocket mirrors it) ----
router.post("/:requestId/tracking/start", authMiddleware, authorize("DONOR"), tracking.startTracking);
router.post("/:requestId/tracking/position", authMiddleware, authorize("DONOR"), tracking.postPosition);
router.get("/:requestId/tracking", authMiddleware, tracking.getTracking);
router.patch("/:requestId/tracking/sharing", authMiddleware, authorize("DONOR"), tracking.setSharing);
router.post("/:requestId/tracking/arrived", authMiddleware, tracking.confirmArrival);

// ---- certificates ----
const certificates = require("../controllers/certificateController.js");

router.post("/:requestId/respond", authMiddleware, authorize("DONOR"), respondToBloodRequest);
router.get("/:requestId/responses", authMiddleware, getBloodRequestResponses);
router.patch("/responses/:responseId/select", authMiddleware, authorize("HOSPITAL"), bloodAccepted);
router.patch("/:requestId/complete", authMiddleware, authorize("HOSPITAL"), completeBloodRequest);
router.patch("/:requestId/cancel", authMiddleware, authorize("HOSPITAL"), cancelBloodRequest);

router.get("/donors/my-donations", authMiddleware, donationHistory);
router.get("/hospitals/my-donations", authMiddleware, hospitalDonationHistory);
router.get("/:requestId/nearby-donors", authMiddleware, nearbyDonors);
router.get("/:requestId/find-donors", authMiddleware, findDonorsProgressively);
router.get("/:id", authMiddleware, getBloodRequestById);

// certificates (public code verification + authenticated donation lookup)
const certRouter = express.Router();
certRouter.get("/verify/:code", certificates.verifyCertificate);
certRouter.get("/donor", authMiddleware, authorize("DONOR"), certificates.listDonorCertificates);
certRouter.get("/:donationId", authMiddleware, certificates.getCertificate);
router.use("/certificates", certRouter);

module.exports = router;
