
require("dotenv").config();

const http = require("http");
const app = require("./app");

const {
    initializeSocket
} = require("./config/socket");

const PORT = Number(process.env.PORT || 3000);

// Membuat HTTP server
const server = http.createServer(app);

// Menginisialisasi Socket.IO
initializeSocket(server);

// Menjalankan server
server.listen(PORT, "0.0.0.0", () => {
    console.log("====================================");
    console.log(" WATER QUALITY MONITORING API");
    console.log("====================================");
    console.log(`Server berjalan di port ${PORT}`);
    console.log(`Local: http://localhost:${PORT}`);
    console.log(`Health: http://localhost:${PORT}/api/health`);
    console.log(`Socket.IO: aktif`);
    console.log("====================================");
});
