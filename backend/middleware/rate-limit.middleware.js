const rateLimit = require("express-rate-limit");
const { ipKeyGenerator } = require("express-rate-limit");

// Pembatasan umum untuk seluruh API
// Jalur kirim data ESP32 DIKECUALIKAN dari limiter umum ini: perangkat yang
// mengirim tiap beberapa detik akan menghabiskan kuota 100 req/15 menit dan
// diblokir (HTTP 429). Jalur tersebut dilindungi limiter khusus di bawah.
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 900,
    skip: (req) =>
        req.method === "POST" &&
        (req.path === "/api/sensors/data" ||
            req.path === "/api/sensors/heartbeat"),
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Terlalu banyak permintaan. Silakan coba lagi nanti.",
    },
});

// Pembatasan khusus endpoint login
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Terlalu banyak percobaan login. Silakan coba lagi dalam 15 menit.",
    },
});

// Sebelum autentikasi: per IP, mencegah banjir request (setiap request valid
// memicu bcrypt.compare yang mahal di CPU).
const devicePreAuthLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    keyGenerator: (req) => ipKeyGenerator(req.ip),
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Terlalu banyak permintaan dari alamat ini.",
    },
});

// Setelah autentikasi: per perangkat, maksimal 30 pengiriman/menit
// (data + heartbeat dihitung bersama; firmware: heartbeat 5 dtk + data 10 dtk = ~18/menit).
const deviceLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    keyGenerator: (req) =>
        req.device?.device_code || ipKeyGenerator(req.ip),
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Pengiriman data terlalu sering. Perpanjang interval kirim.",
    },
});

module.exports = {
    apiLimiter,
    loginLimiter,
    devicePreAuthLimiter,
    deviceLimiter,
};