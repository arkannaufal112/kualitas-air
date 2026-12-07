
const pool = require("../config/database");

// Perangkat dianggap ONLINE bila terakhir terlihat <= batas ini (detik).
// Firmware mengirim heartbeat tiap 5 detik, jadi 20 detik = toleransi ~3 kali terlewat.
const ONLINE_TIMEOUT_S = Number(process.env.DEVICE_ONLINE_TIMEOUT_S || 20);

const STATUS_COLUMNS = `
    d.id,
    d.device_code,
    d.device_name,
    d.location,
    d.is_active,
    d.last_seen,
    d.last_rssi,
    d.last_uptime_s,
    d.last_fault,
    CASE WHEN d.last_seen IS NULL THEN NULL
         ELSE FLOOR(EXTRACT(EPOCH FROM (now() - d.last_seen)))::int
    END AS seconds_since_seen,
    (SELECT MAX(wr.id) FROM water_readings wr WHERE wr.device_id = d.id) AS latest_reading_id`;

/** Menambahkan field online berdasarkan jam SERVER (bebas selisih jam klien). */
function withConnection(row) {
    const seconds = row.seconds_since_seen === null || row.seconds_since_seen === undefined
        ? null
        : Number(row.seconds_since_seen);

    const isActive = Boolean(row.is_active);

    return {
        ...row,
        is_active: isActive,
        seconds_since_seen: seconds,
        latest_reading_id: row.latest_reading_id === null || row.latest_reading_id === undefined
            ? null
            : Number(row.latest_reading_id),
        online: isActive && seconds !== null && seconds <= ONLINE_TIMEOUT_S,
    };
}

/**
 * Status koneksi ringkas semua perangkat (dipanggil dashboard tiap beberapa detik).
 */
async function getDeviceStatuses() {
    const [rows] = await pool.execute(
        `SELECT ${STATUS_COLUMNS}
         FROM devices d
         ORDER BY d.id ASC`
    );

    return {
        online_timeout_s: ONLINE_TIMEOUT_S,
        server_time: new Date().toISOString(),
        devices: rows.map(withConnection),
    };
}

/**
 * Mencatat heartbeat: ESP32 menyala & terhubung (walau sensor belum bisa dibaca).
 */
async function recordHeartbeat(deviceId, { rssi = null, uptimeS = null, fault = null } = {}) {
    await pool.execute(
        `UPDATE devices
         SET last_seen = CURRENT_TIMESTAMP,
             last_rssi = ?,
             last_uptime_s = ?,
             last_fault = ?
         WHERE id = ?`,
        [rssi, uptimeS, fault, deviceId]
    );
}

/**
 * Mengambil seluruh perangkat.
 */
async function getAllDevices() {
    const [rows] = await pool.execute(
        `SELECT ${STATUS_COLUMNS}, d.created_at, d.updated_at
         FROM devices d
         ORDER BY d.id DESC`
    );

    return rows.map(withConnection);
}

/**
 * Mengambil detail perangkat berdasarkan ID.
 */
async function getDeviceById(id) {
    const [rows] = await pool.execute(
        `SELECT
            id,
            device_code,
            device_name,
            location,
            is_active,
            last_seen,
            created_at,
            updated_at
         FROM devices
         WHERE id = ?
         LIMIT 1`,
        [id]
    );

    if (rows.length === 0) {
        return null;
    }

    return {
        ...rows[0],
        is_active: Boolean(rows[0].is_active),
    };
}

/**
 * Mengubah status aktif perangkat.
 */
async function updateDeviceStatus(id, isActive) {
    const [result] = await pool.execute(
        `UPDATE devices
         SET is_active = ?
         WHERE id = ?`,
        [isActive ? 1 : 0, id]
    );

    if (result.affectedRows === 0) {
        return null;
    }

    return getDeviceById(id);
}

module.exports = {
    ONLINE_TIMEOUT_S,
    getDeviceStatuses,
    recordHeartbeat,
    getAllDevices,
    getDeviceById,
    updateDeviceStatus,
};
