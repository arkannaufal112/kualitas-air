
require("dotenv").config();

const bcrypt = require("bcrypt");
const readline = require("readline");
const pool = require("../config/database");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
});

function ask(question) {
    return new Promise((resolve) => {
        rl.question(question, resolve);
    });
}

async function createAdmin() {
    try {
        console.log("\n=== REGISTRASI ADMIN ===\n");

        const username = (await ask("Username admin: ")).trim();
        const password = await ask("Password admin: ");

        if (!/^[A-Za-z0-9_-]{3,50}$/.test(username)) {
            throw new Error(
                "Username harus 3-50 karakter dan hanya boleh berisi huruf, angka, _ atau -"
            );
        }

        if (password.length < 8) {
            throw new Error("Password minimal 8 karakter");
        }

        const [existing] = await pool.execute(
            "SELECT id FROM users WHERE username = ?",
            [username]
        );

        if (existing.length > 0) {
            throw new Error("Username sudah digunakan");
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const [result] = await pool.execute(
            `INSERT INTO users (username, password_hash, role)
             VALUES (?, ?, 'admin')`,
            [username, passwordHash]
        );

        console.log("\nAdmin berhasil dibuat!");
        console.log("ID:", result.insertId);
        console.log("Username:", username);
        console.log("Role: admin");

    } catch (error) {
        console.error("\nGagal membuat admin:", error.message);
        process.exitCode = 1;
    } finally {
        rl.close();
        await pool.end();
    }
}

createAdmin();
