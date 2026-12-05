// Shared demo datasets for the Blood Bank portal.
// These power the dashboard widgets and the dedicated screens until the
// blood bank backend endpoints (see client/INTEGRATION.md) are implemented.
// When real endpoints land, swap these imports for API calls.

export const STOCK_THRESHOLDS = {
  CRITICAL: 50, // units — at/below this is critical
  LOW: 100, // units — at/below this is low
};

// Blood inquiries from hospitals (demo).
export const DEMO_INQUIRIES = [
  { id: "q-1", hospital: "City Care Hospital", group: "O+", units: 3, urgency: "CRITICAL", message: "Road accident cases in ER — need O+ tonight.", at: new Date(Date.now() - 40 * 60000).toISOString(), status: "PENDING", contact: "+91 98480 11221" },
  { id: "q-2", hospital: "Apollo Heart Institute", group: "A-", units: 2, urgency: "HIGH", message: "Cardiac surgery scheduled tomorrow morning.", at: new Date(Date.now() - 3 * 3600e3).toISOString(), status: "PENDING", contact: "+91 98480 44320" },
  { id: "q-3", hospital: "Sunshine Multispeciality", group: "B+", units: 1, urgency: "MEDIUM", message: "Thalassemia patient routine transfusion.", at: new Date(Date.now() - 8 * 3600e3).toISOString(), status: "RESPONDED", contact: "+91 97000 55110" },
  { id: "q-4", hospital: "Regional Trauma Centre", group: "AB+", units: 4, urgency: "CRITICAL", message: "Mass casualty drill turned real — urgent.", at: new Date(Date.now() - 26 * 3600e3).toISOString(), status: "RESPONDED", contact: "+91 90000 78310" },
  { id: "q-5", hospital: "Hope Children's Hospital", group: "O-", units: 1, urgency: "LOW", message: "Pediatric case next week, checking availability.", at: new Date(Date.now() - 2 * 86400e3).toISOString(), status: "PENDING", contact: "+91 99890 10045" },
];

// Expiring unit batches (demo) — day offsets keep the table evergreen.
const DAY = 86400e3;
export const DEMO_BATCHES = [
  { id: "u-1001", group: "O+", component: "Whole Blood", collectedAt: Date.now() - 29 * DAY, expiresAt: Date.now() + 1 * DAY },
  { id: "u-1002", group: "A+", component: "Packed Cells", collectedAt: Date.now() - 31 * DAY, expiresAt: Date.now() + 3 * DAY },
  { id: "u-1003", group: "B+", component: "Platelets", collectedAt: Date.now() - 3 * DAY, expiresAt: Date.now() + 2 * DAY },
  { id: "u-1004", group: "O-", component: "Whole Blood", collectedAt: Date.now() - 20 * DAY, expiresAt: Date.now() + 12 * DAY },
  { id: "u-1005", group: "AB+", component: "Plasma", collectedAt: Date.now() - 200 * DAY, expiresAt: Date.now() + 150 * DAY },
  { id: "u-1006", group: "A-", component: "Packed Cells", collectedAt: Date.now() - 33 * DAY, expiresAt: Date.now() + 1 * DAY },
  { id: "u-1007", group: "B-", component: "Platelets", collectedAt: Date.now() - 2 * DAY, expiresAt: Date.now() + 3 * DAY },
  { id: "u-1008", group: "O+", component: "Packed Cells", collectedAt: Date.now() - 34 * DAY, expiresAt: Date.now() + 6 * 3600e3 },
];

// Units expiring within the next 3 days.
export function countExpiringSoon(batches = DEMO_BATCHES) {
  return batches.filter((b) => b.expiresAt - Date.now() <= 3 * DAY).length;
}

// Units expiring within the next 7 days but after 3.
export function countExpiringThisWeek(batches = DEMO_BATCHES) {
  const left = (b) => b.expiresAt - Date.now();
  return batches.filter((b) => left(b) > 3 * DAY && left(b) <= 7 * DAY).length;
}
