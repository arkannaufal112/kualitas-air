
const express = require("express");

const router = express.Router();

const {
    devicePreAuthLimiter,
    deviceLimiter
} = require("../middleware/rate-limit.middleware");

const {
    getSensorForecast,
    classifySample,
    getWaterClasses,
    receiveSensorData,
    receiveHeartbeat,
    getSensorThresholds,
    getLatestSensorReading,
    getSensorHistory
} = require("../controllers/sensor.controller");

const authenticateDevice = require("../middleware/device-auth.middleware");
const {
    authenticateToken
} = require("../middleware/auth.middleware");

// Pemeriksaan status modul sensor (publik)
router.get("/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Sensor API siap digunakan"
    });
});

// Menerima data sensor (autentikasi perangkat)
router.post(
    "/data",
    devicePreAuthLimiter,
    authenticateDevice,
    deviceLimiter,
    receiveSensorData
);

// Heartbeat ESP32: menandai perangkat ONLINE (autentikasi perangkat yang sama)
router.post(
    "/heartbeat",
    devicePreAuthLimiter,
    authenticateDevice,
    deviceLimiter,
    receiveHeartbeat
);

// Uji sampel langsung: kelas air terdeteksi seketika (tidak disimpan)
router.post("/classify", authenticateToken, classifySample);

// Prakiraan tren + proyeksi kelas (ML tahap 3)
router.get("/forecast", authenticateToken, getSensorForecast);

// Definisi kelas dan batas parameter
router.get("/classes", authenticateToken, getWaterClasses);

// Semua endpoint pembacaan data memerlukan JWT pengguna
router.get("/thresholds", authenticateToken, getSensorThresholds);
router.get("/latest", authenticateToken, getLatestSensorReading);
router.get("/history", authenticateToken, getSensorHistory);

module.exports = router;
