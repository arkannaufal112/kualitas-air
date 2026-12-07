
require("dotenv").config();

const pool = require("./backend/config/database");

const {
    getAllDevices,
    getDeviceById,
    updateDeviceStatus,
} = require("./backend/services/device.service");

async function testDeviceService() {
    try {
        console.log("\n=== TEST GET ALL DEVICES ===");

        const devices = await getAllDevices();
        console.log(devices);

        console.log("\n=== TEST GET DEVICE BY ID ===");

        const device = await getDeviceById(1);
        console.log(device);

        console.log("\n=== TEST UPDATE DEVICE STATUS ===");

        const updatedDevice = await updateDeviceStatus(1, true);
        console.log(updatedDevice);

    } catch (error) {
        console.error("Test gagal:", error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

testDeviceService();
