# Deploy: Supabase (database) + Vercel (web & API)

Semua dalam satu proyek Vercel: folder `frontend/` jadi situs statis, `api/index.js`
menjalankan API Express sebagai fungsi serverless, database di Supabase (PostgreSQL).

## Yang berbeda dari mode server biasa
| Hal | Mode lokal (`npm start`) | Vercel |
|---|---|---|
| Realtime | Socket.IO (aktif) | **Polling status tiap 5 dtk** (Socket.IO tidak bisa di serverless) |
| Model ML | file JSON di `backend/ml/` | file JSON yang dibundel bersama fungsi API |
| ESP32 | HTTP `http://IP:3000` | **HTTPS port 443** |
| Rate limit | per proses | per instance (kurang efektif; andalkan API key) |

## 1. Supabase
1. supabase.com -> New project. Catat **password database** (tidak bisa dilihat lagi, hanya bisa direset). Pilih region terdekat (mis. Singapore).
2. **SQL Editor -> New query**, tempel seluruh isi `database/supabase_schema.sql` -> **Run**.
   Proyek yang SUDAH berjalan: cukup jalankan `database/migration_device_status.sql` (menambah kolom status ESP32).
3. Ambil connection string: tombol **Connect** (atau Project Settings -> Database) -> pilih **Transaction pooler** (port **6543**). Format:
   `postgresql://postgres.xxxx:[PASSWORD]@aws-0-xx.pooler.supabase.com:6543/postgres`
   Wajib pooler: koneksi langsung (5432) cepat menghabiskan batas koneksi bila dipakai fungsi serverless.
4. Password dengan karakter khusus (`@ : / # ?`) harus di-URL-encode di string itu.

## 2. Siapkan & uji dari komputermu (sebelum deploy)
```bash
npm install
cp .env.example .env          # isi DATABASE_URL dan JWT_SECRET (buat baru!)
npm run db:check              # harus ✔ semua kecuali admin/API key (belum dibuat)
node backend/scripts/create-admin.js
node backend/scripts/register-device-key.js ESP32-01    # catat API key (tampil sekali)
npm test
```
Coba lokal: `npm start`, lalu buka `frontend/login.html` lewat server statis (mis. Live Server, port 5500).

## 3. Vercel
1. Dorong proyek ke GitHub (`.env` sudah di `.gitignore`; **jangan pernah commit**).
2. vercel.com -> Add New -> Project -> impor repositori. Framework Preset: **Other**. Biarkan Build Command kosong (`vercel.json` sudah mengatur `outputDirectory: frontend`).
3. **Environment Variables:** `DATABASE_URL`, `JWT_SECRET`, `AIR_TEMP_REFERENCE` (opsional).
4. Deploy. Buka `https://NAMA-PROYEK.vercel.app/login.html`.

Uji API dari terminal:
```bash
curl -X POST https://NAMA-PROYEK.vercel.app/api/sensors/data \
  -H "Content-Type: application/json" -H "X-API-Key: API_KEY_PERANGKAT" \
  -d '{"device_code":"ESP32-01","ph":7.2,"temperature":28.4,"turbidity":3.5}'
```
Respons 201 berisi `data.water_class`.

## 4. ESP32
Buka `firmware/water_quality_esp32/water_quality_esp32.ino` di Arduino IDE dan isi bagian "PENGATURAN YANG WAJIB DIISI" (WiFi, `SERVER_HOST`, `DEVICE_CODE`, `DEVICE_API_KEY`, `USE_HTTPS 1`).
ESP32 mengirim heartbeat tiap 5 dtk; website menandai OFFLINE bila tidak ada kabar > 20 dtk (`DEVICE_ONLINE_TIMEOUT_S`).
Permintaan pertama setelah lama idle bisa lambat beberapa detik (cold start); timeout sudah 15 dtk.
Firmware memakai `client.setInsecure()` (tanpa verifikasi sertifikat) agar mudah dicoba. Untuk produksi
ganti dengan `client.setCACert(...)` berisi sertifikat root CA situsmu.

## 5. Masalah umum
| Gejala | Penyebab |
|---|---|
| `db:check` gagal konek | Salah password / belum URL-encode / bukan pooler 6543 |
| 500 saat kirim data | Skema belum dijalankan (`npm run db:check` menunjukkan tabel yang hilang) |
| Dashboard kosong, 401 | JWT_SECRET di Vercel berbeda dengan saat login lama; login ulang |
| ESP32 HTTP -1 | Salah host/port, `USE_HTTPS` tidak sesuai, atau WiFi putus |
| Mengganti model ML | Perbarui `backend/ml/random_forest_model.json`, lalu deploy ulang |

## 6. Batasan yang perlu diketahui
- Paket gratis Vercel (Hobby) untuk penggunaan non-komersial dan punya kuota fungsi; polling dashboard
  dan kiriman ESP32 menghabiskan kuota. Periksa ketentuan & kuota terbaru di situs Vercel/Supabase.
- Proyek Supabase gratis dapat dijeda bila lama tidak aktif; periksa kebijakan terkini.
- Aplikasi ini belum diuji pada Vercel/Supabase sungguhan di lingkungan pengembangan ini; gunakan langkah `db:check` dan `curl` di atas untuk memverifikasi.
