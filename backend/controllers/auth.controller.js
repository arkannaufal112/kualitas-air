const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const pool = require("../config/database");
const { createAuditLog } = require("../services/audit.service");

// Audit tidak boleh menggagalkan proses login
async function recordAudit(data) {
    try {
        await createAuditLog(data);
    } catch (error) {
        console.error("Gagal menyimpan audit log:", error.message);
    }
}

async function login(req, res, next) {
    try {
        const { username, password } = req.body ?? {};

        if (
            typeof username !== "string" ||
            typeof password !== "string" ||
            username.trim() === "" ||
            password === ""
        ) {
            return res.status(400).json({
                success: false,
                message: "Username dan password wajib diisi",
            });
        }

        const cleanUsername = username.trim();

        const [users] = await pool.execute(
            `SELECT id, username, password_hash, role
             FROM users
             WHERE username = ?
             LIMIT 1`,
            [cleanUsername]
        );

        // Username tidak ditemukan
        if (users.length === 0) {
            await recordAudit({
                username: cleanUsername,
                action: "LOGIN_FAILED",
                description: "Percobaan login dengan username yang tidak ditemukan",
                ipAddress: req.ip,
            });

            return res.status(401).json({
                success: false,
                message: "Username atau password salah",
            });
        }

        const user = users[0];

        const passwordValid = await bcrypt.compare(
            password,
            user.password_hash
        );

        // Password salah
        if (!passwordValid) {
            await recordAudit({
                userId: user.id,
                username: user.username,
                action: "LOGIN_FAILED",
                description: "Percobaan login dengan password yang salah",
                ipAddress: req.ip,
            });

            return res.status(401).json({
                success: false,
                message: "Username atau password salah",
            });
        }

        const token = jwt.sign(
            {
                id: user.id,
                username: user.username,
                role: user.role,
            },
            process.env.JWT_SECRET,
            {
                expiresIn: process.env.JWT_EXPIRES_IN || "1d",
                issuer: "water-quality-monitor",
            }
        );

        // Login berhasil
        await recordAudit({
            userId: user.id,
            username: user.username,
            action: "LOGIN_SUCCESS",
            description: `Pengguna berhasil login dengan role ${user.role}`,
            ipAddress: req.ip,
        });

        return res.status(200).json({
            success: true,
            message: "Login berhasil",
            data: {
                token,
                user: {
                    id: user.id,
                    username: user.username,
                    role: user.role,
                },
            },
        });
    } catch (error) {
        next(error);
    }
}

module.exports = { login };