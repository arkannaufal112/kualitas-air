const test = require("node:test");
const assert = require("node:assert/strict");

const { createAdapter, toPgPlaceholders } = require("../config/pg-adapter");

// Pool "pg" tiruan: merekam query dan mengembalikan hasil yang diatur.
function fakePool(responder) {
    const log = [];
    const client = {
        query: async (text, values) => {
            log.push({ text, values });
            return responder(text, values);
        },
        release: () => log.push({ text: "RELEASE" }),
    };

    return { log, connect: async () => client, query: client.query, end: async () => {} };
}

test("Placeholder ? diterjemahkan menjadi $1, $2, ...", () => {
    assert.equal(
        toPgPlaceholders("SELECT * FROM t WHERE a = ? AND b = ? LIMIT ?"),
        "SELECT * FROM t WHERE a = $1 AND b = $2 LIMIT $3"
    );
});

test("SELECT: mengembalikan [rows, fields] seperti mysql2", async () => {
    const pool = fakePool(() => ({ rows: [{ id: 1 }], fields: [], rowCount: 1 }));
    const db = createAdapter(pool);

    const [rows] = await db.execute("SELECT id FROM users WHERE username = ?", ["a"]);

    assert.deepEqual(rows, [{ id: 1 }]);
    assert.equal(pool.log[0].text, "SELECT id FROM users WHERE username = $1");
});

test("INSERT: menambah RETURNING id dan mengembalikan insertId", async () => {
    const pool = fakePool(() => ({ rows: [{ id: "42" }], rowCount: 1 }));
    const db = createAdapter(pool);

    const [result] = await db.execute("INSERT INTO users (username) VALUES (?)", ["a"]);

    assert.equal(result.insertId, 42);
    assert.match(pool.log[0].text, /VALUES \(\$1\) RETURNING id$/);
});

test("INSERT yang sudah punya RETURNING tidak digandakan", async () => {
    const pool = fakePool(() => ({ rows: [{ id: 1 }], rowCount: 1 }));

    await createAdapter(pool).execute("INSERT INTO t (a) VALUES (?) RETURNING id", [1]);

    assert.equal((pool.log[0].text.match(/RETURNING/g) || []).length, 1);
});

test("INSERT ... ON CONFLICT DO NOTHING tanpa baris -> insertId 0", async () => {
    const pool = fakePool(() => ({ rows: [], rowCount: 0 }));

    const [result] = await createAdapter(pool).execute(
        "INSERT INTO t (a) VALUES (?) ON CONFLICT DO NOTHING", [1]
    );

    assert.equal(result.insertId, 0);
});

test("UPDATE/DELETE: affectedRows dari rowCount", async () => {
    const pool = fakePool(() => ({ rows: [], rowCount: 3 }));
    const db = createAdapter(pool);

    assert.equal((await db.execute("UPDATE t SET a = ?", [1]))[0].affectedRows, 3);
    assert.equal((await db.execute("DELETE FROM t WHERE id = ?", [1]))[0].affectedRows, 3);
});

test("Parameter undefined dikirim sebagai NULL", async () => {
    const pool = fakePool(() => ({ rows: [], rowCount: 0 }));

    await createAdapter(pool).execute("SELECT ?::text, ?::text", [undefined, "x"]);

    assert.deepEqual(pool.log[0].values, [null, "x"]);
});

test("Transaksi: BEGIN, query, COMMIT, RELEASE pada koneksi yang sama", async () => {
    const pool = fakePool(() => ({ rows: [], rowCount: 1 }));
    const conn = await createAdapter(pool).getConnection();

    await conn.beginTransaction();
    await conn.execute("UPDATE t SET a = ?", [1]);
    await conn.commit();
    conn.release();

    assert.deepEqual(pool.log.map((l) => l.text), ["BEGIN", "UPDATE t SET a = $1", "COMMIT", "RELEASE"]);
});
