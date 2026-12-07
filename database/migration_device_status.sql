-- =====================================================================
-- MIGRASI: status koneksi perangkat (online/offline realtime)
-- Jalankan SEKALI di Supabase -> SQL Editor. Aman dijalankan ulang.
-- =====================================================================
ALTER TABLE devices ADD COLUMN IF NOT EXISTS last_rssi     SMALLINT;      -- kekuatan sinyal WiFi (dBm)
ALTER TABLE devices ADD COLUMN IF NOT EXISTS last_uptime_s INTEGER;       -- lama ESP32 menyala sejak boot (detik)
ALTER TABLE devices ADD COLUMN IF NOT EXISTS last_fault    VARCHAR(200);  -- gangguan sensor terakhir (NULL = normal)
