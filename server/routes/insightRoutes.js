const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const { authorize } = require("../middleware/roleMiddleware");
const reports = require("../controllers/reportController");
const analytics = require("../controllers/analyticsController");
const search = require("../controllers/searchController");

router.get("/search", authMiddleware, search.globalSearch);
router.get("/insights/forecast", authMiddleware, analytics.forecast);
router.get("/insights/overview", authMiddleware, analytics.overview);
router.get("/reports/hospital", authMiddleware, authorize("HOSPITAL"), reports.hospitalReport);
router.get("/reports/blood-bank", authMiddleware, authorize("BLOOD_BANK"), reports.bloodBankReport);

module.exports = router;
