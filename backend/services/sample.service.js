const pool = require("../config/database");
const { validateSensorData } = require("./quality.service");

const LAB_CLASS_MIN = 1;
const LAB_CLASS_MAX = 5;

function validateLabClass(value) {
    return Number.isInteger(value) && value >= LAB_CLASS_MIN && value <= LAB_CLASS_MAX;
}

/**
 * Menyimpan sampel berlabel lab. Nilai sensor boleh diberikan langsung
 * ATAU diambil dari pembacaan yang sudah tersimpan (reading_id).
 */
async function createLabSample(input, userId) {
    const errors = [];

    if (!validateLabClass(input.lab_class)) {
        errors.push("lab_class harus bilangan bulat 1-5 (5 = di luar Kelas IV)");
    }

    if (
        input.notes !== undefined &&
        input.notes !== null &&
        (typeof input.notes !== "string" || input.notes.length > 255)
    ) {
        errors.push("notes harus teks maksimal 255 karakter");
    }

    let values = {
        ph: input.ph,
        temperature: input.temperature,
        turbidity: input.turbidity,
    };
    let airTemperature = input.air_temperature ?? null;
    let deviceId = null;
    let readingId = null;

    if (input.reading_id !== undefined && input.reading_id !== null) {
        if (!Number.isInteger(input.reading_id) || input.reading_id < 1) {
            errors.push("reading_id tidak valid");
        } else {
            const [rows] = await pool.execute(
                `SELECT id, device_id, ph, temperature, turbidity
                 FROM water_readings WHERE id = ?`,
                [input.reading_id]
            );

            if (rows.length === 0) {
                errors.push("reading_id tidak ditemukan");
            } else {
                const row = rows[0];
                values = {
                    ph: Number(row.ph),
                    temperature: Number(row.temperature),
                    turbidity: Number(row.turbidity),
                };
                deviceId = row.device_id;
                readingId = row.id;
            }
        }
    }

    const payload = { ...values };
    if (airTemperature !== null) payload.air_temperature = airTemperature;

    if (errors.length === 0) {
        const validation = validateSensorData(payload);
        if (!validation.valid) errors.push(...validation.errors);
    }

    if (errors.length > 0) {
        const error = new Error("Data sampel tidak valid");
        error.statusCode = 400;
        error.details = errors;
        throw error;
    }

    const [result] = await pool.execute(
        `INSERT INTO lab_samples
            (device_id, reading_id, ph, temperature, air_temperature,
             turbidity, lab_class, notes, sampled_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)`,
        [
            deviceId,
            readingId,
            values.ph,
            values.temperature,
            airTemperature,
            values.turbidity,
            input.lab_class,
            input.notes ?? null,
            userId ?? null,
        ]
    );

    return { id: Number(result.insertId) };
}

async function listLabSamples(limit = 20, offset = 0) {
    const [rows] = await pool.execute(
        `SELECT id, device_id, reading_id, ph, temperature, air_temperature,
                turbidity, lab_class, notes, sampled_at, created_by
         FROM lab_samples
         ORDER BY id DESC
         LIMIT ${Number(limit)} OFFSET ${Number(offset)}`
    );

    return rows;
}

async function getAllLabSamples() {
    const [rows] = await pool.execute(
        `SELECT ph, temperature, air_temperature, turbidity, lab_class
         FROM lab_samples`
    );

    return rows;
}

async function deleteLabSample(id) {
    const [result] = await pool.execute(
        "DELETE FROM lab_samples WHERE id = ?",
        [id]
    );

    return result.affectedRows > 0;
}

module.exports = {
    createLabSample,
    listLabSamples,
    getAllLabSamples,
    deleteLabSample,
};
