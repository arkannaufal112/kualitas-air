/**
 * Koneksi PostgreSQL (Supabase).
 *
 * Konfigurasi lewat env:
 *   DATABASE_URL  - connection string Supabase. Untuk Vercel (serverless) pakai
 *                   "Transaction pooler" (port 6543), bukan koneksi langsung.
 *   DB_SSL        - "true"/"false". Default true bila DATABASE_URL diisi.
 *   DB_POOL_MAX   - jumlah koneksi per instance (default 2 di Vercel, 10 lokal).
 *
 * Tanpa DATABASE_URL dipakai DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME
 * (Postgres lokal).
 *
 * "pg" baru dimuat saat query pertama (lazy) agar modul lain tetap bisa
 * di-require dalam tes tanpa database.
 */
require("dotenv").config();

const { createAdapter } = require("./pg-adapter");

let adapter = null;

function getAdapter() {
    if (adapter) {
        return adapter;
    }

    const pg = require("pg");

    // BIGINT (int8) -> Number, supaya id & COUNT(*) berupa angka seperti sebelumnya
    pg.types.setTypeParser(20, (value) => Number(value));

    const useUrl = Boolean(process.env.DATABASE_URL);

    const ssl =
        (process.env.DB_SSL ?? String(useUrl)) === "true"
            ? { rejectUnauthorized: false }
            : false;

    const config = useUrl
        ? { connectionString: process.env.DATABASE_URL }
        : {
              host: process.env.DB_HOST || "localhost",
              port: Number(process.env.DB_PORT || 5432),
              user: process.env.DB_USER,
              password: process.env.DB_PASSWORD,
              database: process.env.DB_NAME,
          };

    const pool = new pg.Pool({
        ...config,
        ssl,
        max: Number(process.env.DB_POOL_MAX || (process.env.VERCEL ? 2 : 10)),
        idleTimeoutMillis: 10000,
        connectionTimeoutMillis: 10000,
    });

    pool.on("error", (error) => {
        console.error("Kesalahan koneksi database (idle):", error.message);
    });

    adapter = createAdapter(pool);

    return adapter;
}

module.exports = {
    execute: (sql, params) => getAdapter().execute(sql, params),
    getConnection: () => getAdapter().getConnection(),
    end: async () => {
        if (adapter) {
            await adapter.end();
            adapter = null;
        }
    },
};
