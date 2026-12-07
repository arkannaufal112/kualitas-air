// Titik masuk Vercel (serverless): seluruh API Express berjalan sebagai satu fungsi.
// Socket.IO TIDAK dipakai di sini (serverless tidak menahan koneksi terbuka);
// dashboard memakai polling. Untuk server biasa/VPS tetap pakai `npm start`.
module.exports = require("../backend/app");
