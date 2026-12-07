const pool = require("../config/database");

async function createAuditLog({
    userId = null,
    username = null,
    action,
    description = null,
    ipAddress = null,
}) {
    if (!action || typeof action !== "string") {
        throw new Error("Audit action wajib diisi.");
    }

    await pool.execute(
        `INSERT INTO audit_logs
            (user_id, username, action, description, ip_address)
         VALUES (?, ?, ?, ?, ?)`,
        [userId, username, action, description, ipAddress]
    );
}

async function getAuditLogs(limit = 20, offset = 0) {
    const [rows] = await pool.execute(
        `SELECT
            id,
            user_id,
            username,
            action,
            description,
            ip_address,
            created_at
         FROM audit_logs
         ORDER BY id DESC
         LIMIT ? OFFSET ?`,
        [limit, offset]
    );

    const [countRows] = await pool.execute(
        "SELECT COUNT(*) AS total FROM audit_logs"
    );

    return {
        data: rows,
        total: Number(countRows[0].total),
    };
}

module.exports = {
    createAuditLog,
    getAuditLogs,
};