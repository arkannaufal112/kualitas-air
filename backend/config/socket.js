
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const { allowedOrigins } = require("./cors");

let io;

function initializeSocket(server) {
    io = new Server(server, {
        cors: {
            origin: allowedOrigins(),
            methods: ["GET", "POST"]
        }
    });

    // Hanya pengguna yang login (JWT valid) boleh menerima data realtime
    io.use((socket, next) => {
        try {
            const token = socket.handshake.auth?.token;

            if (!token) {
                return next(new Error("Token autentikasi diperlukan"));
            }

            socket.user = jwt.verify(token, process.env.JWT_SECRET, {
                issuer: "water-quality-monitor"
            });

            next();
        } catch (error) {
            next(new Error("Token tidak valid atau sudah kedaluwarsa"));
        }
    });

    io.on("connection", (socket) => {
        console.log(`Client terhubung: ${socket.id}`);

        socket.on("disconnect", (reason) => {
            console.log(
                `Client terputus: ${socket.id} (${reason})`
            );
        });
    });

    console.log("Socket.IO berhasil diinisialisasi");

    return io;
}

function getIO() {
    if (!io) {
        throw new Error("Socket.IO belum diinisialisasi");
    }

    return io;
}

/** Mengirim update realtime; tidak melakukan apa-apa bila Socket.IO tidak aktif (mis. Vercel). */
function emitSensorUpdate(payload) {
    if (io) {
        io.emit("sensor:update", payload);
    }
}

module.exports = {
    initializeSocket,
    getIO,
    emitSensorUpdate
};
