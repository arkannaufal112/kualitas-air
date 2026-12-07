
require("dotenv").config();

const pool = require("../config/database");

const {
    generateApiKey,
    hashApiKey,
} = require("../utils/device-key.util");

async function registerDeviceKey() {
    const deviceCode = process.argv[2];

    if (!deviceCode) {
        console.error(
            "Gunakan: node backend/scripts/register-device-key.js DEVICE_CODE"
        );
        process.exitCode = 1;
        return;
    }

    const apiKey = generateApiKey();
    const apiKeyHash = await hashApiKey(apiKey);

    const [result] = await pool.execute(
        `UPDATE devices
         SET api_key_hash = ?
         WHERE device_code = ?`,
        [apiKeyHash, deviceCode]
    );

    if (result.affectedRows === 0) {
        console.error("Perangkat tidak ditemukan:", deviceCode);
        process.exitCode = 1;
        return;
    }

    console.log("\nAPI Key berhasil dibuat!");
    console.log("Device Code:", deviceCode);
    console.log("API Key:", apiKey);
    console.log("\nSimpan API Key ini dengan aman.");
    console.log("API Key tidak akan ditampilkan kembali.");

}

registerDeviceKey()
    .catch((error) => {
        console.error("Gagal membuat API Key:", error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await pool.end();
    });
