
const pool = require("../config/database");
const { verifyApiKey } = require("../utils/device-key.util");

async function authenticateDevice(req, res, next) {
    try {
        const deviceCode = req.body?.device_code;
        const apiKey = req.headers["x-api-key"];

        if (
            typeof deviceCode !== "string" ||
            typeof apiKey !== "string" ||
            apiKey.trim() === ""
        ) {
            return res.status(401).json({
                success: false,
                message: "Autentikasi perangkat diperlukan"
            });
        }

        const [rows] = await pool.execute(
            `SELECT id, device_code, api_key_hash, is_active
             FROM devices
             WHERE device_code = ?
             LIMIT 1`,
            [deviceCode.trim()]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Autentikasi perangkat gagal"
            });
        }

        const device = rows[0];

        if (!device.is_active) {
            return res.status(403).json({
                success: false,
                message: "Perangkat sedang dinonaktifkan"
            });
        }

        if (!device.api_key_hash) {
            return res.status(401).json({
                success: false,
                message: "Perangkat belum memiliki API Key"
            });
        }

        const isValid = await verifyApiKey(
            apiKey,
            device.api_key_hash
        );

        if (!isValid) {
            return res.status(401).json({
                success: false,
                message: "Autentikasi perangkat gagal"
            });
        }

        req.device = {
            id: device.id,
            device_code: device.device_code
        };

        next();

    } catch (error) {
        next(error);
    }
}

module.exports = authenticateDevice;
