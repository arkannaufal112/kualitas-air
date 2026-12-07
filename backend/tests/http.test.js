const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const jwt = require("jsonwebtoken");
const { io: ioClient } = require("socket.io-client");

process.env.JWT_SECRET = "rahasia-untuk-tes";

let labRows = [];
const audits = [];

function fakeExecute(sql, params = []) {
    assert.equal((sql.match(/\?/g) || []).length, params.length, sql.slice(0, 50));

    if (/FROM ml_models/.test(sql)) return [[]];
    if (/INSERT INTO audit_logs/.test(sql)) { audits.push(params); return [{ insertId: 1 }]; }
    if (/INSERT INTO lab_samples/.test(sql)) return [{ insertId: 11 }];
    if (/DELETE FROM lab_samples/.test(sql)) return [{ affectedRows: params[0] === 11 ? 1 : 0 }];
    if (/FROM lab_samples/.test(sql)) return [labRows];
    throw new Error("Query tidak dikenal: " + sql.slice(0, 60));
}

const dbPath = require.resolve("../config/database");
require.cache[dbPath] = {
    id: dbPath, filename: dbPath, loaded: true,
    exports: { execute: async (s, p) => fakeExecute(s, p) },
};

const app = require("../app");
const { initializeSocket } = require("../config/socket");

const sign = (role) =>
    jwt.sign({ id: 7, username: "u-" + role, role }, process.env.JWT_SECRET, {
        issuer: "water-quality-monitor", expiresIn: "5m",
    });

const server = http.createServer(app);
initializeSocket(server);

let base;
test.before(async () => {
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

const call = (method, path, token, body) =>
    fetch(base + path, {
        method,
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    });

const good = { ph: 7, temperature: 28, turbidity: 4, lab_class: 2 };

test("POST /samples tanpa token -> 401", async () => {
    assert.equal((await call("POST", "/api/samples", null, good)).status, 401);
});

test("POST /samples oleh operator -> 201 dan tercatat di audit", async () => {
    const r = await call("POST", "/api/samples", sign("operator"), good);

    assert.equal(r.status, 201);
    assert.equal((await r.json()).data.id, 11);
    assert.ok(audits.some((a) => a[2] === "LAB_SAMPLE_CREATE"));
});

test("POST /samples dengan lab_class salah -> 400 + rincian", async () => {
    const r = await call("POST", "/api/samples", sign("operator"), { ...good, lab_class: 7 });
    const j = await r.json();

    assert.equal(r.status, 400);
    assert.match(j.errors.join(), /lab_class/);
});

test("DELETE /samples hanya admin", async () => {
    assert.equal((await call("DELETE", "/api/samples/11", sign("operator"))).status, 403);
    assert.equal((await call("DELETE", "/api/samples/11", sign("admin"))).status, 200);
    assert.equal((await call("DELETE", "/api/samples/12", sign("admin"))).status, 404);
});

test("POST /ml/train dinonaktifkan agar model penelitian tidak tertimpa", async () => {
    const r = await call("POST", "/api/ml/train", sign("admin"));
    const j = await r.json();
    assert.equal(r.status, 410);
    assert.match(j.message, /dinonaktifkan/i);
});

test("GET /ml/status melaporkan model Random Forest penelitian aktif", async () => {
    const j = await (await call("GET", "/api/ml/status", sign("operator"))).json();

    assert.equal(j.data.model.active, true);
    assert.equal(j.data.model.n_estimators, 300);
    assert.deepEqual(j.data.model.features, ["ph", "turbidity_ntu"]);
    assert.deepEqual(j.data.model.classes, [0, 1]);
});

test("POST /sensors/classify bekerja & GET /sensors/forecast butuh login", async () => {
    const r = await call("POST", "/api/sensors/classify", sign("operator"),
        { ph: 7, temperature: 28, turbidity: 3, air_temperature: 28 });

    assert.equal((await r.json()).data.water_class, 1);
    assert.equal((await call("GET", "/api/sensors/forecast")).status, 401);
});

const connect = (token) =>
    new Promise((resolve) => {
        const socket = ioClient(base, { transports: ["websocket"], auth: token ? { token } : {}, reconnection: false });
        socket.on("connect", () => { socket.close(); resolve("connected"); });
        socket.on("connect_error", (e) => { socket.close(); resolve(e.message); });
    });

test("Socket.IO: tanpa token ditolak, token valid diterima, token palsu ditolak", async () => {
    assert.match(await connect(null), /Token autentikasi diperlukan/);
    assert.match(await connect("palsu"), /tidak valid/);
    assert.equal(await connect(sign("operator")), "connected");
});
