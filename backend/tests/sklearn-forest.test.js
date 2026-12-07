const test = require("node:test");
const assert = require("node:assert/strict");
const { predict } = require("../ml/sklearn-forest");
const fixture = require("./fixtures/sklearn-reference.json");

test("JavaScript Random Forest cocok dengan sklearn pada 106 titik uji", () => {
    for (let i = 0; i < fixture.vectors.length; i++) {
        const actual = predict(fixture.vectors[i]);
        const expected = fixture.expected[i];
        assert.equal(actual.label, expected.class, `kelas berbeda pada sampel ${i}`);
        for (let c = 0; c < expected.proba.length; c++) {
            assert.ok(
                Math.abs(actual.probabilities[c] - expected.proba[c]) < 1e-9,
                `probabilitas berbeda pada sampel ${i}, kelas ${c}`
            );
        }
    }
});
