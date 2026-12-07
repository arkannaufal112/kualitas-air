/**
 * Asal (origin) yang diizinkan, dari env CORS_ORIGIN (pisahkan dengan koma).
 * Contoh: CORS_ORIGIN=http://localhost:5500,http://192.168.1.20:5500
 * Jika kosong, semua asal diizinkan (nyaman untuk pengembangan; ISI di produksi).
 */
function allowedOrigins() {
    const raw = process.env.CORS_ORIGIN;

    if (!raw || !raw.trim()) {
        return true;
    }

    return raw.split(",").map((item) => item.trim()).filter(Boolean);
}

module.exports = { allowedOrigins };
