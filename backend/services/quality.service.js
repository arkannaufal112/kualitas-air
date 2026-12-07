
const PARAMETERS = [
    "ph",
    "temperature",
    "turbidity",
];

// Parameter opsional (tidak wajib dikirim ESP32).
// air_temperature = suhu udara sekitar, dipakai untuk menilai deviasi suhu air
// sesuai PP 22/2021. Jika tidak dikirim, dipakai AIR_TEMP_REFERENCE / default.
const OPTIONAL_LIMITS = {
    air_temperature: { min: -10, max: 60 },
};

// Batas dasar untuk mendeteksi input sensor yang tidak masuk akal.
// Ini bukan threshold untuk menentukan kelayakan air.
const SENSOR_LIMITS = {
    ph: { min: 0, max: 14 },
    temperature: { min: -50, max: 150 },
    turbidity: { min: 0, max: 4000 },
};

/**
 * Memvalidasi data sensor.
 */
function validateSensorData(data) {
    const errors = [];

    if (
        data === null ||
        typeof data !== "object" ||
        Array.isArray(data)
    ) {
        return {
            valid: false,
            errors: ["Payload data sensor harus berupa objek"],
        };
    }

    // Tolak parameter yang tidak dikenal.
    const unknownParameters = Object.keys(data).filter(
        (key) =>
            !PARAMETERS.includes(key) &&
            !Object.prototype.hasOwnProperty.call(OPTIONAL_LIMITS, key)
    );

    for (const parameter of unknownParameters) {
        errors.push(`Parameter ${parameter} tidak dikenal`);
    }

    for (const parameter of PARAMETERS) {
        const value = data[parameter];

        if (
            value === undefined ||
            value === null ||
            value === ""
        ) {
            errors.push(`${parameter} wajib diisi`);
            continue;
        }

        if (
            typeof value !== "number" ||
            !Number.isFinite(value)
        ) {
            errors.push(`${parameter} harus berupa angka yang valid`);
            continue;
        }

        const limit = SENSOR_LIMITS[parameter];

        if (value < limit.min || value > limit.max) {
            errors.push(
                `${parameter} harus berada di antara ${limit.min} dan ${limit.max}`
            );
        }
    }

    // Parameter opsional: boleh tidak ada, tetapi bila ada harus valid.
    for (const [parameter, limit] of Object.entries(OPTIONAL_LIMITS)) {
        const value = data[parameter];

        if (value === undefined) {
            continue;
        }

        if (typeof value !== "number" || !Number.isFinite(value)) {
            errors.push(`${parameter} harus berupa angka yang valid`);
            continue;
        }

        if (value < limit.min || value > limit.max) {
            errors.push(
                `${parameter} harus berada di antara ${limit.min} dan ${limit.max}`
            );
        }
    }

    return {
        valid: errors.length === 0,
        errors,
    };
}

/**
 * Memeriksa setiap parameter berdasarkan threshold database.
 */
function classifyWaterQuality(data, thresholds) {
    const violatedParams = [];

    for (const parameter of PARAMETERS) {
        const threshold = thresholds.find(
            (item) => item.parameter === parameter
        );

        if (!threshold) {
            throw new Error(
                `Threshold untuk ${parameter} tidak ditemukan`
            );
        }

        const value = Number(data[parameter]);
        const min = Number(threshold.min_value);
        const max = Number(threshold.max_value);

        if (value < min || value > max) {
            violatedParams.push({
                parameter,
                value,
                min_value: min,
                max_value: max,
            });
        }
    }

    return {
        quality_status:
            violatedParams.length === 0 ? "LAYAK" : "TIDAK LAYAK",

        violated_params: violatedParams,
    };
}

module.exports = {
    PARAMETERS,
    validateSensorData,
    classifyWaterQuality,
};
