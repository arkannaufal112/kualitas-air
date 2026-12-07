
// =====================================
// 1. AUTENTIKASI DAN IDENTITAS PENGGUNA
// =====================================

const token = localStorage.getItem("token");
const storedUser = localStorage.getItem("user");

if (!token || !storedUser) {
    window.location.href = "../login.html";
} else {
    try {
        const user = JSON.parse(storedUser);

        document.getElementById("userName").textContent =
            user.username || "Pengguna";

        const role = (user.role || "").toLowerCase();

        document.getElementById("userRole").textContent =
            role === "admin" ? "Administrator" :
            role === "operator" ? "Operator" :
            "Pengguna";

        document.querySelector(".user-avatar").textContent =
            (user.username || "P").charAt(0).toUpperCase();

    } catch (error) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        window.location.href = "../login.html";
    }
}

// =====================================
// 2. LOGOUT
// =====================================

document.getElementById("logoutButton").addEventListener("click", () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    window.location.href = "../login.html";
});

// =====================================
// 3. FORMAT WAKTU
// =====================================

function formatDate(dateString) {
    if (!dateString) return "-";

    const date = new Date(dateString);

    if (Number.isNaN(date.getTime())) return "-";

    return date.toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });
}

// =====================================
// 4. TAMPILKAN DATA SENSOR
// =====================================

function displaySensorData(sensor) {

    document.getElementById("phValue").textContent =
        sensor.ph ?? "--";

    document.getElementById("temperatureValue").textContent =
        sensor.temperature ?? "--";

    document.getElementById("turbidityValue").textContent =
        sensor.turbidity ?? "--";

    // Status kualitas air
    const qualityTitle = document.getElementById("qualityTitle");
    const qualityDescription = document.getElementById("qualityDescription");
    const qualityBadge = document.getElementById("qualityBadge");

    const isSuitable = sensor.quality_status === "LAYAK";

    qualityTitle.textContent = isSuitable ? "Air Layak" : "Air Tidak Layak";

    qualityDescription.textContent = isSuitable
        ? "Seluruh parameter berada dalam rentang ambang batas sistem."
        : "Terdapat parameter kualitas air yang berada di luar ambang batas.";

    qualityTitle.style.color = isSuitable ? "#34d399" : "#f87171";

    qualityBadge.textContent = isSuitable ? "✓ LAYAK" : "✕ TIDAK LAYAK";

    qualityBadge.className = isSuitable
        ? "quality-badge"
        : "quality-badge not-suitable";

    // Kelas air I-IV (menimpa judul/lencana status bila data kelas tersedia)
    WaterClass.applyToStatus(sensor);

    // Waktu pembacaan terakhir
    document.getElementById("lastUpdateText").textContent =
        `Pembaruan: ${formatDate(sensor.created_at)}`;

    // Tabel pembacaan terbaru
    const tableBody = document.getElementById("latestReadingsBody");

    tableBody.innerHTML = "";

    const row = document.createElement("tr");

    const values = [
        formatDate(sensor.created_at),
        sensor.device_code,
        sensor.ph,
        `${sensor.temperature} °C`,
        `${sensor.turbidity} NTU`,
        sensor.quality_status,
        WaterClass.shortLabel(sensor)
    ];

    values.forEach((value, index) => {
        const cell = document.createElement("td");
        cell.textContent = value ?? "-";

        if (index === 6) {
            const status = document.createElement("span");

            status.className = sensor.quality_status === "LAYAK"
                ? "table-status"
                : "table-status not-suitable";

            status.textContent = sensor.quality_status || "-";

            cell.textContent = "";
            cell.appendChild(status);
        }

        row.appendChild(cell);
    });

    tableBody.appendChild(row);
}

// =====================================
// 5. AMBIL DATA DARI BACKEND
// =====================================

async function loadLatestSensor() {

    try {
        const result = await apiRequest("/sensors/latest");

        if (!result.success || !result.data) {
            throw new Error("Data sensor tidak ditemukan.");
        }

        displaySensorData(result.data);

    } catch (error) {
        console.error("Gagal mengambil data sensor:", error);

        document.getElementById("lastUpdateText").textContent =
            "Gagal mengambil data sensor.";
    }
}

// =====================================
// 6. JALANKAN PEMBARUAN OTOMATIS
// =====================================

if (token && storedUser) {
    loadLatestSensor();
}


// =====================================
// 7. GRAFIK MONITORING CHART.JS
// =====================================

let sensorChart = null;

const chartFilter = document.getElementById("chartFilter");

const chartConfig = {
    ph: {
        label: "pH Air",
        color: "#22d3ee",
        unit: "pH"
    },
    temperature: {
        label: "Suhu Air",
        color: "#fb923c",
        unit: "°C"
    },
    turbidity: {
        label: "Turbidity",
        color: "#34d399",
        unit: "NTU"
    }
};

// Membuat grafik
function createSensorChart(labels, values, parameter, forecast = null) {
    const config = chartConfig[parameter];

    const canvas = document.getElementById("sensorChart");

    if (!canvas || !window.Chart) {
        console.error("Chart.js atau elemen canvas tidak ditemukan.");
        return;
    }

    if (sensorChart) {
        sensorChart.destroy();
    }

    // Garis putus-putus = prakiraan tren ML (Holt), tersambung dari titik terakhir
    const forecastDatasets = [];

    if (forecast && values.length > 0) {
        forecastDatasets.push({
            label: "Prakiraan tren (ML)",
            data: [
                ...Array(values.length - 1).fill(null),
                values[values.length - 1],
                ...forecast.forecast.map((item) => item.value)
            ],
            borderColor: "#fbbf24",
            borderDash: [6, 4],
            borderWidth: 2,
            fill: false,
            tension: 0.2,
            pointRadius: 3
        });
    }

    sensorChart = new Chart(canvas, {
        type: "line",

        data: {
            labels: forecast
                ? [...labels, ...forecast.forecast.map((item) => `+${item.step}`)]
                : labels,
            datasets: [{
                label: config.label,
                data: values,
                borderColor: config.color,
                backgroundColor: `${config.color}20`,
                borderWidth: 2,
                fill: true,
                tension: 0.35,
                pointRadius: 4,
                pointHoverRadius: 6
            }, ...forecastDatasets]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            interaction: {
                intersect: false,
                mode: "index"
            },

            plugins: {
                legend: {
                    labels: {
                        color: "#cbd5e1"
                    }
                },

                tooltip: {
                    callbacks: {
                        label: (context) =>
                            `${context.dataset.label}: ${context.parsed.y} ${config.unit}`
                    }
                }
            },

            scales: {
                x: {
                    ticks: {
                        color: "#94a3b8",
                        maxRotation: 0,
                        autoSkip: true
                    },
                    grid: {
                        color: "rgba(148, 163, 184, 0.08)"
                    }
                },

                y: {
                    beginAtZero: false,
                    ticks: {
                        color: "#94a3b8"
                    },
                    grid: {
                        color: "rgba(148, 163, 184, 0.08)"
                    }
                }
            }
        }
    });
}

// Cache riwayat (terbaru dulu) & prakiraan, agar update realtime tidak
// memicu request ke server setiap beberapa detik (menghindari rate limit).
let historyCache = [];
const forecastCache = {};
const FORECAST_REFRESH_MS = 60000;

async function getForecastCached(parameter) {
    const cached = forecastCache[parameter];

    if (cached && Date.now() - cached.at < FORECAST_REFRESH_MS) {
        return cached.data;
    }

    let data = null;

    try {
        const result = await apiRequest(
            `/sensors/forecast?parameter=${encodeURIComponent(parameter)}&steps=6`
        );

        data = result.data?.enough_data ? result.data : null;
    } catch (error) {
        console.warn("Prakiraan tidak tersedia:", error.message);
    }

    forecastCache[parameter] = { at: Date.now(), data };

    return data;
}

// Mengambil riwayat sensor dari backend

async function loadSensorHistory(parameter = "ph") {
    try {
        const result = await apiRequest(
            "/sensors/history?page=1&limit=20",
            {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        );

        if (!result.success || !Array.isArray(result.data)) {
            throw new Error("Format riwayat sensor tidak valid.");
        }

        historyCache = result.data;
        await renderHistory(parameter);

    } catch (error) {
        console.error("Gagal mengambil riwayat sensor:", error);
    }
}

// Menggambar grafik + tabel dari cache (tanpa request jaringan)
async function renderHistory(parameter) {
    try {
        const readings = historyCache;

        // Grafik: urutkan dari data lama ke terbaru
        const chronologicalReadings = [...readings].reverse();

        const labels = chronologicalReadings.map(reading => {
            const date = new Date(reading.created_at);

            return date.toLocaleTimeString("id-ID", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit"
            });
        });

        const values = chronologicalReadings.map(reading =>
            Number(reading[parameter])
        );

        const forecast = await getForecastCached(parameter);

        createSensorChart(labels, values, parameter, forecast);

        const note = document.getElementById("forecastNote");

        note.textContent = forecast
            ? `Prakiraan: ${forecast.projected_class.note} Perkiraan kelas: ${forecast.projected_class.class_name} (${forecast.projected_class.class_label}).`
            : "Prakiraan tren akan muncul setelah ada minimal 3 pembacaan.";

        // Tabel: tampilkan data terbaru terlebih dahulu
        const tableBody = document.getElementById("latestReadingsBody");

        tableBody.innerHTML = "";

        if (readings.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="8">Belum ada riwayat sensor.</td>
                </tr>
            `;
            return;
        }

        readings.forEach(reading => {
            const row = document.createElement("tr");

            const values = [
                formatDate(reading.created_at),
                reading.device_code || "-",
                reading.ph ?? "-",
                reading.temperature != null
                    ? `${reading.temperature} °C` : "-",
                reading.turbidity != null
                    ? `${reading.turbidity} NTU` : "-"
            ];

            values.forEach(value => {
                const cell = document.createElement("td");
                cell.textContent = value;
                row.appendChild(cell);
            });

            // Kolom status
            const statusCell = document.createElement("td");
            const statusBadge = document.createElement("span");

            const isSuitable = reading.quality_status === "LAYAK";

            statusBadge.className = isSuitable
                ? "table-status"
                : "table-status not-suitable";

            statusBadge.textContent = reading.quality_status || "-";

            statusCell.appendChild(statusBadge);
            row.appendChild(statusCell);

            // Kolom kelas air
            const classCell = document.createElement("td");
            classCell.textContent = WaterClass.shortLabel(reading);
            row.appendChild(classCell);

            tableBody.appendChild(row);
        });

    } catch (error) {
        console.error("Gagal mengambil riwayat sensor:", error);
    }
}


// Ganti grafik ketika parameter dipilih
chartFilter.addEventListener("change", () => {
    loadSensorHistory(chartFilter.value);
});

// Muat grafik pertama kali
loadSensorHistory(chartFilter.value);

// =====================================
// 8. PEMBARUAN OTOMATIS (POLLING)
// =====================================
// Backend di Vercel (serverless) tidak dapat menahan koneksi Socket.IO, jadi
// dashboard menanyakan data terbaru secara berkala. Satu request ringan tiap
// POLL_MS; dijeda saat tab tidak terlihat agar hemat kuota fungsi.

// Pemicu utama = status koneksi (device-status.js, tiap 5 dtk): begitu ESP32
// mengirim pembacaan baru (latest_reading_id berubah) data langsung diambil.
// Interval 30 dtk hanya cadangan bila status gagal dimuat.

const POLL_FALLBACK_MS = 30000;
let lastReadingId = null;
let lastSeenReadingId = null;

async function pollSensor() {
    if (document.hidden) {
        return;
    }

    try {
        const result = await apiRequest("/sensors/history?page=1&limit=20");

        if (!result.success || !Array.isArray(result.data) || result.data.length === 0) {
            return;
        }

        historyCache = result.data;

        const newest = result.data[0];

        // Kartu status hanya digambar ulang bila ada pembacaan baru
        if (newest.id !== lastReadingId) {
            lastReadingId = newest.id;
            displaySensorData(newest);
        }

        await renderHistory(chartFilter.value);

    } catch (error) {
        console.error("Gagal memperbarui data:", error);

        document.getElementById("lastUpdateText").textContent =
            "Gagal memperbarui: " + error.message;
    }
}

setInterval(pollSensor, POLL_FALLBACK_MS);

// Setiap hasil status baru: ambil data bila ada pembacaan baru + redupkan kartu saat offline
document.addEventListener("devicestatus", (event) => {
    const devices = event.detail.devices || [];

    const newestId = devices.reduce(
        (max, device) => Math.max(max, device.latest_reading_id || 0),
        0
    );

    if (newestId && newestId !== lastSeenReadingId) {
        lastSeenReadingId = newestId;
        pollSensor();
    }
});

// Kartu sensor diredupkan (data lama) selama ESP32 offline
function syncOfflineState() {
    const grid = document.getElementById("sensorGrid");

    if (!grid) return;

    const snapshot = DeviceStatus.get();

    const anyOnline = snapshot ? snapshot.devices.some(DeviceStatus.isOnline) : true;

    grid.classList.toggle("is-offline", !anyOnline);
    document.getElementById("qualityBadge")?.closest(".quality-section")
        ?.classList.toggle("is-offline", !anyOnline);
}

setInterval(syncOfflineState, 1000);

// Segera segarkan saat tab kembali dibuka
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
        pollSensor();
    }
});


// =====================================
// 9. UJI SAMPEL LANGSUNG (kelas terdeteksi seketika)
// =====================================

const sampleForm = document.getElementById("sampleForm");
const sampleMessage = document.getElementById("sampleMessage");
const sampleResult = document.getElementById("sampleResult");
const sampleButton = document.getElementById("sampleButton");

sampleForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const read = (id) => {
        const raw = document.getElementById(id).value.trim();
        return raw === "" ? null : Number(raw);
    };

    const payload = {
        ph: read("samplePh"),
        temperature: read("sampleTemperature"),
        turbidity: read("sampleTurbidity")
    };

    const airTemperature = read("sampleAirTemperature");

    if (airTemperature !== null) {
        payload.air_temperature = airTemperature;
    }

    if (Object.values(payload).some((value) => value === null || Number.isNaN(value))) {
        sampleMessage.textContent = "Isi pH, suhu, dan kekeruhan dengan angka yang valid.";
        sampleResult.hidden = true;
        return;
    }

    sampleButton.disabled = true;
    sampleMessage.textContent = "Mendeteksi...";

    try {
        const result = await apiRequest("/sensors/classify", {
            method: "POST",
            body: JSON.stringify(payload)
        });

        sampleMessage.textContent = "";
        WaterClass.renderPanel(sampleResult, result.data);


    } catch (error) {
        sampleResult.hidden = true;
        sampleMessage.textContent = error.details
            ? `${error.message}: ${error.details.join("; ")}`
            : error.message;
    } finally {
        sampleButton.disabled = false;
    }
});


// =====================================
// 10. STATUS MODEL RANDOM FOREST
// =====================================

const mlStatusText = document.getElementById("mlStatusText");

async function loadMlStatus() {
    try {
        const { data } = await apiRequest("/ml/status");
        const model = data.model;

        if (model.active) {
            mlStatusText.textContent =
                `Random Forest aktif (${model.n_estimators} pohon, ${model.training_samples} data latih). ` +
                `Fitur: pH dan turbidity. Versi: ${model.version}.`;
        } else {
            mlStatusText.textContent = "Model Random Forest tidak tersedia.";
        }
    } catch (error) {
        mlStatusText.textContent = "Status model tidak dapat dimuat: " + error.message;
    }
}

loadMlStatus();
