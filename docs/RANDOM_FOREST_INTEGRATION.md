# Integrasi Random Forest hasil penelitian

## Model yang digunakan
- File sumber: `random_forest.joblib` (scikit-learn).
- Format runtime: `backend/ml/random_forest_model.json`.
- Runtime inferensi: JavaScript/Node.js; tidak memerlukan Python saat backend berjalan.
- Versi model: `jakarta-rf-v1`.
- Algoritma: RandomForestClassifier, 300 estimator.
- Fitur: `ph`, `turbidity_ntu`.
- Target: `quality_label`.
  - `0`: Perlu pemeriksaan.
  - `1`: Memenuhi parameter terukur.

## Integrasi alur
ESP32 mengirim data sensor ke `POST /api/sensors/data`. Backend tetap memvalidasi dan menyimpan seluruh parameter sensor. Saat menyimpan pembacaan, Random Forest menerima pH dan turbidity, lalu menyimpan hasil ke kolom `ml_class` dan `ml_confidence` pada `water_readings`.

Kolom `water_class` dan `quality_status` tetap dihasilkan oleh sistem aturan yang sudah ada. Jangan menyamakan `ml_class` (0/1) dengan `water_class` (1-5).

## Dashboard
Dashboard menampilkan hasil Random Forest pada panel prediksi ML. Nilai `ml_confidence` adalah proporsi suara pohon dalam model, bukan probabilitas terkalibrasi atau jaminan kebenaran.

## Status model
`GET /api/ml/status` mengembalikan versi, fitur, jumlah pohon, jumlah sampel latih/uji, dan metrik evaluasi.

`POST /api/ml/train` dinonaktifkan agar model lama tidak menimpa model penelitian.

## Batas interpretasi
Label pada dataset Jakarta dibentuk dari aturan pH 6,5–8,5 dan turbidity di bawah 3 NTU. Karena itu, skor evaluasi 100% menunjukkan model mereplikasi label berbasis aturan pada pembagian data yang digunakan. Hasil tidak membuktikan keamanan air minum dan tidak menggantikan uji laboratorium.

## Menjalankan lokal
1. Isi `.env` berdasarkan `.env.example` dengan kredensial milik deployment yang benar.
2. Jalankan `npm install`.
3. Jalankan `npm test`.
4. Jalankan `npm start`.
5. Periksa `GET /api/health`, lalu login ke dashboard.
