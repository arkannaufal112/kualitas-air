const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcrypt");

// ---- Database tiruan: memeriksa jumlah placeholder == jumlah parameter ----
const calls = [];
let historyRows = [];
let readingRows = [];

function fakeExecute(sql, params = []) {
    const placeholders = (sql.match(/\?/g) || []).length;
    assert.equal(placeholders, params.length, `placeholder != parameter di: ${sql.slice(0, 60)}`);
    calls.push({ sql, params });

    if (/FROM ml_models/.test(sql)) return [[]];
    if (/FROM devices/.test(sql)) {
        return [[{ id: 1, device_code: "ESP32-01", device_name: "Sensor 1", location: "Sungai", is_active: 1 }]];
    }
    if (/FROM thresholds/.test(sql)) {
        return [[
            { parameter: "ph", min_value: "6.5", max_value: "8.5" },
            { parameter: "temperature", min_value: "20", max_value: "35" },
            { parameter: "turbidity", min_value: "0", max_value: "5" },
        ]];
    }
    if (/INSERT INTO water_readings/.test(sql)) return [{ insertId: 99 }];
    if (/INSERT INTO lab_samples/.test(sql)) return [{ insertId: 5 }];
    if (/UPDATE devices/.test(sql)) return [{ affectedRows: 1 }];
    if (/SELECT created_at/.test(sql)) return [[{ created_at: new Date("2026-12-01T00:00:00Z") }]];
    if (/SELECT device_id FROM water_readings/.test(sql)) return [[{ device_id: 1 }]];
    if (/FROM water_readings\s+WHERE device_id/.test(sql)) return [historyRows];
    if (/FROM water_readings WHERE id/.test(sql)) return [readingRows];
    throw new Error("Query tidak dikenal di database tiruan: " + sql.slice(0, 80));
}

const connection = {
    execute: async (s, p) => fakeExecute(s, p),
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
};

const dbPath = require.resolve("../config/database");
require.cache[dbPath] = {
    id: dbPath, filename: dbPath, loaded: true,
    exports: { execute: async (s, p) => fakeExecute(s, p), getConnection: async () => connection },
};


const { saveSensorReading, getForecast } = require("../services/sensor.service");
const { createLabSample } = require("../services/sample.service");
const { hashApiKey, verifyApiKey, generateApiKey } = require("../utils/device-key.util");

const stableHistory = Array.from({ length: 12 }, (_, i) => ({
    ph: 7.1 + (i % 3) * 0.02, temperature: 28, turbidity: 3 + (i % 3) * 0.1,
}));

test("saveSensorReading: Random Forest tetap memberi prediksi dan menyimpan kelas ML", async () => {
    calls.length = 0;
    historyRows = stableHistory;

    const result = await saveSensorReading("ESP32-01", {
        ph: 7.1, temperature: 28, turbidity: 3, air_temperature: 28,
    });

    assert.equal(result.water_class, 1);
    assert.equal(result.ml.ml_class, 1);
    assert.equal(result.ml.model_version, "jakarta-rf-v1");
    assert.equal(result.anomaly.is_anomaly, false);

    const insert = calls.find((c) => /INSERT INTO water_readings/.test(c.sql));
    assert.equal(insert.params.length, 12);
    assert.equal(insert.params[6], 1); // water_class
    assert.equal(insert.params[8], 1); // ml_class (quality_label)
    assert.ok(Number(insert.params[9]) > 0.5); // ml_confidence
    assert.equal(insert.params[10], 0); // anomaly_flag
});

test("saveSensorReading: lonjakan ditandai anomali tetapi tetap disimpan", async () => {
    historyRows = stableHistory;

    const result = await saveSensorReading("ESP32-01", {
        ph: 7.1, temperature: 28, turbidity: 300, air_temperature: 28,
    });

    assert.equal(result.anomaly.is_anomaly, true);
    assert.equal(result.anomaly_flag, true);
    assert.equal(result.water_class, 4);
});

test("createLabSample: menyimpan sampel valid", async () => {
    const r = await createLabSample(
        { ph: 7, temperature: 28, turbidity: 4, lab_class: 2, notes: "uji lab A" },
        3
    );

    assert.equal(r.id, 5);
});

test("createLabSample: menolak lab_class tidak valid & nilai di luar rentang", async () => {
    await assert.rejects(
        () => createLabSample({ ph: 7, temperature: 28, turbidity: 4, lab_class: 9 }, 1),
        (e) => e.statusCode === 400 && /lab_class/.test(e.details.join())
    );
    await assert.rejects(
        () => createLabSample({ ph: 99, temperature: 28, turbidity: 4, lab_class: 2 }, 1),
        (e) => e.statusCode === 400
    );
});

test("createLabSample: mengambil nilai dari reading_id", async () => {
    readingRows = [{ id: 10, device_id: 1, ph: "7.2", temperature: "28.1", turbidity: "3.5" }];

    await createLabSample({ reading_id: 10, lab_class: 1 }, 1);

    const insert = calls.filter((c) => /INSERT INTO lab_samples/.test(c.sql)).pop();
    assert.equal(insert.params[0], 1); // device_id
    assert.equal(insert.params[1], 10); // reading_id
    assert.equal(insert.params[2], 7.2);
});

test("getForecast: tren turbidity naik memproyeksikan kelas lebih buruk", async () => {
    // fakeExecute mengembalikan baris terbaru-dulu; getForecast membaliknya
    historyRows = Array.from({ length: 20 }, (_, i) => ({
        ph: 7.1, temperature: 28, turbidity: 80 - i * 3, // terbaru = paling kecil
    }));

    const f = await getForecast("turbidity", 6);

    assert.equal(f.enough_data, true);
    assert.ok(f.trend_per_step > 0, "tren harus naik (data kronologis menaik)");
    assert.ok(f.projected_class.water_class >= 3);
});

test("getForecast: menolak parameter tak dikenal", async () => {
    await assert.rejects(() => getForecast("oksigen"), (e) => e.statusCode === 400);
});

test("API key: hash SHA-256 baru valid, key lain ditolak", async () => {
    const key = generateApiKey();
    const hash = await hashApiKey(key);

    assert.match(hash, /^sha256\$/);
    assert.equal(await verifyApiKey(key, hash), true);
    assert.equal(await verifyApiKey(generateApiKey(), hash), false);
});

test("API key: hash bcrypt lama tetap diterima (tanpa daftar ulang perangkat)", async () => {
    const key = generateApiKey();
    const legacy = await bcrypt.hash(key, 4);

    assert.equal(await verifyApiKey(key, legacy), true);
    assert.equal(await verifyApiKey("salah", legacy), false);
});
