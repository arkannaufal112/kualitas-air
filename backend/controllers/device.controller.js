const { createAuditLog } = require("../services/audit.service");
const {
    getAllDevices,
    getDeviceById,
    getDeviceStatuses,
    updateDeviceStatus,
} = require("../services/device.service");

async function recordAudit(data) {
    try {
        await createAuditLog(data);
    } catch (error) {
        console.error("Gagal menyimpan audit log:", error.message);
    }
}

/**
 * GET: Mengambil seluruh perangkat.
 */
async function getDevices(req, res, next) {
    try {
        const devices = await getAllDevices();

        return res.status(200).json({
            success: true,
            count: devices.length,
            data: devices,
        });
    } catch (error) {
        next(error);
    }
}

/**
 * GET: Status koneksi ringkas (online/offline) semua perangkat.
 */
async function getConnectionStatus(req, res, next) {
    try {
        res.set("Cache-Control", "no-store");

        return res.status(200).json({
            success: true,
            data: await getDeviceStatuses(),
        });
    } catch (error) {
        next(error);
    }
}

/**
 * GET: Mengambil detail perangkat.
 */
async function getDeviceDetail(req, res, next) {
    try {
        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id < 1) {
            return res.status(400).json({
                success: false,
                message: "ID perangkat tidak valid",
            });
        }

        const device = await getDeviceById(id);

        if (!device) {
            return res.status(404).json({
                success: false,
                message: "Perangkat tidak ditemukan",
            });
        }

        return res.status(200).json({
            success: true,
            data: device,
        });
    } catch (error) {
        next(error);
    }
}

/**
 * PATCH: Mengubah status perangkat.
 */
async function changeDeviceStatus(req, res, next) {
    try {
        const id = Number(req.params.id);
        const { is_active } = req.body ?? {};

        if (!Number.isSafeInteger(id) || id < 1) {
            return res.status(400).json({
                success: false,
                message: "ID perangkat tidak valid",
            });
        }

        if (typeof is_active !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "is_active harus berupa boolean (true atau false)",
            });
        }

        const device = await updateDeviceStatus(id, is_active);

        if (!device) {
            return res.status(404).json({
                success: false,
                message: "Perangkat tidak ditemukan",
            });
        }

        const statusText = device.is_active ? "AKTIF" : "NONAKTIF";

        await recordAudit({
            userId: req.user.id,
            username: req.user.username,
            action: "DEVICE_STATUS_CHANGED",
            description: `Status perangkat ${device.device_code} diubah menjadi ${statusText}`,
            ipAddress: req.ip,
        });

        return res.status(200).json({
            success: true,
            message: "Status perangkat berhasil diperbarui",
            data: device,
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getConnectionStatus,
    getDevices,
    getDeviceDetail,
    changeDeviceStatus,
};