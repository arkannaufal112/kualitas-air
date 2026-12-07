const test = require("node:test");
const assert = require("node:assert/strict");
const { detectAnomaly } = require("../services/anomaly.service");
const { holtForecast } = require("../services/forecast.service");

const stable = Array.from({ length: 12 }, (_, i) => ({
    ph: 7.1 + (i % 3) * 0.02,
    temperature: 28 + (i % 2) * 0.1,
    turbidity: 3 + (i % 3) * 0.1,
}));

test("Pembacaan normal tidak ditandai anomali", () => {
    const r = detectAnomaly({ ph: 7.12, temperature: 28, turbidity: 3.1 }, stable);
    assert.equal(r.is_anomaly, false);
});

test("Lonjakan kekeruhan mendadak ditandai", () => {
    const r = detectAnomaly({ ph: 7.1, temperature: 28, turbidity: 300 }, stable);
    assert.equal(r.is_anomaly, true);
    assert.ok(r.reasons.some((x) => x.parameter === "turbidity"));
});

test("Suhu 85,0 dikenali sebagai galat DS18B20", () => {
    const r = detectAnomaly({ ph: 7.1, temperature: 85, turbidity: 3 }, stable);
    assert.ok(r.reasons.some((x) => x.rule === "sensor_error"));
});

test("Nilai pH macet 10x berturut-turut ditandai", () => {
    const frozen = Array.from({ length: 12 }, () => ({ ph: 7, temperature: 28, turbidity: 3 }));
    const r = detectAnomaly({ ph: 7, temperature: 28, turbidity: 3 }, frozen);
    assert.ok(r.reasons.some((x) => x.rule === "macet"));
});

test("Tanpa riwayat tidak ada anomali palsu", () => {
    assert.equal(detectAnomaly({ ph: 7, temperature: 28, turbidity: 3 }, []).is_anomaly, false);
});

test("Holt memperkirakan tren naik", () => {
    const series = Array.from({ length: 20 }, (_, i) => 10 + i * 2);
    const f = holtForecast(series, 3);
    assert.equal(f.forecast.length, 3);
    assert.ok(f.forecast[0].value > 45 && f.forecast[2].value > f.forecast[0].value);
    assert.ok(f.trend_per_step > 1);
});

test("Holt butuh minimal 3 data", () => {
    assert.equal(holtForecast([1, 2], 3), null);
});
