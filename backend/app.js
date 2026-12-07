
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");

const deviceRoutes = require("./routes/device.routes");
const sensorRoutes = require("./routes/sensor.routes");
const authRoutes = require("./routes/auth.routes");
const { apiLimiter } = require("./middleware/rate-limit.middleware");
const auditRoutes = require("./routes/audit.routes");
const sampleRoutes = require("./routes/sample.routes");
const mlRoutes = require("./routes/ml.routes");
const { allowedOrigins } = require("./config/cors");

const app = express();

// Di Vercel, request lewat proxy: percayai X-Forwarded-For agar IP klien benar
if (process.env.VERCEL) {
    app.set("trust proxy", 1);
}

// Security middleware
app.use(helmet());

// Mengizinkan request dari client
app.use(cors({ origin: allowedOrigins() }));

// Membaca request JSON
app.use(express.json({ limit: "10kb" }));

// Logging request HTTP
app.use(morgan("dev"));

app.use(apiLimiter);

// Data API selalu segar (status online/offline tidak boleh tertahan cache)
app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

// Endpoint informasi API
app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Water Quality Monitoring API berjalan",
        timestamp: new Date().toISOString()
    });
});

// Routing sensor
app.use("/api/sensors", sensorRoutes);

// Routing manajemen perangkat
app.use("/api/devices", deviceRoutes);

// Routing autentikasi
app.use("/api/auth", authRoutes);

app.use("/api/audit-logs", auditRoutes);

// Sampel berlabel lab (bahan latih ML)
app.use("/api/samples", sampleRoutes);

// Status & pelatihan model ML
app.use("/api/ml", mlRoutes);

// Endpoint jika route tidak ditemukan
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Endpoint tidak ditemukan"
    });
});

// Error handler
app.use((err, req, res, next) => {
    console.error("API Error:", err);

    res.status(err.status || 500).json({
        success: false,
        message: err.status ? err.message : "Terjadi kesalahan pada server"
    });
});

module.exports = app;
