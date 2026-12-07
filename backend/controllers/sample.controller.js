const { createAuditLog } = require("../services/audit.service");
const {
    createLabSample,
    listLabSamples,
    deleteLabSample,
} = require("../services/sample.service");

async function recordAudit(data) {
    try {
        await createAuditLog(data);
    } catch (error) {
        console.error("Gagal menyimpan audit log:", error.message);
    }
}

function handleKnownError(error, res, next) {
    if (error.statusCode === 400) {
        return res.status(400).json({
            success: false,
            message: error.message,
            errors: error.details,
        });
    }

    return next(error);
}

// POST: simpan sampel berlabel hasil uji laboratorium
async function addSample(req, res, next) {
    try {
        if (
            req.body === null ||
            typeof req.body !== "object" ||
            Array.isArray(req.body)
        ) {
            return res.status(400).json({
                success: false,
                message: "Payload harus berupa objek JSON",
            });
        }

        const created = await createLabSample(req.body, req.user.id);

        await recordAudit({
            userId: req.user.id,
            username: req.user.username,
            action: "LAB_SAMPLE_CREATE",
            description: `Sampel lab #${created.id} kelas ${req.body.lab_class}`,
            ipAddress: req.ip,
        });

        return res.status(201).json({ success: true, data: created });
    } catch (error) {
        return handleKnownError(error, res, next);
    }
}

// GET: daftar sampel lab
async function getSamples(req, res, next) {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
        const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

        const data = await listLabSamples(limit, (page - 1) * limit);

        return res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

// DELETE: hapus sampel (label salah merusak model) - admin
async function removeSample(req, res, next) {
    try {
        const id = parseInt(req.params.id, 10);

        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ success: false, message: "ID tidak valid" });
        }

        const deleted = await deleteLabSample(id);

        if (!deleted) {
            return res.status(404).json({ success: false, message: "Sampel tidak ditemukan" });
        }

        await recordAudit({
            userId: req.user.id,
            username: req.user.username,
            action: "LAB_SAMPLE_DELETE",
            description: `Sampel lab #${id} dihapus`,
            ipAddress: req.ip,
        });

        return res.status(200).json({ success: true, message: "Sampel dihapus" });
    } catch (error) {
        next(error);
    }
}

module.exports = { addSample, getSamples, removeSample };
