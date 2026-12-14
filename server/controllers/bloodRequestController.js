const pool = require("../config/db.js");
const { createNotification } = require("../services/notificationService");
const {
  deliverToMany,
  deliverToUser,
} = require("../services/outboundService");
const { findNearbyDonors } = require("../services/donorMatchingService");
const { cached, invalidatePrefix } = require("../services/cacheService");
const { compatibleGroups, byDonorPriority } = require("../services/bloodCompatibility");

// ---- automatic stale-request expiry -------------------------------
// OPEN requests whose deadline has passed - or, when no deadline was set,
// older than 7 days - are closed as CANCELLED whenever requests are read
// or responded to. Returning nothing but the new status keeps every
// response shape unchanged.
async function expireStaleRequests() {
  const result = await pool.query(
    `UPDATE blood_requests
        SET status = 'CANCELLED', updated_at = NOW()
      WHERE status = 'OPEN'
        AND (
          (required_before IS NOT NULL AND required_before < NOW())
          OR (required_before IS NULL
              AND created_at < NOW() - INTERVAL '7 days')
        )
      RETURNING request_id`,
  );
  if (result.rowCount > 0) invalidatePrefix("open:");
  return result.rowCount;
}

const createBloodRequest = async (req, res) => {
  try {
    const {
      blood_group,
      units_required,
      patient_name,
      patient_age,
      patient_gender,
      city,
      hospital_address,
      urgency,
      required_before,
    } = req.body;

    const userId = req.user.user_id;
    const role = req.user.role;

    if (role !== "HOSPITAL") {
      return res.status(403).json({
        success: false,
        message: "only hospital can create blood request",
      });
    }

    if (
      !blood_group ||
      !units_required ||
      !patient_name ||
      !city ||
      !hospital_address ||
      !urgency
    ) {
      return res.status(400).json({
        success: false,
        message: "All required fields must be provided",
      });
    }

    const hospital = await pool.query(
      "SELECT hospital_id, verified FROM hospitals WHERE user_id = $1",
      [userId],
    );

    if (hospital.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Hospital not found",
      });
    }

    // Verification gate: a facility must be verified (ABDM HFR /
    // eRaktKosh / admin document review) before it can reach donors.
    if (!hospital.rows[0].verified) {
      return res.status(403).json({
        success: false,
        code: "FACILITY_NOT_VERIFIED",
        message:
          "Your facility is not verified yet. Submit your ABDM Facility ID (HFR) or registration documents and wait for admin approval before posting requests.",
      });
    }

    const hospitalId = hospital.rows[0].hospital_id;

    // Create blood request
    const newBloodRequest = await pool.query(
      `INSERT INTO blood_requests (
        hospital_id,
        blood_group,
        units_required,
        patient_name,
        patient_age,
        patient_gender,
        city,
        hospital_address,
        urgency,
        required_before
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *`,
      [
        hospitalId,
        blood_group,
        units_required,
        patient_name,
        patient_age,
        patient_gender,
        city,
        hospital_address,
        urgency,
        required_before,
      ],
    );

    const bloodRequest = newBloodRequest.rows[0];

    // Find nearby matching donors
    const notificationRadius = 20;

    let matchingDonors = [];

    try {
      const matchingResult = await findNearbyDonors(
        bloodRequest.request_id,
        notificationRadius,
      );

      matchingDonors = matchingResult.donors;
    } catch (matchingError) {
      console.error("Donor matching failed:", matchingError);
    }

    // Send in-app notifications
    for (const donor of matchingDonors) {
      try {
        await createNotification({
          userId: donor.user_id,
          title: "New Blood Request",
          message: `A ${bloodRequest.blood_group} blood request has been created in ${bloodRequest.city}. You are approximately ${Number(donor.distance_km).toFixed(1)} km away.`,
          type: "BLOOD_REQUEST",
          requestId: bloodRequest.request_id,
        });
      } catch (notificationError) {
        console.error(
          `Notification failed for donor ${donor.donor_id}:`,
          notificationError,
        );
      }
    }

    // Out-of-app escalation: reach donors who are NOT in the app right
    // now — Web Push (works when the browser/PWA is closed) plus SMS for
    // urgent requests and an email trail. Idempotent per donor/request.
    try {
      await deliverToMany(
        matchingDonors.map((donor) => ({
          userId: donor.user_id,
          vars: { distanceKm: Number(donor.distance_km) },
        })),
        {
          priority: bloodRequest.urgency, // CRITICAL → +SMS+email, HIGH → +SMS
          templateKey: "request_new",
          refType: "blood_request",
          refId: bloodRequest.request_id,
          compose: (vars) => {
            const km = Number.isFinite(vars.distanceKm)
              ? ` (~${vars.distanceKm.toFixed(1)} km away)`
              : "";
            return {
              title: `${bloodRequest.blood_group} blood needed in ${bloodRequest.city}`,
              body: `${bloodRequest.urgency} request${km}. Open BloodLink to respond.`,
              url: "/donor/selected-requests",
              tag: `request:${bloodRequest.request_id}`,
              smsText: `BloodLink ${bloodRequest.urgency}: ${bloodRequest.blood_group} needed in ${bloodRequest.city}${km}. Respond in the app.`,
              emailSubject: `Urgent: ${bloodRequest.blood_group} blood needed in ${bloodRequest.city}`,
              emailText: `A ${bloodRequest.urgency.toLowerCase()} request for ${bloodRequest.blood_group} blood was posted in ${bloodRequest.city}${km}. If you are available, open BloodLink and respond — every minute matters.`,
            };
          },
        },
      );
    } catch (outreachError) {
      console.error("Outreach fan-out failed:", outreachError);
    }

    invalidatePrefix("open:"); // new request appears in the donor browse view
    res.status(201).json({
      success: true,
      message: "Blood request created successfully",
      data: bloodRequest,
      notified_donors: matchingDonors.length,
    });
  } catch (error) {
    console.error("Create Blood Request Error:", error);

    res.status(500).json({
      success: false,
      message: "Error creating blood request",
      error: error.message,
    });
  }
};
const findAndMatchDonors = async (requestId) => {
  try {
    const radiusLevels = [2, 5, 10, 15, 20];

    // Get blood request + hospital location
    const requestResult = await pool.query(
      `SELECT
          br.blood_group,
          h.latitude,
          h.longitude,
          h.city
       FROM blood_requests br
       JOIN hospitals h
         ON br.hospital_id = h.hospital_id
       WHERE br.request_id = $1`,
      [requestId],
    );

    if (requestResult.rowCount === 0) {
      return {
        success: false,
        message: "Blood request not found.",
      };
    }

    const request = requestResult.rows[0];

    if (request.latitude === null || request.longitude === null) {
      return {
        success: false,
        message: "Hospital location is not available.",
      };
    }

    // Search 2 → 5 → 10 → 15 → 20 KM
    for (const radiusKm of radiusLevels) {
      const donorsResult = await pool.query(
        `SELECT *
         FROM (
            SELECT
                d.donor_id,
                u.full_name,
                u.phone,
                u.email,
                d.blood_group,
                d.city,
                d.latitude,
                d.longitude,
                d.last_donation_date,
                d.alcohol_consumed_recently,

                (
                  6371 * acos(
                    LEAST(
                      1,
                      GREATEST(
                        -1,
                        cos(radians($1))
                        * cos(radians(d.latitude))
                        * cos(
                            radians(d.longitude)
                            - radians($2)
                          )
                        + sin(radians($1))
                        * sin(radians(d.latitude))
                      )
                    )
                  )
                ) AS distance_km

            FROM donors d

            JOIN users u
              ON d.user_id = u.user_id

            WHERE d.blood_group = ANY($3::text[])
              AND d.available_for_requests = true
              AND d.eligibility_status = true
              AND d.latitude IS NOT NULL
              AND d.longitude IS NOT NULL
         ) AS nearby

         WHERE distance_km <= $4`,
        [request.latitude, request.longitude, compatibleGroups(request.blood_group), radiusKm],
      );

      if (donorsResult.rowCount > 0) {
        const donorsWithPriority = donorsResult.rows.map((donor) => ({
          ...donor,
          priority_score:
            100 -
            donor.distance_km * 5 +
            (donor.alcohol_consumed_recently ? -20 : 20),
        }));

        donorsWithPriority.sort(byDonorPriority(request.blood_group));

        await createDonorMatches(requestId, donorsWithPriority, radiusKm);

        return {
          success: true,
          radius_km: radiusKm,
          count: donorsWithPriority.length,
          donors: donorsWithPriority,
        };
      }
    }

    return {
      success: true,
      radius_km: 20,
      count: 0,
      donors: [],
      message: "No eligible donors found within 20 km.",
    };
  } catch (error) {
    console.error("Find and Match Donors Error:", error);
    throw error;
  }
};
const getMyBloodRequests = async (req, res) => {
  try {
    await expireStaleRequests();
    const userId = req.user.user_id;
    const role = req.user.role;

    console.log("User ID:", userId);
    console.log("Role:", role);

    if (role !== "HOSPITAL") {
      return res.status(403).json({
        success: false,
        message: "Only hospitals can access their blood requests",
      });
    }

    console.log("Finding hospital...");

    const hospital = await pool.query(
      `SELECT hospital_id
       FROM hospitals
       WHERE user_id = $1`,
      [userId],
    );

    console.log("Hospital result:", hospital.rows);

    if (hospital.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Hospital not found",
      });
    }

    const hospitalId = hospital.rows[0].hospital_id;

    console.log("Hospital ID:", hospitalId);

    console.log("Finding blood requests...");

    const result = await pool.query(
      `SELECT *
       FROM blood_requests
       WHERE hospital_id = $1
       ORDER BY created_at DESC`,
      [hospitalId],
    );

    console.log("Blood requests:", result.rows);

    return res.status(200).json({
      success: true,
      count: result.rowCount,
      requests: result.rows,
    });
  } catch (error) {
    console.error("Get My Blood Requests Error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};
const getOpenBloodRequests = async (req, res) => {
  try {
    await expireStaleRequests();
    const role = req.user.role;
    if (role !== "DONOR") {
      return res.status(403).json({
        success: false,
        message: "Only donors can access open blood requests",
      });
    }
    // short-TTL cache: the donor browse view changes only on
    // create/complete/cancel, which invalidate the "open:" prefix
    const result = await cached("open:reqs", 10_000, () =>
      pool.query(
      `SELECT
          request_id,
          hospital_id,
          blood_group,
          units_required,
          patient_name,
          patient_age,
          patient_gender,
          city,
          hospital_address,
          urgency,
          status,
          required_before,
          created_at
       FROM blood_requests
       WHERE status = 'OPEN'
       ORDER BY
         CASE
           WHEN urgency = 'CRITICAL' THEN 1
           WHEN urgency = 'HIGH' THEN 2
           WHEN urgency = 'MEDIUM' THEN 3
           WHEN urgency = 'LOW' THEN 4
         END,
         created_at DESC`,
      ),
    );
    return res.status(200).json({
      success: true,
      count: result.rowCount,
      requests: result.rows,
    });
  } catch (error) {
    console.error("Get Open Blood Requests Error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};
const getAllBloodRequests = async (req, res) => {};
const getBloodRequestById = async (req, res) => {
  try {
    await expireStaleRequests();
    const { id } = req.params;
    const result = await pool.query(
      `select * from blood_requests where request_id = $1`,
      [id],
    );
    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Blood request not found",
      });
    }
    return res.status(200).json({
      success: true,
      request: result.rows[0],
    });
  } catch (error) {
    console.error("Get Blood Request by ID Error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};
const respondToBloodRequest = async (req, res) => {
  try {
    await expireStaleRequests();
    const { requestId } = req.params;
    const { response_message } = req.body;

    const userId = req.user.user_id;
    const role = req.user.role;

    console.log("User ID:", userId);

    // 1. Check role
    if (role !== "DONOR") {
      return res.status(403).json({
        success: false,
        message: "Only donors can respond to blood requests.",
      });
    }

    // 2. Get donor_id
    const donorResult = await pool.query(
      `SELECT donor_id
       FROM donors
       WHERE user_id = $1`,
      [userId],
    );

    if (donorResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Donor profile not found.",
      });
    }

    const donorId = donorResult.rows[0].donor_id;

    // 3. Check request exists
    const requestResult = await pool.query(
      `SELECT *
       FROM blood_requests
       WHERE request_id = $1`,
      [requestId],
    );

    if (requestResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Blood request not found.",
      });
    }

    const bloodRequest = requestResult.rows[0];

    // 4. Check request status
    if (bloodRequest.status !== "OPEN") {
      return res.status(400).json({
        success: false,
        message: "This blood request is no longer open.",
      });
    }

    // 5. Check duplicate response
    const existingResponse = await pool.query(
      `SELECT response_id
       FROM blood_request_responses
       WHERE request_id = $1
       AND donor_id = $2`,
      [requestId, donorId],
    );

    if (existingResponse.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: "You have already responded to this request.",
      });
    }

    // 6. Insert response
    const responseResult = await pool.query(
      `INSERT INTO blood_request_responses
      (
        request_id,
        donor_id,
        response_message,
        status
      )
      VALUES ($1, $2, $3, 'ACCEPTED_BY_DONOR')
      RETURNING *`,
      [requestId, donorId, response_message],
    );

    // 7. Get hospital user_id
    const hospitalResult = await pool.query(
      `SELECT h.user_id
       FROM blood_requests br
       JOIN hospitals h
         ON br.hospital_id = h.hospital_id
       WHERE br.request_id = $1`,
      [requestId],
    );

    if (hospitalResult.rows.length > 0) {
      const hospitalUserId = hospitalResult.rows[0].user_id;

      // 8. Notify hospital
      try {
        await createNotification({
          userId: hospitalUserId,
          title: "Donor Response",
          message: `A donor has responded to your ${bloodRequest.blood_group} blood request in ${bloodRequest.city}.`,
          type: "DONOR_RESPONSE",
          requestId: requestId,
        });
      } catch (notificationError) {
        console.error("Hospital notification failed:", notificationError);
      }
    }

    // 9. Return success
    return res.status(201).json({
      success: true,
      message: "Response submitted successfully.",
      response: responseResult.rows[0],
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};
const getBloodRequestResponses = async (req, res) => {
  try {
    const { requestId } = req.params;
    const userId = req.user.user_id;
    const role = req.user.role;
    if (role !== "HOSPITAL") {
      return res.status(403).json({
        success: false,
        message: "Only hospitals can view responses to their blood requests.",
      });
    }
    const hospitalResult = await pool.query(
      `select hospital_id from hospitals where user_id =$1`,
      [userId],
    );
    if (hospitalResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Hospital not found.",
      });
    }
    const hospitalId = hospitalResult.rows[0].hospital_id;
    const requestResult = await pool.query(
      `select request_id from blood_requests where request_id=$1 and hospital_id=$2`,
      [requestId, hospitalId],
    );
    if (requestResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Blood request not found or does not belong to this hospital.",
      });
    }
    const responsesResult = await pool.query(
      `SELECT r.response_id, u.user_id, u.full_name, d.blood_group, u.email, u.phone, r.response_message, r.status, r.responded_at
       FROM blood_request_responses r
       JOIN donors d
       ON r.donor_id = d.donor_id
       JOIN users u
       ON d.user_id = u.user_id
       WHERE r.request_id = $1
       ORDER BY r.responded_at DESC;`,
      [requestId],
    );
    return res.status(200).json({
      success: true,
      message: "Blood request responses fetched successfully.",
      count: responsesResult.rowCount,
      responses: responsesResult.rows,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};
const bloodAccepted = async (req, res) => {
  const client = await pool.connect();

  try {
    const { responseId } = req.params;
    const userId = req.user.user_id;
    const role = req.user.role;

    // 1. Check role
    if (role !== "HOSPITAL") {
      return res.status(403).json({
        success: false,
        message: "Only hospitals can accept blood requests.",
      });
    }

    // 2. Get hospital_id
    const hospitalResult = await client.query(
      `SELECT hospital_id
       FROM hospitals
       WHERE user_id = $1`,
      [userId],
    );

    if (hospitalResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Hospital not found.",
      });
    }

    const hospitalId = hospitalResult.rows[0].hospital_id;

    // 3. Get response details
    const responseResult = await client.query(
      `SELECT *
       FROM blood_request_responses
       WHERE response_id = $1`,
      [responseId],
    );

    if (responseResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Response not found.",
      });
    }

    const response = responseResult.rows[0];

    // 4. Check if already accepted
    if (response.status !== "ACCEPTED_BY_DONOR") {
      return res.status(400).json({
        success: false,
        message: "Donor has not accepted this request.",
      });
    }

    // 5. Verify the request belongs to this hospital
    const requestResult = await client.query(
      `SELECT request_id, status
   FROM blood_requests
   WHERE request_id = $1
   AND hospital_id = $2`,
      [response.request_id, hospitalId],
    );

    if (requestResult.rowCount === 0) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to accept this donor.",
      });
    }
    const request = requestResult.rows[0];
    await client.query("BEGIN");

    if (request.status !== "OPEN") {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message: "Blood request is already matched or closed.",
      });
    }
    // ==========================
    // Start Transaction
    // ==========================

    // 6. Accept selected donor
    // Get selected donor details
    // 6. Select donor
    await client.query(
      `UPDATE blood_request_responses
   SET status = 'SELECTED_BY_HOSPITAL'
   WHERE response_id = $1`,
      [responseId],
    );

    // 7. Reject other donors
    await client.query(
      `UPDATE blood_request_responses
   SET status = 'REJECTED_BY_HOSPITAL'
   WHERE request_id = $1
   AND response_id <> $2
   AND status = 'ACCEPTED_BY_DONOR'`,
      [response.request_id, responseId],
    );

    // 8. Update blood request
    await client.query(
      `UPDATE blood_requests
   SET status = 'MATCHED'
   WHERE request_id = $1`,
      [response.request_id],
    );

    // 9. Get selected donor details
    const donorDetails = await client.query(
      `SELECT
      r.response_id,
      r.status,
      r.responded_at,
      u.user_id,
      u.full_name,
      u.phone,
      u.email,
      d.blood_group
   FROM blood_request_responses r
   JOIN donors d
     ON r.donor_id = d.donor_id
   JOIN users u
     ON d.user_id = u.user_id
   WHERE r.response_id = $1`,
      [responseId],
    );

    // 10. Commit
    await client.query("COMMIT");
    // 12. Notify selected donor
    try {
      const selectedDonor = donorDetails.rows[0];

      await createNotification({
        userId: selectedDonor.user_id,
        title: "Donor Selected",
        message: `You have been selected for the ${selectedDonor.blood_group} blood request.`,
        type: "DONOR_SELECTED",
        requestId: response.request_id,
      });
    } catch (notificationError) {
      console.error("Selected donor notification failed:", notificationError);
    }

    // Out-of-app escalation for the selected donor (they must act NOW)
    try {
      const selectedDonor = donorDetails.rows[0];
      await deliverToUser(selectedDonor.user_id, {
        priority: "HIGH",
        templateKey: "request_selected",
        refType: "blood_request",
        refId: response.request_id,
        title: "You were selected — please confirm",
        body: `You were selected for the ${selectedDonor.blood_group} request. Respond now to confirm your donation.`,
        url: "/donor/selected-requests",
        tag: `request:${response.request_id}`,
        smsText: `BloodLink: You were SELECTED for the ${selectedDonor.blood_group} request. Open the app to confirm.`,
      });
    } catch (outreachError) {
      console.error("Selected donor outreach failed:", outreachError);
    }
    // 12. Return response
    return res.status(200).json({
      success: true,
      message: "Donor selected successfully.",
      data: donorDetails.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Internal Server Error.",
    });
  } finally {
    client.release();
  }
};
const completeBloodRequest = async (req, res) => {
  const client = await pool.connect();

  try {
    const { requestId } = req.params;
    const userId = req.user.user_id;
    const role = req.user.role;

    // 1. Check role
    if (role !== "HOSPITAL") {
      return res.status(403).json({
        success: false,
        message: "Only hospitals can complete blood requests.",
      });
    }

    await client.query("BEGIN");

    // 2. Get hospital_id
    const hospitalResult = await client.query(
      `SELECT hospital_id
       FROM hospitals
       WHERE user_id = $1`,
      [userId],
    );

    if (hospitalResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Hospital not found.",
      });
    }

    const hospitalId = hospitalResult.rows[0].hospital_id;

    // 3. Get request details
    const requestResult = await client.query(
      `SELECT
          request_id,
          hospital_id,
          blood_group,
          units_required,
          status
       FROM blood_requests
       WHERE request_id = $1
       AND hospital_id = $2`,
      [requestId, hospitalId],
    );

    if (requestResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Blood request not found or does not belong to this hospital.",
      });
    }

    const request = requestResult.rows[0];

    // 4. Request must be MATCHED
    if (request.status !== "MATCHED") {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message: "Only matched blood requests can be completed.",
      });
    }

    // 5. Get selected donor
    const donorResult = await client.query(
      `SELECT
      r.donor_id,
      d.user_id
   FROM blood_request_responses r
   JOIN donors d
     ON r.donor_id = d.donor_id
   WHERE r.request_id = $1
   AND r.status = 'SELECTED_BY_HOSPITAL'`,
      [requestId],
    );

    if (donorResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message: "No donor has been selected for this request.",
      });
    }

    const donorId = donorResult.rows[0].donor_id;
    const donorUserId = donorResult.rows[0].user_id;
    // 6. Update blood request
    const completedRequest = await client.query(
      `UPDATE blood_requests
       SET status = 'COMPLETED'
       WHERE request_id = $1
       RETURNING *`,
      [requestId],
    );

    // 7. Insert donation history
    const donationResult = await client.query(
      `INSERT INTO donation_history
       (
         request_id,
         donor_id,
         hospital_id,
         blood_group,
         units_donated
       )
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        requestId,
        donorId,
        hospitalId,
        request.blood_group,
        request.units_required,
      ],
    );

    // 8. Commit
    await client.query("COMMIT");
    // 9. Send completion notifications

    // Notify donor
    try {
      await createNotification({
        userId: donorUserId,
        title: "Blood Donation Completed",
        message: `The ${request.blood_group} blood request has been completed successfully. Thank you for your donation.`,
        type: "DONATION_COMPLETED",
        requestId: requestId,
      });
    } catch (notificationError) {
      console.error("Donor completion notification failed:", notificationError);
    }

    // Out-of-app: thank-you + certificate-ready nudge (drives re-engagement)
    try {
      await deliverToUser(donorUserId, {
        priority: "MEDIUM",
        templateKey: "donation_completed",
        refType: "blood_request",
        refId: requestId,
        title: "Donation completed — thank you! 🩸",
        body: "Your donation can save up to 3 lives. Your certificate is ready in the app.",
        url: "/donor/certificates",
        emailSubject: "Thank you for your blood donation",
        emailText: `The ${request.blood_group} request was completed with your help. Download your donation certificate from BloodLink → Certificates. You will be eligible to donate again 90 days from today.`,
      });
    } catch (outreachError) {
      console.error("Donor completion outreach failed:", outreachError);
    }

    // Notify hospital
    try {
      await createNotification({
        userId: userId,
        title: "Blood Request Completed",
        message: `The ${request.blood_group} blood request has been completed successfully.`,
        type: "REQUEST_COMPLETED",
        requestId: requestId,
      });
    } catch (notificationError) {
      console.error(
        "Hospital completion notification failed:",
        notificationError,
      );
    }
    // 9. Response
    invalidatePrefix("open:");
    invalidatePrefix("nearby:"); // donor eligibility may have changed
    return res.status(200).json({
      success: true,
      message: "Blood request completed successfully.",
      data: {
        request: completedRequest.rows[0],
        donation: donationResult.rows[0],
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Internal Server Error.",
    });
  } finally {
    client.release();
  }
};
const cancelBloodRequest = async (req, res) => {
  const client = await pool.connect();

  try {
    const { requestId } = req.params;
    const userId = req.user.user_id;
    const role = req.user.role;

    // 1. Check role
    if (role !== "HOSPITAL") {
      return res.status(403).json({
        success: false,
        message: "Only hospitals can cancel blood requests.",
      });
    }

    // 2. Get hospital ID
    const hospitalResult = await client.query(
      `SELECT hospital_id
       FROM hospitals
       WHERE user_id = $1`,
      [userId],
    );

    if (hospitalResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Hospital profile not found.",
      });
    }

    const hospitalId = hospitalResult.rows[0].hospital_id;

    await client.query("BEGIN");

    // 3. Get blood request
    const requestResult = await client.query(
      `SELECT
          request_id,
          hospital_id,
          blood_group,
          units_required,
          status
       FROM blood_requests
       WHERE request_id = $1
         AND hospital_id = $2
       FOR UPDATE`,
      [requestId, hospitalId],
    );

    if (requestResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Blood request not found.",
      });
    }

    const request = requestResult.rows[0];

    // 4. Check request status
    if (request.status === "COMPLETED" || request.status === "CANCELLED") {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message: `Blood request is already ${request.status.toLowerCase()}.`,
      });
    }

    // 5. Find donors who should be notified
    const donorsResult = await client.query(
      `SELECT DISTINCT
          d.user_id
       FROM blood_request_responses r
       JOIN donors d
         ON r.donor_id = d.donor_id
       WHERE r.request_id = $1
         AND r.status IN ('ACCEPTED_BY_DONOR', 'SELECTED_BY_HOSPITAL')`,
      [requestId],
    );

    // 6. Cancel request
    const updateResult = await client.query(
      `UPDATE blood_requests
       SET status = 'CANCELLED'
       WHERE request_id = $1
       RETURNING *`,
      [requestId],
    );

    await client.query("COMMIT");

    // 7. Notify relevant donors
    for (const donor of donorsResult.rows) {
      try {
        await createNotification({
          userId: donor.user_id,
          title: "Blood Request Cancelled",
          message: `The ${request.blood_group} blood request has been cancelled by the hospital.`,
          type: "REQUEST_CANCELLED",
          requestId: requestId,
        });
      } catch (notificationError) {
        console.error("Cancellation notification error:", notificationError);
      }
    }

    // 8. Response
    invalidatePrefix("open:");
    return res.status(200).json({
      success: true,
      message: "Blood request cancelled successfully.",
      data: updateResult.rows[0],
      notified_donors: donorsResult.rowCount,
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Cancel Blood Request Error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal Server Error.",
    });
  } finally {
    client.release();
  }
};
const donationHistory = async (req, res) => {
  try {
    const userId = req.user.user_id;
    const role = req.user.role;

    // 1. Check role
    if (role !== "DONOR") {
      return res.status(403).json({
        success: false,
        message: "Only donors can access their donation history.",
      });
    }

    // 2. Get donor_id
    const donorResult = await pool.query(
      `SELECT donor_id
       FROM donors
       WHERE user_id = $1`,
      [userId],
    );

    if (donorResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Donor profile not found.",
      });
    }

    const donorId = donorResult.rows[0].donor_id;

    // 3. Get donation history
    const historyResult = await pool.query(
      `SELECT
          dh.donation_id,
          dh.request_id,
          dh.hospital_id,
          h.hospital_name,
          dh.blood_group,
          dh.units_donated,
          dh.donated_at,
          dh.remarks,
          br.patient_name,
          br.city,
          br.hospital_address
       FROM donation_history dh
       JOIN blood_requests br
         ON dh.request_id = br.request_id
       JOIN hospitals h
         ON dh.hospital_id = h.hospital_id
       WHERE dh.donor_id = $1
       ORDER BY dh.donated_at DESC`,
      [donorId],
    );

    // 4. Return history
    return res.status(200).json({
      success: true,
      count: historyResult.rowCount,
      donations: historyResult.rows,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Internal Server Error.",
    });
  }
};
const hospitalDonationHistory = async (req, res) => {
  try {
    const userId = req.user.user_id;
    const role = req.user.role;

    if (role !== "HOSPITAL") {
      return res.status(403).json({
        success: false,
        message: "Only hospitals can access their donation history.",
      });
    }
    const hospitalResult = await pool.query(
      `SELECT hospital_id from hospitals where user_id =$1`,
      [userId],
    );
    if (hospitalResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Hospital not found.",
      });
    }
    const hospitalId = hospitalResult.rows[0].hospital_id;
    const historyResult = await pool.query(
      `SELECT
          dh.donation_id,
          dh.request_id,
          dh.donor_id,
          u.full_name AS donor_name,
          u.phone AS donor_phone,
          u.email AS donor_email,
          dh.blood_group,
          dh.units_donated,
          dh.donated_at,
          dh.remarks,
          br.patient_name,
          br.patient_age,
          br.patient_gender,
          br.city,
          br.hospital_address
       FROM donation_history dh
       JOIN donors d
         ON dh.donor_id = d.donor_id
       JOIN users u
         ON d.user_id = u.user_id
       JOIN blood_requests br
         ON dh.request_id = br.request_id
       WHERE dh.hospital_id = $1
       ORDER BY dh.donated_at DESC`,
      [hospitalId],
    );
    return res.status(200).json({
      success: true,
      count: historyResult.rowCount,
      donations: historyResult.rows,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: "Internal Server Error.",
    });
  }
};
const nearbyDonors = async (req, res) => {
  try {
    await expireStaleRequests();
    const { radius } = req.query;
    const { requestId } = req.params;

    const radiusKm = Number(radius);

    if (!radius || isNaN(radiusKm) || radiusKm <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid radius is required.",
      });
    }

    const limit = Math.min(Number(req.query.limit || 100), 500);
    // short-TTL cache: identical bursts (hospital refreshing the search
    // panel) hit the cache instead of recomputing geo rankings
    const { donors } = await cached(
      `nearby:${requestId}:${radiusKm}:${limit}`,
      10_000,
      () => findNearbyDonors(requestId, radiusKm, limit),
    );

    return res.status(200).json({
      success: true,
      request_id: requestId,
      radius_km: radiusKm,
      count: donors.length,
      donors,
    });
  } catch (error) {
    console.error("Nearby Donors Error:", error);

    if (
      error.message === "Blood request not found." ||
      error.message === "Hospital location is not available."
    ) {
      return res.status(404).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Internal Server Error.",
    });
  }
};
const findDonorsProgressively = async (req, res) => {
  try {
    await expireStaleRequests();
    const { requestId } = req.params;

    const radiusLevels = [2, 5, 10, 15, 20];

    // Get blood request + hospital location
    const requestResult = await pool.query(
      `SELECT
          br.blood_group,
          h.latitude,
          h.longitude,
          h.city
       FROM blood_requests br
       JOIN hospitals h
         ON br.hospital_id = h.hospital_id
       WHERE br.request_id = $1`,
      [requestId],
    );

    if (requestResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Blood request not found.",
      });
    }

    const request = requestResult.rows[0];

    if (request.latitude === null || request.longitude === null) {
      return res.status(400).json({
        success: false,
        message: "Hospital location is not available.",
      });
    }

    // Search 2 → 5 → 10 → 15 → 20 KM
    for (const radiusKm of radiusLevels) {
      const donorsResult = await pool.query(
        `SELECT *
         FROM (
            SELECT
                d.donor_id,
                u.full_name,
                u.phone,
                u.email,
                d.blood_group,
                d.city,
                d.latitude,
                d.longitude,
                d.last_donation_date,
                d.alcohol_consumed_recently,

                (
                  6371 * acos(
                    LEAST(
                      1,
                      GREATEST(
                        -1,
                        cos(radians($1))
                        * cos(radians(d.latitude))
                        * cos(
                            radians(d.longitude)
                            - radians($2)
                          )
                        + sin(radians($1))
                        * sin(radians(d.latitude))
                      )
                    )
                  )
                ) AS distance_km

            FROM donors d

            JOIN users u
              ON d.user_id = u.user_id

            WHERE d.blood_group = ANY($3::text[])
              AND d.available_for_requests = true
              AND d.eligibility_status = true
              AND d.latitude IS NOT NULL
              AND d.longitude IS NOT NULL
         ) AS nearby

         WHERE distance_km <= $4

         ORDER BY
           (blood_group = $5) DESC,
           (
             100
             - (distance_km * 5)
             + CASE
                 WHEN alcohol_consumed_recently = true
                 THEN -20
                 ELSE 20
               END
           ) DESC,
           distance_km ASC
         LIMIT 100`,
        [
          request.latitude,
          request.longitude,
          compatibleGroups(request.blood_group),
          radiusKm,
          request.blood_group,
        ],
      );

      // If donors found, stop searching
      if (donorsResult.rowCount > 0) {
        const donorsWithPriority = donorsResult.rows.map((donor) => ({
          ...donor,
          priority_score:
            100 -
            donor.distance_km * 5 +
            (donor.alcohol_consumed_recently ? -20 : 20),
        }));

        donorsWithPriority.sort(byDonorPriority(request.blood_group));

        await createDonorMatches(requestId, donorsWithPriority, radiusKm);

        console.log(
          `Eligible donors found within ${radiusKm} KM for request ID:`,
          requestId,
        );

        return res.status(200).json({
          success: true,
          request_id: requestId,
          radius_km: radiusKm,
          count: donorsWithPriority.length,
          donors: donorsWithPriority,
        });
      }
    }

    console.log("No eligible donors found within 20 KM");

    return res.status(200).json({
      success: true,
      request_id: requestId,
      radius_km: 20,
      count: 0,
      donors: [],
      message: "No eligible donors found within 20 km.",
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Internal Server Error.",
    });
  }
};
const createDonorMatches = async (requestId, donors, radiusKm) => {
  try {
    for (const donor of donors) {
      await pool.query(
        `INSERT INTO blood_request_matches
          (request_id, donor_id, radius_km, priority_score)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (request_id, donor_id)
         DO NOTHING`,
        [requestId, donor.donor_id, radiusKm, donor.priority_score],
      );
    }
  } catch (error) {
    console.error("Error creating donor matches:", error);
    throw error;
  }
};
module.exports = {
  createDonorMatches,
  getOpenBloodRequests,
  createBloodRequest,
  getAllBloodRequests,
  getMyBloodRequests,
  getBloodRequestById,
  respondToBloodRequest,
  getBloodRequestResponses,
  bloodAccepted,
  completeBloodRequest,
  donationHistory,
  hospitalDonationHistory,
  findDonorsProgressively,
  nearbyDonors,
  cancelBloodRequest,
};
