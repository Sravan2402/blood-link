-- Camp approval flow: newly created camps start as PENDING and are hidden
-- from public browse + donor registration until an admin approves them
-- (PENDING -> SCHEDULED) or rejects them (PENDING -> CANCELLED).
-- Existing camps keep their current status (grandfathered).
ALTER TABLE camps DROP CONSTRAINT IF EXISTS camps_status_check;
ALTER TABLE camps ADD CONSTRAINT camps_status_check
  CHECK (status IN ('PENDING','SCHEDULED','ONGOING','COMPLETED','CANCELLED'));
