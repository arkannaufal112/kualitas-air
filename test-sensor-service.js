require("dotenv").config();

const {
    saveSensorReading
} = require("./backend/services/sensor.service");

async function main() {
    try {
        const deviceCode = "ESP32-WATER-001";

        const sensorData = {
            ph: 7.2,
            temperature: 27.5,
            turbidity: 12.5
        };

        const result = await saveSensorReading(
            deviceCode,
            sensorData
        );

        console.log("\nData berhasil disimpan!");
        console.log(result);

    } catch (error) {
        console.error("Gagal menyimpan data:", error.message);
        process.exitCode = 1;
    } finally {
        const pool = require("./backend/config/database");
        await pool.end();
    }
}

main();