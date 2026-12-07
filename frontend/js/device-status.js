// =====================================
// STATUS KONEKSI ESP32 (ONLINE / OFFLINE)
// Backend di Vercel tidak bisa menahan koneksi terbuka, jadi dashboard menanyakan
// /api/devices/status tiap beberapa detik. ESP32 mengirim heartbeat tiap 5 detik;
// bila tidak ada kabar > batas waktu server, perangkat tampil OFFLINE.
// Semua teks dipasang lewat textContent (bukan innerHTML).
// =====================================

const DeviceStatus = (() => {
    const POLL_MS = 5000;

    let snapshot = null;     // data terakhir dari server
    let fetchedAt = 0;       // kapan snapshot diambil (ms, jam klien)
    let failed = false;
    let busy = false;

    const $ = (id) => document.getElementById(id);

    function make(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function formatDuration(seconds) {
        if (seconds === null || seconds === undefined) return "-";
        if (seconds < 60) return `${Math.max(0, Math.round(seconds))} dtk`;
        if (seconds < 3600) return `${Math.floor(seconds / 60)} mnt`;
        if (seconds < 86400) {
            const h = Math.floor(seconds / 3600);
            const m = Math.floor((seconds % 3600) / 60);
            return m ? `${h} j ${m} mnt` : `${h} jam`;
        }
        return `${Math.floor(seconds / 86400)} hari`;
    }

    function signalText(rssi) {
        if (rssi === null || rssi === undefined) return null;
        const label = rssi >= -60 ? "Kuat" : rssi >= -75 ? "Sedang" : "Lemah";
        return `WiFi ${label} (${rssi} dBm)`;
    }

    // Umur kabar terakhir, dihitung lanjut di sisi klien di antara dua polling
    function secondsSince(device) {
        if (device.seconds_since_seen === null || device.seconds_since_seen === undefined) {
            return null;
        }
        return device.seconds_since_seen + (Date.now() - fetchedAt) / 1000;
    }

    // Online dihitung ulang di klien agar OFFLINE muncul tepat waktu walau polling terlambat
    function isOnline(device) {
        const age = secondsSince(device);
        return Boolean(device.is_active) && age !== null && age <= snapshot.online_timeout_s;
    }

    function setPill(state, text) {
        const pill = $("connPill");
        if (pill) {
            pill.className = `conn-pill ${state}`;
            const label = pill.querySelector(".conn-text");
            if (label) label.textContent = text;
        }

        const dot = $("sideDot");
        if (dot) dot.className = `status-dot ${state}`;

        const side = $("sideStatus");
        if (side) {
            side.textContent = text;
            side.className = `side-state ${state}`;
        }

        document.body.classList.toggle("is-online", state === "online");
        document.body.classList.toggle("is-offline", state === "offline");
    }

    function renderStrip() {
        const strip = $("deviceStrip");
        if (!strip || !snapshot) return;

        strip.replaceChildren();

        if (snapshot.devices.length === 0) {
            strip.appendChild(make("p", "strip-empty", "Belum ada perangkat terdaftar."));
            return;
        }

        snapshot.devices.forEach((device) => {
            const online = isOnline(device);
            const age = secondsSince(device);
            const state = !device.is_active ? "disabled" : online ? "online" : "offline";

            const chip = make("div", `device-chip ${state}`);
            chip.appendChild(make("span", `chip-dot ${state}`));

            const body = make("div", "chip-body");
            const title = make("div", "chip-title");
            title.appendChild(make("strong", "", device.device_name || device.device_code));
            title.appendChild(make("span", "chip-code", device.device_code));
            body.appendChild(title);

            let line;
            if (!device.is_active) {
                line = "Dinonaktifkan oleh admin";
            } else if (online) {
                line = "ESP32 menyala & terhubung";
            } else if (age === null) {
                line = "Belum pernah terhubung";
            } else {
                line = `ESP32 mati / terputus · terakhir aktif ${formatDuration(age)} lalu`;
            }
            body.appendChild(make("div", "chip-line", line));

            if (online) {
                const extras = [
                    signalText(device.last_rssi),
                    device.last_uptime_s !== null && device.last_uptime_s !== undefined
                        ? `Menyala ${formatDuration(device.last_uptime_s)}`
                        : null
                ].filter(Boolean);

                if (extras.length) body.appendChild(make("div", "chip-meta", extras.join(" · ")));
                if (device.last_fault) body.appendChild(make("div", "chip-fault", `⚠ ${device.last_fault}`));
            }

            chip.appendChild(body);
            chip.appendChild(make("span", `chip-state ${state}`,
                state === "online" ? "ONLINE" : state === "offline" ? "OFFLINE" : "NONAKTIF"));

            strip.appendChild(chip);
        });
    }

    function render() {
        if (failed && !snapshot) {
            setPill("unknown", "Tidak terhubung ke server");
            return;
        }

        if (!snapshot) {
            setPill("unknown", "Memeriksa...");
            return;
        }

        const total = snapshot.devices.length;
        const onlineCount = snapshot.devices.filter(isOnline).length;

        if (failed) {
            setPill("unknown", "Server tidak terjangkau");
        } else if (total === 0) {
            setPill("offline", "Belum ada perangkat");
        } else if (onlineCount > 0) {
            setPill("online", total > 1 ? `${onlineCount}/${total} perangkat online` : "ESP32 Online");
        } else {
            setPill("offline", total > 1 ? "Semua perangkat offline" : "ESP32 Offline");
        }

        renderStrip();
    }

    async function poll() {
        if (busy || document.hidden) return;
        busy = true;

        try {
            const result = await apiRequest("/devices/status");

            snapshot = result.data;
            fetchedAt = Date.now();
            failed = false;

            render();
            document.dispatchEvent(new CustomEvent("devicestatus", { detail: snapshot }));
        } catch (error) {
            failed = true;
            render();
        } finally {
            busy = false;
        }
    }

    function start() {
        if (!localStorage.getItem("token")) return;

        poll();
        setInterval(poll, POLL_MS);
        setInterval(render, 1000);     // hitung mundur "terakhir aktif ..." & OFFLINE tepat waktu

        document.addEventListener("visibilitychange", () => {
            if (!document.hidden) poll();
        });
    }

    start();

    return { poll, formatDuration, signalText, isOnline: (d) => (snapshot ? isOnline(d) : false), get: () => snapshot };
})();
