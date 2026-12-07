const {
    normalizeReading,
    normalizeThreshold
} = require("../utils/reading.util");

const pool = require("../config/database");

const {
    classifyWaterQuality,
} = require("./quality.service");

const { classifyWaterClass } = require("./water-class.service");
const { detectAnomaly } = require("./anomaly.service");
const { predictWaterClass, loadModel } = require("./ml.service");
const { holtForecast } = require("./forecast.service");

/**
 * Mengambil semua threshold dari database.
 */
async function getThresholds(connection = pool) {
    const [rows] = await connection.execute(
        `SELECT parameter, min_value, max_value FROM thresholds`
    );

    return rows.map(normalizeThreshold);
}

/**
 * Menyimpan satu pengiriman data dari ESP32.
 */
async function saveSensorReading(deviceCode, data) {
    // Muat model ke cache SEBELUM transaksi (hindari menunggu koneksi pool
    // yang sedang dipegang transaksi ini di lingkungan serverless).
    await loadModel();

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // 1. Periksa perangkat
        const [devices] = await connection.execute(
            `SELECT id, device_code, device_name, location, is_active
             FROM devices
             WHERE device_code = ?
             FOR UPDATE`,
            [deviceCode]
        );

        if (devices.length === 0) {
            throw new Error("Perangkat tidak ditemukan");
        }

        const device = devices[0];

        if (!device.is_active) {
            throw new Error("Perangkat sedang dinonaktifkan");
        }

        // 2. Ambil threshold
        const thresholds = await getThresholds(connection);

        // 3. Klasifikasi kualitas air
        const classification = classifyWaterQuality(
            data,
            thresholds
        );

        // 3b. Klasifikasi kelas air I-IV (PP 22/2021, indikatif)
        const classInfo = classifyWaterClass(data, {
            airTemperature: data.air_temperature,
        });

        // 3c. ML tahap 1: deteksi anomali terhadap riwayat perangkat ini
        const [historyRows] = await connection.execute(
            `SELECT ph, temperature, turbidity
             FROM water_readings
             WHERE device_id = ?
             ORDER BY id DESC
             LIMIT 30`,
            [device.id]
        );

        const anomaly = detectAnomaly(data, historyRows);

        // 3d. ML tahap 2: prediksi kelas (null bila model belum aktif)
        const ml = predictWaterClass(data, data.air_temperature);

        // 4. Simpan empat parameter sekaligus
        const [result] = await connection.execute(
            `INSERT INTO water_readings
            (
                device_id,
                ph,
                temperature,
                turbidity,
                quality_status,
                violated_params,
                water_class,
                class_details,
                ml_class,
                ml_confidence,
                anomaly_flag,
                anomaly_details
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                device.id,
                data.ph,
                data.temperature,
                data.turbidity,
                classification.quality_status,
                JSON.stringify(classification.violated_params),
                classInfo.water_class,
                JSON.stringify(classInfo),
                ml ? ml.ml_class : null,
                ml ? ml.confidence : null,
                anomaly.is_anomaly ? 1 : 0,
                JSON.stringify(anomaly),
            ]
        );

        // 5. Perbarui aktivitas perangkat
        await connection.execute(
            `UPDATE devices
             SET last_seen = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [device.id]
        );

        // 6. Ambil waktu aktual dari database
        const [savedRows] = await connection.execute(
            `SELECT created_at
             FROM water_readings
             WHERE id = ?`,
            [result.insertId]
        );

        await connection.commit();

        return {
            id: result.insertId,
            device_code: device.device_code,
            device_name: device.device_name,
            location: device.location,
            ph: Number(data.ph),
            temperature: Number(data.temperature),
            turbidity: Number(data.turbidity),
            quality_status: classification.quality_status,
            violated_params: classification.violated_params,
            water_class: classInfo.water_class,
            class_info: classInfo,
            ml: ml
                ? { ...ml }
                : null,
            anomaly,
            ml_class: ml ? ml.ml_class : null,
            ml_confidence: ml ? ml.confidence : null,
            anomaly_flag: anomaly.is_anomaly,
            created_at: savedRows[0].created_at,
        };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}


async function getLatestReading() {
    const [rows] = await pool.execute(
        `SELECT
            wr.id,
            d.device_code,
            d.device_name,
            d.location,
            wr.ph,
            wr.temperature,
            wr.turbidity,
            wr.quality_status,
            wr.violated_params,
            wr.water_class,
            wr.class_details,
            wr.ml_class,
            wr.ml_confidence,
            wr.anomaly_flag,
            wr.anomaly_details,
            wr.created_at
         FROM water_readings wr
         JOIN devices d ON d.id = wr.device_id
         ORDER BY wr.created_at DESC, wr.id DESC
         LIMIT 1`
    );

    return normalizeReading(rows[0] || null);
}

async function getReadingHistory(limit = 20, offset = 0) {
    const [rows] = await pool.execute(
        `SELECT
            wr.id,
            d.device_code,
            d.device_name,
            d.location,
            wr.ph,
            wr.temperature,
            wr.turbidity,
            wr.quality_status,
            wr.violated_params,
            wr.water_class,
            wr.class_details,
            wr.ml_class,
            wr.ml_confidence,
            wr.anomaly_flag,
            wr.anomaly_details,
            wr.created_at
         FROM water_readings wr
         JOIN devices d ON d.id = wr.device_id
         ORDER BY wr.created_at DESC, wr.id DESC
         LIMIT ? OFFSET ?`,
        [limit, offset]
    );

    return rows.map(normalizeReading);
}

const FORECAST_PARAMETERS = ["ph", "temperature", "turbidity"];

/**
 * ML tahap 3: prakiraan tren satu parameter untuk perangkat dengan data
 * terbaru, plus perkiraan KELAS AIR bila tren berlanjut.
 */
async function getForecast(parameter, steps = 6) {
    if (!FORECAST_PARAMETERS.includes(parameter)) {
        const error = new Error("Parameter tidak dikenal");
        error.statusCode = 400;
        throw error;
    }

    const [latest] = await pool.execute(
        "SELECT device_id FROM water_readings ORDER BY id DESC LIMIT 1"
    );

    if (latest.length === 0) {
        return null;
    }

    const [rows] = await pool.execute(
        `SELECT ph, temperature, turbidity
         FROM water_readings
         WHERE device_id = ?
         ORDER BY id DESC
         LIMIT 60`,
        [latest[0].device_id]
    );

    // urutan kronologis (lama -> baru)
    const chronological = rows.reverse().map((row) => ({
        ph: Number(row.ph),
        temperature: Number(row.temperature),
        turbidity: Number(row.turbidity),
    }));

    const result = holtForecast(
        chronological.map((row) => row[parameter]),
        steps
    );

    if (!result) {
        return { parameter, enough_data: false, minimum_readings: 3 };
    }

    const last = chronological[chronological.length - 1];
    const finalStep = result.forecast[result.forecast.length - 1];

    const projected = classifyWaterClass({ ...last, [parameter]: finalStep.value });

    return {
        parameter,
        enough_data: true,
        based_on_readings: chronological.length,
        ...result,
        projected_class: {
            water_class: projected.water_class,
            class_name: projected.class_name,
            class_label: projected.class_label,
            note: `Jika tren ${parameter} berlanjut ${steps} pembacaan ke depan (parameter lain dianggap tetap).`,
        },
    };
}

module.exports = {
    getThresholds,
    saveSensorReading,
    getLatestReading,
    getReadingHistory,
    getForecast
};
