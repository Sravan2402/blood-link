-- ============================================================
-- BloodLink 008 — Donation certificates + analytics views
-- ============================================================

CREATE TABLE IF NOT EXISTS donation_certificates (
  certificate_id SERIAL PRIMARY KEY,
  donation_id    INTEGER NOT NULL UNIQUE REFERENCES donation_history(donation_id) ON DELETE CASCADE,
  certificate_code VARCHAR(20) NOT NULL UNIQUE,
  issued_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Analytics views (plain SQL, no extensions — safe on Supabase/Neon).
CREATE OR REPLACE VIEW v_daily_donations AS
SELECT date_trunc('day', donated_at) AS day,
       COUNT(*)                      AS donations,
       COALESCE(SUM(units_donated),0) AS units
FROM donation_history
GROUP BY 1
ORDER BY 1 DESC;

CREATE OR REPLACE VIEW v_requests_by_city AS
SELECT city,
       COUNT(*)  AS total_requests,
       COUNT(*) FILTER (WHERE status = 'OPEN')       AS open_requests,
       COUNT(*) FILTER (WHERE status = 'MATCHED')    AS matched_requests,
       COUNT(*) FILTER (WHERE status = 'COMPLETED')  AS completed_requests,
       COUNT(*) FILTER (WHERE urgency = 'CRITICAL')  AS critical_requests
FROM blood_requests
GROUP BY city
ORDER BY total_requests DESC;

CREATE OR REPLACE VIEW v_stock_by_group AS
SELECT bank_id,
       blood_group,
       component,
       COALESCE(SUM(units) FILTER (WHERE status = 'AVAILABLE'), 0) AS available_units,
       COALESCE(SUM(units) FILTER (WHERE status = 'RESERVED'),  0) AS reserved_units
FROM inventory_units
GROUP BY bank_id, blood_group, component;

CREATE OR REPLACE VIEW v_camp_summary AS
SELECT c.camp_id, c.title, c.city, c.status, c.start_at, c.capacity, c.booked,
       (SELECT COUNT(*) FROM camp_registrations r WHERE r.camp_id = c.camp_id AND r.status = 'ATTENDED') AS attended,
       (SELECT COALESCE(SUM(col.units),0) FROM camp_collections col WHERE col.camp_id = c.camp_id) AS units_collected
FROM camps c;
