# Panduan: Kelas Air, Machine Learning, dan ESP32

## 1. Pemasangan
Database memakai **Supabase (PostgreSQL)** dan hosting **Vercel**. Langkah lengkap, berurutan,
ada di **`docs/DEPLOY_VERCEL_SUPABASE.md`**. Ringkasnya:
1. Jalankan `database/supabase_schema.sql` di SQL Editor Supabase.
2. Salin `.env.example` -> `.env`, isi `DATABASE_URL` (Transaction pooler) dan `JWT_SECRET` baru.
3. `npm install`, `npm run db:check`, `node backend/scripts/create-admin.js`, `npm test`.
4. Buat API key perangkat (lihat bagian 2), lalu deploy ke Vercel.

Data lama dari MySQL/MariaDB tidak dimigrasikan otomatis (proyek ini dimulai dengan database kosong).
Jalankan `node backend/scripts/backfill-water-class.js` hanya bila kamu mengimpor data lama.

## 2. Menyambungkan ESP32
1. Perangkat `ESP32-01` sudah dibuat oleh `supabase_schema.sql`. Buat API key-nya (tampil **sekali**, catat):
   `node backend/scripts/register-device-key.js ESP32-01`
   Perangkat lain: `INSERT INTO devices (device_code, device_name, location) VALUES (...);` di SQL Editor, lalu skrip yang sama.
2. Buka `firmware/water_quality_esp32/`, salin `secrets.h.example` -> `secrets.h`, isi WiFi, alamat server (Vercel: `xxx.vercel.app` port 443 + `USE_HTTPS 1`; lokal: IP komputer port 3000, bukan localhost), kode & API key.
3. Pasang sensor di pin **ADC1** (GPIO 32–39); ADC2 tidak berfungsi saat WiFi aktif. Keluaran kekeruhan 0–4,5 V wajib dibagi ke ≤3,3 V.
4. Kalibrasi: set `CALIBRATION_MODE 1`, unggah, baca mV di Serial Monitor (buffer pH 7 & pH 4), isi `config.h`, lalu `CALIBRATION_MODE 0`.
5. Unggah firmware. Respons server memuat kelas air; LED berkedip sejumlah kelas.

Payload yang dikirim (header `X-API-Key`):
```json
{ "device_code": "ESP32-01", "ph": 7.2, "temperature": 28.4, "turbidity": 3.5, "air_temperature": 28.0 }
```
`air_temperature` opsional.

## 3. Alur machine learning

Model Random Forest yang aktif sudah disiapkan dari hasil penelitian eksternal dan dibundel langsung ke backend.

| Komponen | Cara kerja |
|---|---|
| Deteksi anomali | Menganalisis lonjakan, nilai macet, dan galat sensor |
| Prakiraan tren | Menggunakan Holt berdasarkan riwayat pembacaan |
| Random Forest | Memprediksi `quality_label` berdasarkan pH dan turbidity |

Detail model Random Forest:
- 300 pohon keputusan.
- Fitur input: `ph` dan `turbidity_ntu`.
- Output: `0` = Perlu pemeriksaan; `1` = Memenuhi parameter terukur.
- Data latih: 416 baris; data uji: 106 baris.
- Model disimpan di `backend/ml/random_forest_model.json` dan dieksekusi langsung oleh Node.js.
- Endpoint status: `GET /api/ml/status`.
- Endpoint pelatihan ulang model lama dinonaktifkan agar model penelitian tidak tertimpa.

Suhu dan parameter lain tetap dapat digunakan oleh fitur monitoring/klasifikasi berbasis aturan, tetapi bukan input Random Forest ini.

## 4. Keterbatasan yang harus diketahui
- Sensor hanya mengukur pH, suhu, dan kekeruhan. Bakteri, logam berat, BOD/COD, DO **tidak** terdeteksi; kelas resmi butuh uji lab.
- Batas kekeruhan (NTU) per kelas adalah **asumsi teknis**; kalibrasi dengan lab.
- Label target model mengikuti aturan parameter terukur pada dataset, bukan hasil uji laboratorium independen.
- Firmware belum diuji pada perangkat keras asli; backend belum diuji pada Supabase/Vercel sungguhan (gunakan `npm run db:check`).

## Menghapus parameter TDS

Versi proyek ini hanya memakai pH, suhu air (DS18B20), dan kekeruhan. Random Forest tetap memakai dua fitur: pH dan turbidity. Untuk database Supabase yang sudah ada, jalankan `database/migration_remove_tds.sql` satu kali melalui SQL Editor sebelum mengirim data dari ESP32.
