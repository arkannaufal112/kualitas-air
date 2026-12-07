-- Jalankan satu kali di Supabase SQL Editor untuk instalasi yang sudah berjalan.
-- Menghapus TDS dari data monitoring, sampel lab, dan daftar threshold.
BEGIN;

ALTER TABLE water_readings DROP COLUMN IF EXISTS tds;
ALTER TABLE lab_samples DROP COLUMN IF EXISTS tds;
DELETE FROM thresholds WHERE parameter = 'tds';

ALTER TABLE thresholds DROP CONSTRAINT IF EXISTS thresholds_parameter_check;
ALTER TABLE thresholds
    ADD CONSTRAINT thresholds_parameter_check
    CHECK (parameter IN ('ph', 'temperature', 'turbidity'));

COMMIT;
