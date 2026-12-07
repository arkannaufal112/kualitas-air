const test = require("node:test");
const assert = require("node:assert/strict");

const { classifyWaterClass } = require("../services/water-class.service");
const { validateSensorData } = require("../services/quality.service");

// Suhu udara tetap 28 °C supaya hasil tes deterministik.
const AIR = { airTemperature: 28 };

function sample(overrides = {}) {
    return {
        ph: 7.2,
        temperature: 28,
        turbidity: 2,
        ...overrides,
    };
}

test("Air jernih dan murni -> Kelas I", () => {
    const result = classifyWaterClass(sample(), AIR);

    assert.equal(result.water_class, 1);
    assert.equal(result.class_name, "Kelas I");
    assert.equal(result.drinkable_indication, true);
    assert.equal(result.limiting_parameters.length, 0);
});

test("Kelas I tetap membawa disclaimer keterbatasan sensor", () => {
    const result = classifyWaterClass(sample(), AIR);

    assert.match(result.disclaimer, /laboratorium/);
    assert.match(result.saran, /E\. coli/);
});

test("Kekeruhan 60 NTU -> Kelas III", () => {
    const result = classifyWaterClass(sample({ turbidity: 60 }), AIR);

    assert.equal(result.water_class, 3);
    assert.equal(result.class_label, "Tercemar Ringan");
});

test("Suhu air 4 °C lebih panas dari udara -> Kelas IV (deviasi 5)", () => {
    const result = classifyWaterClass(sample({ temperature: 32 }), AIR);

    assert.equal(result.water_class, 4);
});

test("Suhu air menyimpang lebih dari 5 °C -> di luar Kelas IV", () => {
    const result = classifyWaterClass(sample({ temperature: 40 }), AIR);

    assert.equal(result.water_class, 5);
    assert.equal(result.class_name, "Di Luar Kelas IV");
});

test("Kelas akhir = parameter terburuk", () => {
    const result = classifyWaterClass(
        sample({ turbidity: 300 }),
        AIR
    );

    assert.equal(result.water_class, 4);
    assert.deepEqual(
        result.limiting_parameters.map((p) => p.parameter),
        ["turbidity"]
    );
});

test("pH 9,5 -> di luar Kelas IV walau parameter lain bersih", () => {
    const result = classifyWaterClass(sample({ ph: 9.5 }), AIR);

    assert.equal(result.water_class, 5);
});

test("pH 6,2 bukan Kelas I (batas 6,5) tetapi masih Kelas II", () => {
    const result = classifyWaterClass(sample({ ph: 6.2 }), AIR);

    assert.equal(result.water_class, 2);
});

test("Nilai tepat di batas dihitung memenuhi kelas tersebut", () => {
    assert.equal(
        classifyWaterClass(sample({ turbidity: 5 }), AIR)
            .water_class,
        1
    );
    assert.equal(
        classifyWaterClass(sample({ turbidity: 25 }), AIR).water_class,
        2
    );
});

test("Suhu udara dari sensor dipakai sebagai acuan deviasi", () => {
    // Air 35 °C dengan udara 33 °C: deviasi 2 -> Kelas I
    const result = classifyWaterClass(sample({ temperature: 35 }), {
        airTemperature: 33,
    });

    assert.equal(result.water_class, 1);
    assert.equal(result.reference_air_temperature.source, "sensor");
});

