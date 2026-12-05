const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const { authorize } = require("../middleware/roleMiddleware");
const camps = require("../controllers/campController");
const reports = require("../controllers/reportController");

/* donor */
router.post("/:campId/register", authMiddleware, authorize("DONOR"), camps.registerForCamp);
router.delete("/:campId/register", authMiddleware, authorize("DONOR"), camps.cancelCampRegistration);
router.get("/donor/registrations", authMiddleware, authorize("DONOR"), camps.donorRegistrations);

/* organizer */
router.get("/organizer/summary", authMiddleware, authorize("CAMP_ORGANIZER"), camps.organizerSummary);
router.get("/organizer/report", authMiddleware, authorize("CAMP_ORGANIZER"), reports.campReport);
router.post("/", authMiddleware, authorize("CAMP_ORGANIZER"), camps.createCamp);
router.patch("/:campId", authMiddleware, authorize("CAMP_ORGANIZER"), camps.updateCamp);
router.get("/:campId/registrations", authMiddleware, authorize("CAMP_ORGANIZER", "ADMIN"), camps.getCampRegistrations);
router.post("/:campId/attendance", authMiddleware, authorize("CAMP_ORGANIZER"), camps.markAttendance);
router.post("/:campId/collections", authMiddleware, authorize("CAMP_ORGANIZER"), camps.recordCollection);

/* shared */
router.get("/", authMiddleware, camps.listCamps);

module.exports = router;
