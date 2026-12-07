
function normalizeReading(reading) {
    if (!reading) {
        return null;
    }

    let violatedParams = reading.violated_params;

    // Pastikan violated_params berbentuk array
    if (typeof violatedParams === "string") {
        violatedParams = JSON.parse(violatedParams);
    }

    // class_details: string atau objek (JSONB dari PostgreSQL)
    let classInfo = reading.class_details ?? null;

    if (typeof classInfo === "string") {
        try {
            classInfo = JSON.parse(classInfo);
        } catch (error) {
            classInfo = null;
        }
    }

    let anomaly = reading.anomaly_details ?? null;

    if (typeof anomaly === "string") {
        try {
            anomaly = JSON.parse(anomaly);
        } catch (error) {
            anomaly = null;
        }
    }

    const { class_details, anomaly_details, ...rest } = reading;

    return {
        ...rest,
        water_class:
            reading.water_class === null ||
            reading.water_class === undefined
                ? null
                : Number(reading.water_class),
        class_info: classInfo,
        ml_class:
            reading.ml_class === null || reading.ml_class === undefined
                ? null
                : Number(reading.ml_class),
        ml_confidence:
            reading.ml_confidence === null || reading.ml_confidence === undefined
                ? null
                : Number(reading.ml_confidence),
        anomaly_flag: Boolean(Number(reading.anomaly_flag || 0)),
        anomaly: anomaly,
        id: Number(reading.id),
        ph: Number(reading.ph),
        temperature: Number(reading.temperature),
        turbidity: Number(reading.turbidity),
        violated_params: (violatedParams || []).map((item) => ({
            ...item,
            value: Number(item.value),
            min_value: Number(item.min_value),
            max_value: Number(item.max_value)
        }))
    };
}

function normalizeThreshold(threshold) {
    return {
        ...threshold,
        min_value: Number(threshold.min_value),
        max_value: Number(threshold.max_value)
    };
}

module.exports = {
    normalizeReading,
    normalizeThreshold
};
