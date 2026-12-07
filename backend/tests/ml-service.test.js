const test = require("node:test");
const assert = require("node:assert/strict");

const { predictWaterClass, getModelInfo, loadModel } = require("../services/ml.service");

test("model Random Forest tetap aktif tanpa database", async () => {
    const info = await getModelInfo();
    assert.equal(info.active, true);
    assert.equal(info.n_estimators, 300);
    assert.deepEqual(info.features, ["ph", "turbidity_ntu"]);
    assert.deepEqual(info.classes, [0, 1]);
    assert.equal((await loadModel()).version, "jakarta-rf-v1");
});

test("prediksi air dengan parameter terukur baik", () => {
    const result = predictWaterClass({ ph: 7.2, turbidity: 1.5 });
    assert.equal(result.ml_class, 1);
    assert.equal(result.model_label, "Memenuhi parameter terukur");
    assert.equal(result.confidence, 1);
});

test("prediksi perlu pemeriksaan untuk pH di luar rentang", () => {
    const result = predictWaterClass({ ph: 6, turbidity: 1 });
    assert.equal(result.ml_class, 0);
    assert.equal(result.model_label, "Perlu pemeriksaan");
    assert.ok(result.confidence > 0.5);
});

test("prediksi perlu pemeriksaan untuk turbidity tinggi", () => {
    const result = predictWaterClass({ ph: 7.2, turbidity: 5 });
    assert.equal(result.ml_class, 0);
});

test("fitur tidak valid tidak menghasilkan prediksi", () => {
    assert.equal(predictWaterClass({ ph: NaN, turbidity: 1 }), null);
});
