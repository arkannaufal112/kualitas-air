/**
 * Adaptor PostgreSQL dengan antarmuka mirip mysql2/promise, sehingga seluruh
 * service (pool.execute, getConnection + transaksi) tidak perlu ditulis ulang.
 *
 * Terjemahan otomatis:
 *   - placeholder  ?            -> $1, $2, ...
 *   - INSERT ...               -> ditambah "RETURNING id"; hasilnya {insertId}
 *   - UPDATE / DELETE          -> {affectedRows}
 *   - SELECT                   -> [rows, fields]
 *
 * Fungsi ini sengaja tidak meng-import "pg" supaya bisa diuji tanpa database.
 */

function toPgPlaceholders(sql) {
    let index = 0;
    return sql.replace(/\?/g, () => `$${++index}`);
}

async function runQuery(client, sql, params = []) {
    let text = toPgPlaceholders(sql);
    const isInsert = /^\s*INSERT\s/i.test(text);
    const isWrite = /^\s*(UPDATE|DELETE)\s/i.test(text);

    if (isInsert && !/\bRETURNING\b/i.test(text)) {
        text += " RETURNING id";
    }

    // pg menolak undefined; samakan perilakunya dengan NULL
    const values = params.map((value) => (value === undefined ? null : value));

    const result = await client.query(text, values);

    if (isInsert) {
        return [
            {
                insertId: result.rows[0] ? Number(result.rows[0].id) : 0,
                affectedRows: result.rowCount,
            },
            undefined,
        ];
    }

    if (isWrite) {
        return [{ affectedRows: result.rowCount }, undefined];
    }

    return [result.rows, result.fields];
}

function createAdapter(pgPool) {
    return {
        execute: (sql, params) => runQuery(pgPool, sql, params),

        async getConnection() {
            const client = await pgPool.connect();

            return {
                execute: (sql, params) => runQuery(client, sql, params),
                beginTransaction: () => client.query("BEGIN"),
                commit: () => client.query("COMMIT"),
                rollback: () => client.query("ROLLBACK"),
                release: () => client.release(),
            };
        },

        end: () => pgPool.end(),
    };
}

module.exports = { createAdapter, toPgPlaceholders, runQuery };
