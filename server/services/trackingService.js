/**
 * Live journey tracking service.
 * Donor posts coordinates (REST or WS) → server persists the position,
 * computes remaining Haversine distance / progress / ETA, broadcasts to the
 * request room, and declares arrival when remaining distance drops below
 * ~150 m or the donor confirms explicitly.
 */
const pool = require("../config/db");
const ws = require("./websocketService");

const URBAN_SPEED_KMH = 22;        // mirrors the client's geo.js default
const ARRIVAL_THRESHOLD_KM = 0.15;

const haversineKm = (lat1, lng1, lat2, lng2) => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

async function getSelectedDonorId(requestId) {
  const res = await pool.query(
    `SELECT r.donor_id FROM blood_request_responses r
     WHERE r.request_id = $1 AND r.status = 'SELECTED_BY_HOSPITAL' LIMIT 1`,
    [requestId],
  );
  return res.rowCount ? res.rows[0].donor_id : null;
}

/** Start (or resume) the journey for a matched request. Donor-only. */
async function startJourney({ userId, requestId, lat, lng }) {
  const donorRes = await pool.query("SELECT donor_id FROM donors WHERE user_id=$1", [userId]);
  if (donorRes.rowCount === 0) { const e = new Error("Donor profile not found"); e.status = 404; throw e; }
  const donorId = donorRes.rows[0].donor_id;

  const selected = await getSelectedDonorId(requestId);
  if (selected !== donorId) {
    const e = new Error("You are not the selected donor for this request"); e.status = 403; throw e;
  }

  const reqRes = await pool.query(
    `SELECT br.request_id, br.status, h.latitude AS h_lat, h.longitude AS h_lng, h.hospital_name
     FROM blood_requests br JOIN hospitals h ON h.hospital_id = br.hospital_id
     WHERE br.request_id = $1`,
    [requestId],
  );
  if (reqRes.rowCount === 0) { const e = new Error("Request not found"); e.status = 404; throw e; }
  const request = reqRes.rows[0];
  if (request.status !== "MATCHED" && request.status !== "COMPLETED") {
    const e = new Error("Request is not in the tracked phase"); e.status = 400; throw e;
  }
  if (request.h_lat == null) { const e = new Error("Hospital location missing"); e.status = 400; throw e; }

  const existing = await pool.query("SELECT * FROM donation_journeys WHERE request_id=$1", [requestId]);
  if (existing.rowCount > 0 && existing.rows[0].status !== "CANCELLED") {
    const j = existing.rows[0];
    if (lat != null && j.status === "SHARING") {
      await postPosition({ journey: j, lat, lng, donorId });
      return getJourney(j.journey_id);
    }
    return getJourney(j.journey_id);
  }

  const startLat = lat ?? null;
  const startLng = lng ?? null;
  const startDistance = startLat != null ? haversineKm(startLat, startLng, request.h_lat, request.h_lng) : null;

  const created = await pool.query(
    `INSERT INTO donation_journeys
       (request_id, response_id, donor_id, hospital_id, start_lat, start_lng, last_lat, last_lng, start_distance_km, last_distance_km)
     VALUES ($1,$2,$3,$4,$5,$6,$5,$6,$7,$7)
     RETURNING *`,
    [
      requestId,
      (await pool.query("SELECT response_id FROM blood_request_responses WHERE request_id=$1 AND donor_id=$2 AND status='SELECTED_BY_HOSPITAL'", [requestId, donorId])).rows[0]?.response_id ?? null,
      donorId,
      (await pool.query("SELECT hospital_id FROM blood_requests WHERE request_id=$1", [requestId])).rows[0].hospital_id,
      startLat, startLng, startDistance,
    ],
  );

  const journey = created.rows[0];
  if (startLat != null) {
    await pool.query(
      `INSERT INTO journey_positions (journey_id, latitude, longitude, distance_km) VALUES ($1,$2,$3,$4)`,
      [journey.journey_id, startLat, startLng, startDistance],
    );
  }
  broadcastJourney(journey.journey_id);
  return getJourney(journey.journey_id);
}

/** Record a position fix and broadcast progress. */
async function postPosition({ journey, lat, lng, accuracyM = null, speedKmh = null, donorId = null }) {
  if (journey.status !== "SHARING") {
    return getJourney(journey.journey_id);
  }
  const hRes = await pool.query(
    `SELECT h.latitude, h.longitude FROM hospitals h
     JOIN blood_requests br ON br.hospital_id = h.hospital_id
     JOIN donation_journeys j ON j.request_id = br.request_id
     WHERE j.journey_id = $1`,
    [journey.journey_id],
  );
  const hospital = hRes.rows[0];
  const remaining = haversineKm(lat, lng, hospital.latitude, hospital.longitude);

  await pool.query(
    `INSERT INTO journey_positions (journey_id, latitude, longitude, accuracy_m, speed_kmh, distance_km)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [journey.journey_id, lat, lng, accuracyM, speedKmh, remaining],
  );

  const arrived = remaining <= ARRIVAL_THRESHOLD_KM;
  await pool.query(
    `UPDATE donation_journeys
       SET last_lat=$2, last_lng=$3, last_distance_km=$4,
           status = CASE WHEN $5 THEN 'ARRIVED' ELSE status END,
           arrived_at = CASE WHEN $5 THEN NOW() ELSE arrived_at END
     WHERE journey_id=$1`,
    [journey.journey_id, lat, lng, remaining, arrived],
  );

  const updated = await getJourney(journey.journey_id);
  ws.publish(`request:${journey.request_id}`, {
    type: "position",
    journeyId: journey.journey_id,
    lat, lng,
    distanceKm: round3(remaining),
    progress: updated.progress,
    etaMinutes: updated.eta_minutes,
    status: updated.journey.status,
    recordedAt: new Date().toISOString(),
  });
  if (arrived) {
    ws.publish(`request:${journey.request_id}`, { type: "journey", journey: updated.journey });
  }
  return updated;
}

async function postPositionByDonor({ userId, requestId, lat, lng, accuracyM, speedKmh }) {
  const donorRes = await pool.query("SELECT donor_id FROM donors WHERE user_id=$1", [userId]);
  if (donorRes.rowCount === 0) { const e = new Error("Donor profile not found"); e.status = 404; throw e; }
  const donorId = donorRes.rows[0].donor_id;

  const jRes = await pool.query("SELECT * FROM donation_journeys WHERE request_id=$1", [requestId]);
  if (jRes.rowCount === 0) {
    // auto-start on first position post
    return startJourney({ userId, requestId, lat, lng });
  }
  const journey = jRes.rows[0];
  if (journey.donor_id !== donorId) { const e = new Error("Not your journey"); e.status = 403; throw e; }
  if (!journey.sharing_enabled) { const e = new Error("Location sharing is paused"); e.status = 400; throw e; }
  return postPosition({ journey, lat, lng, accuracyM, speedKmh, donorId });
}

/** Journey view for hospital / donor / admin. */
async function getJourney(journeyId) {
  const jRes = await pool.query("SELECT * FROM donation_journeys WHERE journey_id=$1", [journeyId]);
  if (jRes.rowCount === 0) { const e = new Error("Journey not found"); e.status = 404; throw e; }
  const journey = jRes.rows[0];
  return decorate(journey);
}

async function getJourneyByRequest(requestId, requester) {
  const jRes = await pool.query("SELECT * FROM donation_journeys WHERE request_id=$1", [requestId]);
  if (jRes.rowCount === 0) return null;
  const journey = jRes.rows[0];

  // access: selected donor, owning hospital, admin
  if (requester.role === "DONOR") {
    const d = await pool.query("SELECT donor_id FROM donors WHERE user_id=$1", [requester.user_id]);
    if (d.rowCount === 0 || d.rows[0].donor_id !== journey.donor_id) {
      const e = new Error("Not authorized for this journey"); e.status = 403; throw e;
    }
  } else if (requester.role === "HOSPITAL") {
    const h = await pool.query("SELECT hospital_id FROM hospitals WHERE user_id=$1", [requester.user_id]);
    if (h.rowCount === 0 || h.rows[0].hospital_id !== journey.hospital_id) {
      const e = new Error("Not authorized for this journey"); e.status = 403; throw e;
    }
  } else if (requester.role !== "ADMIN") {
    const e = new Error("Not authorized for this journey"); e.status = 403; throw e;
  }
  return decorate(journey);
}

async function decorate(journey) {
  const positions = await pool.query(
    `SELECT latitude, longitude, accuracy_m, speed_kmh, distance_km, recorded_at
     FROM journey_positions WHERE journey_id=$1 ORDER BY recorded_at DESC LIMIT 30`,
    [journey.journey_id],
  );

  const startD = journey.start_distance_km != null ? Number(journey.start_distance_km) : null;
  const lastD = journey.last_distance_km != null ? Number(journey.last_distance_km) : null;
  let progress = 0;
  if (journey.status === "ARRIVED" || journey.status === "COMPLETED") progress = 1;
  else if (startD && lastD != null) progress = Math.min(1, Math.max(0, 1 - lastD / startD));

  const etaMinutes =
    journey.status === "SHARING" && lastD != null
      ? Math.max(1, Math.round((lastD / URBAN_SPEED_KMH) * 60))
      : 0;

  // hospital + donor info for the UI
  const info = await pool.query(
    `SELECT u.full_name AS donor_name, d.blood_group, br.blood_group AS request_group,
            h.hospital_name, br.city
     FROM donation_journeys j
     JOIN donors d ON d.donor_id = j.donor_id
     JOIN users u ON u.user_id = d.user_id
     JOIN blood_requests br ON br.request_id = j.request_id
     JOIN hospitals h ON h.hospital_id = j.hospital_id
     WHERE j.journey_id = $1`,
    [journey.journey_id],
  );

  return {
    journey: {
      ...journey,
      start_distance_km: startD,
      last_distance_km: lastD,
    },
    donor_name: info.rows[0]?.donor_name || null,
    blood_group: info.rows[0]?.request_group || info.rows[0]?.blood_group || null,
    hospital_name: info.rows[0]?.hospital_name || null,
    city: info.rows[0]?.city || null,
    progress: Math.round(progress * 1000) / 1000,
    eta_minutes: etaMinutes,
    positions: positions.rows.reverse(),
  };
}

function round3(n) { return Math.round(n * 1000) / 1000; }

/** Donor pause/resume + explicit arrival confirmation. */
async function setSharing({ userId, requestId, enabled }) {
  const d = await pool.query("SELECT donor_id FROM donors WHERE user_id=$1", [userId]);
  if (d.rowCount === 0) { const e = new Error("Donor profile not found"); e.status = 404; throw e; }
  const j = await pool.query("SELECT * FROM donation_journeys WHERE request_id=$1", [requestId]);
  if (j.rowCount === 0) { const e = new Error("No active journey"); e.status = 404; throw e; }
  if (j.rows[0].donor_id !== d.rows[0].donor_id) { const e = new Error("Not your journey"); e.status = 403; throw e; }
  await pool.query("UPDATE donation_journeys SET sharing_enabled=$2 WHERE journey_id=$1", [j.rows[0].journey_id, enabled]);
  broadcastJourney(j.rows[0].journey_id);
  return getJourney(j.rows[0].journey_id);
}

async function confirmArrival({ userId, role, requestId }) {
  const j = await pool.query("SELECT * FROM donation_journeys WHERE request_id=$1", [requestId]);
  if (j.rowCount === 0) { const e = new Error("No active journey"); e.status = 404; throw e; }
  const journey = j.rows[0];

  if (role === "DONOR") {
    const d = await pool.query("SELECT donor_id FROM donors WHERE user_id=$1", [userId]);
    if (d.rowCount === 0 || d.rows[0].donor_id !== journey.donor_id) {
      const e = new Error("Not your journey"); e.status = 403; throw e;
    }
  } else if (role === "HOSPITAL") {
    const h = await pool.query("SELECT hospital_id FROM hospitals WHERE user_id=$1", [userId]);
    if (h.rowCount === 0 || h.rows[0].hospital_id !== journey.hospital_id) {
      const e = new Error("Not your hospital's journey"); e.status = 403; throw e;
    }
  } else if (role !== "ADMIN") {
    const e = new Error("Not authorized"); e.status = 403; throw e;
  }

  await pool.query(
    `UPDATE donation_journeys SET status='ARRIVED', arrived_at=NOW(), sharing_enabled=FALSE,
       last_distance_km = COALESCE(last_distance_km, 0)
     WHERE journey_id=$1`,
    [journey.journey_id],
  );
  const updated = await getJourney(journey.journey_id);
  ws.publish(`request:${journey.request_id}`, { type: "journey", journey: updated.journey });
  return updated;
}

async function broadcastJourney(journeyId) {
  const j = await pool.query("SELECT request_id FROM donation_journeys WHERE journey_id=$1", [journeyId]);
  if (j.rowCount > 0) {
    ws.publish(`request:${j.rows[0].request_id}`, { type: "journey", journeyId });
  }
}

module.exports = {
  startJourney,
  postPositionByDonor,
  getJourneyByRequest,
  getJourney,
  setSharing,
  confirmArrival,
  URBAN_SPEED_KMH,
};
