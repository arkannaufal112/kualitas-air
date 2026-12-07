/**
 * Tahap 3 ML - prakiraan tren jangka pendek (tanpa data berlabel).
 *
 * Metode: Holt's linear exponential smoothing (level + tren). Cocok untuk
 * deret waktu pendek dan ringan. Pita ketidakpastian dari simpangan galat
 * prediksi satu langkah. Ini prakiraan statistik, bukan jaminan.
 */

function holtForecast(values, steps, alpha = 0.5, beta = 0.3) {
    if (values.length < 3) {
        return null;
    }

    let level = values[0];
    let trend = values[1] - values[0];
    const errors = [];

    for (let i = 1; i < values.length; i++) {
        const predicted = level + trend;
        errors.push(values[i] - predicted);

        const previousLevel = level;
        level = alpha * values[i] + (1 - alpha) * (level + trend);
        trend = beta * (level - previousLevel) + (1 - beta) * trend;
    }

    const mean = errors.reduce((a, b) => a + b, 0) / errors.length;
    const variance =
        errors.reduce((a, b) => a + (b - mean) ** 2, 0) / errors.length;
    const sigma = Math.sqrt(variance);

    const forecast = [];

    for (let h = 1; h <= steps; h++) {
        const value = level + h * trend;
        const band = 1.96 * sigma * Math.sqrt(h);

        forecast.push({
            step: h,
            value: Number(value.toFixed(3)),
            lower: Number((value - band).toFixed(3)),
            upper: Number((value + band).toFixed(3)),
        });
    }

    return {
        method: "holt-linear",
        trend_per_step: Number(trend.toFixed(4)),
        forecast,
    };
}

module.exports = { holtForecast };
