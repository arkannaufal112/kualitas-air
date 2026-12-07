# Status ESP32 Online / Offline di website

**Cara kerja**
1. ESP32 menyala -> langsung kirim `POST /api/sensors/heartbeat` -> website ONLINE.
2. Selama menyala: heartbeat tiap 5 dtk + data sensor tiap 10 dtk.
3. ESP32 mati / WiFi putus -> heartbeat berhenti -> setelah > 20 dtk website menampilkan OFFLINE
   (kartu sensor diredupkan, tampil "terakhir aktif X dtk lalu").
4. Sensor rusak tetapi ESP32 hidup -> tetap ONLINE, dengan peringatan sensor mana yang gangguan.

**Catatan:** listrik yang tiba-tiba putus tidak bisa "mengabari" server; OFFLINE terdeteksi dari
heartbeat yang berhenti (maksimal ~20 dtk). Ubah `DEVICE_ONLINE_TIMEOUT_S` (env Vercel) untuk
mempercepat/memperlambat (jangan di bawah 3x interval heartbeat).

**Langkah deploy**
1. Supabase -> SQL Editor -> jalankan `database/migration_device_status.sql`.
2. Vercel: push project ini, redeploy. (Env tidak wajib berubah.)
3. Daftarkan ulang API key: `node backend/scripts/register-device-key.js ESP32-01`, salin ke sketch.
4. Upload sketch `.ino` ke ESP32.
