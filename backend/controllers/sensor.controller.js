const { emitSensorUpdate } = require("../config/socket");

const {
    validateSensorData
} = require("../services/quality.service");

const {
    classifyWaterClass,
    CLASS_DEFINITIONS,
    CLASS_LIMITS
} = require("../services/water-class.service");

const { recordHeartbeat } = require("../services/device.service");

const {
    saveSensorReading,
    getThresholds,
    getLatestReading,
    getReadingHistory,
    getForecast
} = require("../services/sensor.service");



// POST: Menerima data sensor

async function receiveSensorData(req, res, next) {
    try {
        // Pastikan body berupa objek JSON.
        if (
            req.body === null ||
            typeof req.body !== "object" ||
            Array.isArray(req.body)
        ) {
            return res.status(400).json({
                success: false,
                message: "Payload harus berupa objek JSON"
            });
        }

        // rssi & uptime_s dipakai untuk status online; tds & not_installed diabaikan
        // (sensor TDS sudah dihapus) agar tidak ditolak validasi.
        const {
            device_code,
            rssi,
            uptime_s,
            fault,
            tds,
            not_installed,
            ...sensorData
        } = req.body;

        // Validasi device_code.
        if (
            typeof device_code !== "string" ||
            device_code.trim() === ""
        ) {
            return res.status(400).json({
                success: false,
                message: "device_code wajib diisi"
            });
        }

        const normalizedDeviceCode = device_code.trim();

        if (
            normalizedDeviceCode.length > 50 ||
            !/^[A-Za-z0-9_-]+$/.test(normalizedDeviceCode)
        ) {
            return res.status(400).json({
                success: false,
                message: "device_code maksimal 50 karakter dan hanya boleh berisi huruf, angka, tanda hubung, atau underscore"
            });
        }

        // Validasi parameter sensor.
        const validation = validateSensorData(sensorData);

        if (!validation.valid) {
            return res.status(400).json({
                success: false,
                message: "Data sensor tidak valid",
                errors: validation.errors
            });
        }

        // Simpan data melalui service.
        const result = await saveSensorReading(
            normalizedDeviceCode,
            sensorData
        );

        // Perbarui info koneksi (last_seen, sinyal WiFi, uptime).
        await recordHeartbeat(req.device.id, {
            rssi: Number.isInteger(rssi) && rssi >= -127 && rssi <= 0 ? rssi : null,
            uptimeS: Number.isInteger(uptime_s) && uptime_s >= 0 ? uptime_s : null,
            fault: typeof fault === "string" && fault.trim() !== ""
                ? fault.slice(0, 200)
                : null
        });

        // Kirim pembaruan ke client Socket.IO.
        emitSensorUpdate(result);

        return res.status(201).json({
            success: true,
            message: "Data sensor berhasil disimpan",
            data: result
        });

    } catch (error) {
        if (error.message === "Perangkat tidak ditemukan") {
            return res.status(404).json({
                success: false,
                message: error.message
            });
        }

        if (error.message === "Perangkat sedang dinonaktifkan") {
            return res.status(403).json({
                success: false,
                message: error.message
            });
        }

        next(error);
    }
}


// POST: Heartbeat ESP32 ("aku menyala"), dikirim berkala walau sensor bermasalah.
// Perangkat sudah lolos authenticateDevice, jadi req.device pasti ada.
async function receiveHeartbeat(req, res, next) {
    try {
        const { rssi, uptime_s: uptimeS, fault } = req.body ?? {};
        const errors = [];

        if (rssi !== undefined && (!Number.isInteger(rssi) || rssi < -127 || rssi > 0)) {
            errors.push("rssi harus bilangan bulat antara -127 dan 0");
        }

        if (uptimeS !== undefined && (!Number.isInteger(uptimeS) || uptimeS < 0 || uptimeS > 2147483647)) {
            errors.push("uptime_s harus bilangan bulat >= 0");
        }

        if (fault !== undefined && fault !== null && (typeof fault !== "string" || fault.length > 200)) {
            errors.push("fault harus berupa teks maksimal 200 karakter");
        }

        if (errors.length > 0) {
            return res.status(400).json({
                success: false,
                message: "Data heartbeat tidak valid",
                errors
            });
        }

        await recordHeartbeat(req.device.id, {
            rssi: rssi ?? null,
            uptimeS: uptimeS ?? null,
            fault: fault ? fault : null
        });

        return res.status(200).json({
            success: true,
            message: "Heartbeat diterima",
            server_time: new Date().toISOString()
        });

    } catch (error) {
        next(error);
    }
}


// GET: Mengambil threshold sensor
async function getSensorThresholds(req, res, next) {
    try {
        const thresholds = await getThresholds();

        return res.status(200).json({
            success: true,
            data: thresholds
        });

    } catch (error) {
        next(error);
    }
}


// GET: Mengambil data sensor terbaru
async function getLatestSensorReading(req, res, next) {
    try {
        const reading = await getLatestReading();

        if (!reading) {
            return res.status(404).json({
                success: false,
                message: "Belum ada data sensor"
            });
        }

        return res.status(200).json({
            success: true,
            data: reading
        });

    } catch (error) {
        next(error);
    }
}

// GET: Mengambil riwayat data sensor
async function getSensorHistory(req, res, next) {
    try {
        const limit = Number(req.query.limit ?? 20);
        const page = Number(req.query.page ?? 1);

        if (
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 100 ||
            !Number.isInteger(page) ||
            page < 1
        ) {
            return res.status(400).json({
                success: false,
                message: "Parameter limit atau page tidak valid",
                details: {
                    limit: "Harus berupa angka 1 sampai 100",
                    page: "Harus berupa bilangan bulat minimal 1"
                }
            });
        }

        const offset = (page - 1) * limit;

        const readings = await getReadingHistory(limit, offset);

        return res.status(200).json({
            success: true,
            pagination: {
                page,
                limit,
                count: readings.length
            },
            data: readings
        });

    } catch (error) {
        next(error);
    }
}

// POST: Uji sampel langsung (tanpa menyimpan ke database)
// Dipakai saat pengujian/pengambilan sampel: kelas langsung terdeteksi.
async function classifySample(req, res, next) {
    try {
        if (
            req.body === null ||
            typeof req.body !== "object" ||
            Array.isArray(req.body)
        ) {
            return res.status(400).json({
                success: false,
                message: "Payload harus berupa objek JSON"
            });
        }

        const validation = validateSensorData(req.body);

        if (!validation.valid) {
            return res.status(400).json({
                success: false,
                message: "Data sensor tidak valid",
                errors: validation.errors
            });
        }

        const result = classifyWaterClass(req.body, {
            airTemperature: req.body.air_temperature
        });

        return res.status(200).json({
            success: true,
            saved: false,
            data: result
        });

    } catch (error) {
        next(error);
    }
}

// GET: Prakiraan tren (ML tahap 3)
async function getSensorForecast(req, res, next) {
    try {
        const parameter = String(req.query.parameter || "turbidity");
        const steps = Math.min(Math.max(parseInt(req.query.steps, 10) || 6, 1), 24);

        const data = await getForecast(parameter, steps);

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Belum ada data sensor"
            });
        }

        return res.status(200).json({ success: true, data });

    } catch (error) {
        if (error.statusCode === 400) {
            return res.status(400).json({ success: false, message: error.message });
        }

        next(error);
    }
}

// GET: Definisi kelas dan batas per parameter
async function getWaterClasses(req, res) {
    return res.status(200).json({
        success: true,
        data: {
            classes: Object.values(CLASS_DEFINITIONS),
            limits: CLASS_LIMITS
        }
    });
}

module.exports = {
    receiveHeartbeat,
    getSensorForecast,
    classifySample,
    getWaterClasses,
    receiveSensorData,
    getSensorThresholds,
    getLatestSensorReading,
    getSensorHistory
};
