
const { io } = require("socket.io-client");

// Socket.IO kini memerlukan JWT:  TEST_TOKEN=<token login> node test-socket.js
const socket = io("http://localhost:3000", {
    transports: ["websocket"],
    auth: { token: process.env.TEST_TOKEN }
});

socket.on("connect", () => {
    console.log("Berhasil terhubung ke Socket.IO!");
    console.log("Socket ID:", socket.id);
});

// Mendengarkan pembaruan data sensor
socket.on("sensor:update", (data) => {
    console.log("\n================================");
    console.log("DATA SENSOR REALTIME DITERIMA");
    console.log("================================");

    console.log(JSON.stringify(data, null, 2));
});

socket.on("connect_error", (error) => {
    console.error("Koneksi gagal:", error.message);
});

socket.on("disconnect", (reason) => {
    console.log("Terputus dari server:", reason);
});
