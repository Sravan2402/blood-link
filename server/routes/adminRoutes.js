const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const { authorize } = require("../middleware/roleMiddleware");
const admin = require("../controllers/adminController");

router.get("/users", authMiddleware, authorize("ADMIN"), admin.listUsers);
router.patch("/users/:userId/status", authMiddleware, authorize("ADMIN"), admin.setUserStatus);
router.get("/facilities", authMiddleware, authorize("ADMIN"), admin.listFacilities);
router.patch("/facilities/verify", authMiddleware, authorize("ADMIN"), admin.verifyFacility);
router.patch("/camps/:campId/verify", authMiddleware, authorize("ADMIN"), admin.verifyCamp);
router.get("/reports", authMiddleware, authorize("ADMIN"), admin.listReports);
router.patch("/reports/:reportId", authMiddleware, authorize("ADMIN"), admin.updateReport);
router.get("/audit-logs", authMiddleware, authorize("ADMIN"), admin.listAuditLogs);

// any user files a report
router.post("/file-report", authMiddleware, admin.fileReport);

module.exports = router;
