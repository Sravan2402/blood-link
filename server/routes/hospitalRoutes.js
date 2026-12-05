const express = require("express");
const router = express.Router();
const pool = require("../config/db");

const authMiddleware = require("../middleware/authMiddleware");
const { authorize } = require("../middleware/roleMiddleware");
const ops = require("../controllers/bankOpsController");

async function meHospital(req, res, next) {
  try {
    const rows = await pool.query(
      `SELECT hospital_id, user_id, hospital_name, registration_number, contact_person,
              phone, email, address, city, state, pincode, latitude, longitude, verified
       FROM hospitals WHERE user_id = $1`,
      [req.user.user_id],
    );
    if (rows.rowCount === 0) { return res.status(404).json({ success: false, message: "Hospital profile not found" }); }
    res.status(200).json({ success: true, hospital: rows.rows[0] });
  } catch (err) { next(err); }
}

router.get("/me", authMiddleware, meHospital);
router.get("/", authMiddleware, ops.listHospitalsDirectory);
router.post("/requests", authMiddleware, authorize("HOSPITAL"), ops.createHospitalRequest);
router.get("/requests", authMiddleware, authorize("HOSPITAL"), ops.listHospitalRequests);
router.patch("/requests/:h2hId", authMiddleware, authorize("HOSPITAL"), ops.updateHospitalRequest);

module.exports = router;
