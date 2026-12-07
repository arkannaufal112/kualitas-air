const express = require("express");
const router = express.Router();

const {
    getConnectionStatus,
    getDevices,
    getDeviceDetail,
    changeDeviceStatus,
} = require("../controllers/device.controller");

const {
    authenticateToken,
    authorizeAdmin,
} = require("../middleware/auth.middleware");

// Semua endpoint perangkat wajib menggunakan token login
router.use(authenticateToken);

// Admin dan operator boleh melihat daftar perangkat
router.get("/", getDevices);

// Status online/offline ringan untuk polling dashboard (HARUS sebelum "/:id")
router.get("/status", getConnectionStatus);

// Admin dan operator boleh melihat detail perangkat
router.get("/:id", getDeviceDetail);

// Hanya admin yang boleh mengubah status perangkat
router.patch("/:id/status", authorizeAdmin, changeDeviceStatus);

module.exports = router;