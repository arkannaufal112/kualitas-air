/**
 * Uji sambungan & kesiapan database (jalankan SEBELUM deploy / saat ada masalah).
 * Pakai:  npm run db:check
 */
require("dotenv").config();

const pool = require("../config/database");

const REQUIRED_TABLES = [
    "users", "devices", "thresholds", "water_readings",
    "audit_logs", "lab_samples", "ml_models",
];

let failed = 0;

function report(ok, label, detail = "") {
    if (!ok) failed++;
    console.log(`${ok ? "✔" : "✘"} ${label}${detail ? " - " + detail : ""}`);
}

async function main() {
    // 1. Koneksi
    try {
        const [rows] = await pool.execute("SELECT current_database() AS db, version() AS version");
        report(true, "Koneksi database", `${rows[0].db} (${rows[0].version.split(",")[0]})`);
    } catch (error) {
        report(false, "Koneksi database", error.message);
        console.log("\nPeriksa DATABASE_URL (pakai Transaction pooler Supabase, port 6543), password, dan DB_SSL.");
        return;
    }

    // 2. Tabel
    const [tables] = await pool.execute(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'"
    );
    const present = new Set(tables.map((row) => row.table_name));

    for (const table of REQUIRED_TABLES) {
        report(present.has(table), `Tabel ${table}`, present.has(table) ? "" : "belum ada - jalankan database/supabase_schema.sql");
    }

    if (REQUIRED_TABLES.some((table) => !present.has(table))) return;

    // 3. Data awal
    const [thresholds] = await pool.execute("SELECT COUNT(*) AS total FROM thresholds");
    report(
    thresholds[0].total === 3,
    "Threshold awal (3 parameter)",
    `ditemukan ${thresholds[0].total}`
);

    const [admins] = await pool.execute("SELECT COUNT(*) AS total FROM users WHERE role = 'admin'");
    report(admins[0].total > 0, "Akun admin", admins[0].total > 0 ? "" : "belum ada - jalankan node backend/scripts/create-admin.js");

    const [devices] = await pool.execute("SELECT COUNT(*) AS total FROM devices");
    report(devices[0].total > 0, "Perangkat terdaftar", `${devices[0].total}`);

    const [keyed] = await pool.execute("SELECT COUNT(*) AS total FROM devices WHERE api_key_hash IS NOT NULL");
    report(keyed[0].total > 0, "Perangkat ber-API key", keyed[0].total > 0 ? "" : "jalankan node backend/scripts/register-device-key.js KODE_PERANGKAT");

    // 4. Uji tulis + transaksi + insertId (dibatalkan lewat ROLLBACK, tidak meninggalkan data)
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();
        const [result] = await connection.execute(
            "INSERT INTO audit_logs (user_id, username, action, description, ip_address) VALUES (?, ?, ?, ?, ?)",
            [null, "db-check", "DB_CHECK", "uji tulis (dibatalkan)", "127.0.0.1"]
        );
        report(result.insertId > 0, "Uji tulis + insertId + transaksi", `id sementara ${result.insertId}`);
        await connection.rollback();
    } catch (error) {
        await connection.rollback();
        report(false, "Uji tulis + transaksi", error.message);
    } finally {
        connection.release();
    }

    // 5. Kolom JSONB
    try {
        const [cols] = await pool.execute(
            `SELECT column_name FROM information_schema.columns
             WHERE table_name = 'water_readings' AND column_name IN ('water_class','class_details','ml_class','anomaly_flag','anomaly_details')`
        );
        report(cols.length === 5, "Kolom kelas air/ML di water_readings", `${cols.length}/5`);
    } catch (error) {
        report(false, "Kolom water_readings", error.message);
    }
}

main()
    .catch((error) => {
        failed++;
        console.error("db-check gagal:", error.message);
    })
    .finally(async () => {
        await pool.end();
        console.log(failed === 0 ? "\nSEMUA PEMERIKSAAN LULUS" : `\n${failed} pemeriksaan GAGAL`);
        process.exitCode = failed === 0 ? 0 : 1;
    });
