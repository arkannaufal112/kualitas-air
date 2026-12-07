const bcrypt = require("bcrypt");
const pool = require("../config/database");

async function createOperator() {
    const username = process.argv[2];
    const password = process.env.OPERATOR_PASSWORD;

    try {
        if (!username || !/^[a-zA-Z0-9_]{3,50}$/.test(username)) {
            throw new Error(
                "Username wajib 3-50 karakter dan hanya boleh berisi huruf, angka, atau underscore."
            );
        }

        if (!password || password.length < 8) {
            throw new Error("Password wajib tersedia dan minimal 8 karakter.");
        }

        const [existingUsers] = await pool.execute(
            "SELECT id FROM users WHERE username = ? LIMIT 1",
            [username]
        );

        if (existingUsers.length > 0) {
            throw new Error("Username sudah digunakan.");
        }

        const passwordHash = await bcrypt.hash(password, 12);

        await pool.execute(
            `INSERT INTO users (username, password_hash, role)
             VALUES (?, ?, 'operator')`,
            [username, passwordHash]
        );

        console.log(`Akun operator "${username}" berhasil dibuat.`);
    } catch (error) {
        console.error("Gagal membuat akun operator:", error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

createOperator();