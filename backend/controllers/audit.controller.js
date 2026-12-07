const { getAuditLogs } = require("../services/audit.service");

async function getAuditLogsController(req, res, next) {
    try {
        const limit = Number(req.query.limit ?? 20);
        const offset = Number(req.query.offset ?? 0);

        // Validasi limit
        if (
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 100
        ) {
            return res.status(400).json({
                success: false,
                message: "Limit harus berupa angka antara 1 sampai 100.",
            });
        }

        // Validasi offset
        if (!Number.isInteger(offset) || offset < 0) {
            return res.status(400).json({
                success: false,
                message: "Offset harus berupa angka bulat minimal 0.",
            });
        }

        const result = await getAuditLogs(limit, offset);

        return res.status(200).json({
            success: true,
            message: "Audit log berhasil diambil.",
            data: result.data,
            pagination: {
                total: result.total,
                limit,
                offset,
                hasNext: offset + result.data.length < result.total,
            },
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getAuditLogsController,
};