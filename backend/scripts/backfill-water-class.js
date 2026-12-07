/**
 * Mengisi kelas air untuk data lama (water_class masih NULL).
 * Suhu udara memakai AIR_TEMP_REFERENCE / default 28 °C karena data lama
 * tidak menyimpan suhu udara.
 *
 * Pakai: node backend/scripts/backfill-water-class.js
 */
require("dotenv").config();

const pool = require("../config/database");
const { classifyWaterClass } = require("../services/water-class.service");

async function backfill() {
    const [rows] = await pool.execute(
        `SELECT id, ph, temperature, turbidity
         FROM water_readings
         WHERE water_class IS NULL`
    );

    for (const row of rows) {
        const info = classifyWaterClass({
            ph: Number(row.ph),
            temperature: Number(row.temperature),
            turbidity: Number(row.turbidity),
        });

        await pool.execute(
            `UPDATE water_readings
             SET water_class = ?, class_details = ?
             WHERE id = ?`,
            [info.water_class, JSON.stringify(info), row.id]
        );
    }

    console.log(`Selesai. ${rows.length} data lama diberi kelas air.`);
}

backfill()
    .catch((error) => {
        console.error("Backfill gagal:", error.message);
        process.exitCode = 1;
    })
    .finally(() => pool.end());
