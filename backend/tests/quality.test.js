const test = require("node:test");
const assert = require("node:assert/strict");

const {
    validateSensorData,
    classifyWaterQuality,
} = require("../services/quality.service");

const thresholds = [
    { parameter: "ph", min_value: 6.5, max_value: 8.5 },
    { parameter: "temperature", min_value: 20, max_value: 35 },
    { parameter: "turbidity", min_value: 0, max_value: 5 },
];

test("Data sensor lengkap harus valid", () => {
    const data = {
        ph: 7.2,
        temperature: 27.5,
        turbidity: 2.5,
    };

    assert.equal(validateSensorData(data).valid, true);
});

test("Data sensor yang tidak lengkap harus ditolak", () => {
    const data = {
        ph: 7.2,
        temperature: 27.5,
    };

    assert.equal(validateSensorData(data).valid, false);
});

test("Nilai dalam threshold menghasilkan status LAYAK", () => {
    const data = {
        ph: 7.2,
        temperature: 27.5,
        turbidity: 2.5,
    };

    const result = classifyWaterQuality(data, thresholds);

    assert.equal(result.quality_status, "LAYAK");
    assert.equal(result.violated_params.length, 0);
});

test("Nilai di luar threshold menghasilkan status TIDAK LAYAK", () => {
    const data = {
        ph: 9.0,
        temperature: 27.5,
        turbidity: 2.5,
    };

    const result = classifyWaterQuality(data, thresholds);

    assert.equal(result.quality_status, "TIDAK LAYAK");
    assert.equal(result.violated_params.length, 1);
});


test("Nilai pH di luar rentang 0 sampai 14 harus ditolak", () => {
    const data = {
        ph: 20,
        temperature: 27.5,
        turbidity: 2.5,
    };

    assert.equal(validateSensorData(data).valid, false);
});

test("Parameter TDS yang sudah dihapus harus ditolak", () => {
    const data = {
        ph: 7.2,
        temperature: 27.5,
        turbidity: 2.5,
        tds: 180,
    };

    assert.equal(validateSensorData(data).valid, false);
});

test("Nilai sensor berupa string harus ditolak", () => {
    const data = {
        ph: "7.2",
        temperature: 27.5,
        turbidity: 2.5,
    };

    assert.equal(validateSensorData(data).valid, false);
});

test("Parameter sensor tambahan harus ditolak", () => {
    const data = {
        ph: 7.2,
        temperature: 27.5,
        turbidity: 2.5,
        pressure: 100,
    };

    assert.equal(validateSensorData(data).valid, false);
});

test("Nilai pH 9 tetap valid sebagai input sensor", () => {
    const data = {
        ph: 9,
        temperature: 27.5,
        turbidity: 2.5,
    };

    assert.equal(validateSensorData(data).valid, true);

    const result = classifyWaterQuality(data, thresholds);

    assert.equal(result.quality_status, "TIDAK LAYAK");
});
