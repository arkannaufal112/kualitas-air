/**
 * Random Forest utama untuk monitoring kualitas air.
 * Model dibundel sebagai JSON agar dapat berjalan di Node.js/Vercel tanpa
 * runtime Python atau akses database tambahan.
 *
 * Fitur: ph, turbidity_ntu
 * Target: quality_label (0 = perlu pemeriksaan, 1 = memenuhi parameter terukur)
 */
const { MODEL, predict } = require("../ml/sklearn-forest");

function predictWaterClass(data) {
    if (!data || !Number.isFinite(Number(data.ph)) ||
        !Number.isFinite(Number(data.turbidity))) {
        return null;
    }

    const result = predict([Number(data.ph), Number(data.turbidity)]);

    return {
        ml_class: result.label,
        confidence: result.confidence,
        probabilities: result.probabilities,
        low_confidence: result.confidence < 0.5,
        model_version: MODEL.version,
        model_label: result.label === 1
            ? "Memenuhi parameter terukur"
            : "Perlu pemeriksaan",
    };
}

async function loadModel() {
    return MODEL;
}

async function getModelInfo() {
    return {
        active: true,
        version: MODEL.version,
        model: MODEL.model,
        features: MODEL.features,
        classes: MODEL.classes,
        n_estimators: MODEL.n_estimators,
        training_samples: MODEL.training_samples,
        testing_samples: MODEL.testing_samples,
        metrics: MODEL.evaluation,
        target: "quality_label",
        note: "Label mengikuti aturan pH dan turbidity pada dataset; bukan sertifikasi air layak minum.",
    };
}

module.exports = {
    loadModel,
    predictWaterClass,
    getModelInfo,
};
