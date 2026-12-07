/**
 * Mengekspor sampel lab ke CSV (untuk analisis di luar sistem / Python).
 * Pakai:  node backend/scripts/export-training-data.js > sampel_lab.csv
 */
require("dotenv").config();

const pool = require("../config/database");
const { getAllLabSamples } = require("../services/sample.service");

async function main() {
    const rows = await getAllLabSamples();

    console.log("ph,temperature,air_temperature,turbidity,lab_class");

    for (const r of rows) {
        console.log(
            [r.ph, r.temperature, r.air_temperature ?? "", r.turbidity, r.lab_class].join(",")
        );
    }
}

main()
    .catch((error) => {
        console.error("Ekspor gagal:", error.message);
        process.exitCode = 1;
    })
    .finally(() => pool.end());
