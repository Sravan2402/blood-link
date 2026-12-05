const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const { authorize } = require("../middleware/roleMiddleware");
const pool = require("../config/db");
const inv = require("../controllers/inventoryController");
const ops = require("../controllers/bankOpsController");

async function meBank(req, res, next) {
  try {
    const rows = await pool.query(
      `SELECT bank_id, user_id, bank_name, license_number, contact_person,
              phone, email, address, city, state, pincode, latitude, longitude, verified
       FROM blood_banks WHERE user_id = $1`,
      [req.user.user_id],
    );
    if (rows.rowCount === 0) { return res.status(404).json({ success: false, message: "Blood bank profile not found" }); }
    res.status(200).json({ success: true, bank: rows.rows[0] });
  } catch (err) { next(err); }
}

/* ---- directory (any authenticated user) ---- */
router.get("/me", authMiddleware, authorize("BLOOD_BANK"), meBank);
router.get("/", authMiddleware, inv.listBanks);
router.get("/:bankId/stock", authMiddleware, inv.getBankStock);
router.post("/inquiries", authMiddleware, authorize("HOSPITAL", "ADMIN", "DONOR"), ops.createInquiry);
router.post("/transfers", authMiddleware, authorize("BLOOD_BANK", "HOSPITAL"), ops.createTransfer);
router.post("/reservations", authMiddleware, authorize("HOSPITAL", "ADMIN"), inv.createReservation);

/* ---- bank-scoped operations ---- */
router.get("/inventory", authMiddleware, authorize("BLOOD_BANK"), inv.getInventory);
router.post("/inventory", authMiddleware, authorize("BLOOD_BANK"), inv.addUnits);
router.patch("/inventory/:unitId", authMiddleware, authorize("BLOOD_BANK"), inv.updateUnit);
router.get("/inventory/alerts", authMiddleware, authorize("BLOOD_BANK"), inv.getAlerts);
router.get("/inventory/expiring", authMiddleware, authorize("BLOOD_BANK"), inv.getExpiring);
router.get("/inventory/history", authMiddleware, authorize("BLOOD_BANK"), inv.getMovementHistory);
router.put("/inventory/settings", authMiddleware, authorize("BLOOD_BANK"), inv.updateAlertSettings);
router.get("/reservations", authMiddleware, authorize("BLOOD_BANK"), inv.getReservations);
router.patch("/reservations/:reservationId", authMiddleware, authorize("BLOOD_BANK"), inv.updateReservation);
router.get("/inquiries", authMiddleware, authorize("BLOOD_BANK"), ops.listInquiries);
router.patch("/inquiries/:inquiryId", authMiddleware, authorize("BLOOD_BANK"), ops.respondToInquiry);
router.get("/transfers", authMiddleware, authorize("BLOOD_BANK", "HOSPITAL"), ops.listTransfers);
router.patch("/transfers/:transferId", authMiddleware, authorize("BLOOD_BANK", "HOSPITAL"), ops.updateTransfer);

module.exports = router;
