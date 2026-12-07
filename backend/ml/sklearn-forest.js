/**
 * Inferensi Random Forest hasil pelatihan scikit-learn.
 * Struktur pohon dikonversi dari sklearn ke JSON tanpa mengubah ambang split
 * maupun distribusi probabilitas daun.
 */
const MODEL = require("./random_forest_model.json");

function predict(features) {
    if (!Array.isArray(features) || features.length !== MODEL.features.length) {
        throw new TypeError("Jumlah fitur prediksi tidak sesuai dengan model");
    }
    if (!features.every(Number.isFinite)) {
        throw new TypeError("Fitur prediksi harus berupa angka valid");
    }

    const totals = new Array(MODEL.classes.length).fill(0);

    for (const nodes of MODEL.trees) {
        let index = 0;
        while (!nodes[index].leaf) {
            const node = nodes[index];
            index = features[node.f] <= node.t ? node.l : node.r;
        }
        const probs = nodes[index].leaf;
        for (let i = 0; i < totals.length; i++) totals[i] += probs[i];
    }

    const probabilities = totals.map((value) => value / MODEL.trees.length);
    let best = 0;
    for (let i = 1; i < probabilities.length; i++) {
        if (probabilities[i] > probabilities[best]) best = i;
    }

    const distribution = {};
    MODEL.classes.forEach((label, i) => {
        distribution[label] = probabilities[i];
    });

    return {
        label: MODEL.classes[best],
        confidence: Number(probabilities[best].toFixed(4)),
        probabilities: distribution,
    };
}

module.exports = { MODEL, predict };
