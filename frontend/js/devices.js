
// =====================================
// 1. AUTENTIKASI DAN IDENTITAS PENGGUNA
// =====================================

const token = localStorage.getItem("token");
const storedUser = localStorage.getItem("user");

if (!token || !storedUser) {
    window.location.href = "../login.html";
}

let currentUser = null;

try {
    currentUser = JSON.parse(storedUser);

    document.getElementById("userName").textContent =
        currentUser.username || "Pengguna";

    const role = (currentUser.role || "").toLowerCase();

    document.getElementById("userRole").textContent =
        role === "admin" ? "Administrator" :
        role === "operator" ? "Operator" :
        "Pengguna";

    document.querySelector(".user-avatar").textContent =
        (currentUser.username || "P").charAt(0).toUpperCase();

} catch (error) {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "../login.html";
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
// 3. FORMAT TANGGAL
// =====================================

function formatDeviceDate(dateString) {
    if (!dateString) return "Belum pernah online";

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
// 4. TAMPILKAN PESAN
// =====================================

function showDeviceMessage(message, type = "error") {
    const element = document.getElementById("deviceMessage");

    element.textContent = message;
    element.className = `device-message ${type}`;
}


// =====================================
// 5. UBAH STATUS PERANGKAT
// =====================================

async function updateDeviceStatus(deviceId, currentStatus) {
    const newStatus = !currentStatus;

    const action = newStatus ? "mengaktifkan" : "menonaktifkan";

    const confirmed = confirm(
        `Apakah kamu yakin ingin ${action} perangkat ini?`
    );

    if (!confirmed) return;

    try {
        const result = await apiRequest(
            `/devices/${deviceId}/status`,
            {
                method: "PATCH",
                headers: {
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    is_active: newStatus
                })
            }
        );

        if (!result.success) {
            throw new Error("Gagal memperbarui status perangkat.");
        }

        await loadDevices();

        showDeviceMessage(
            result.message || "Status perangkat berhasil diperbarui.",
            "success"
        );

    } catch (error) {
        console.error("Gagal mengubah status perangkat:", error);
        showDeviceMessage(error.message);
    }
}


// =====================================
// 5. TAMPILKAN DAFTAR PERANGKAT
// =====================================

function displayDevices(devices) {
    const tableBody = document.getElementById("devicesTableBody");

    tableBody.innerHTML = "";

    // Hitung ringkasan perangkat
    const activeCount = devices.filter(
        device => device.is_active === true
    ).length;

    const inactiveCount = devices.length - activeCount;

    document.getElementById("totalDevices").textContent =
        devices.length;

    document.getElementById("activeDevices").textContent =
        activeCount;

    document.getElementById("inactiveDevices").textContent =
        inactiveCount;

    if (devices.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="7">Belum ada perangkat terdaftar.</td>
            </tr>
        `;
        return;
    }

    devices.forEach((device, index) => {
        const row = document.createElement("tr");

        const cells = [
            index + 1,
            device.device_name || "-",
            device.device_code || "-",
            device.location || "-"
        ];

        cells.forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = value;
            row.appendChild(cell);
        });

        // Status perangkat
        const statusCell = document.createElement("td");
        const statusBadge = document.createElement("span");

        statusBadge.className = device.is_active
            ? "device-status active"
            : "device-status inactive";

        statusBadge.textContent = device.is_active
            ? "AKTIF"
            : "NONAKTIF";

        statusCell.appendChild(statusBadge);
        row.appendChild(statusCell);

        // Koneksi realtime (online/offline)
        const connCell = document.createElement("td");
        const connBadge = document.createElement("span");

        const online = device.online === true;

        connBadge.className = `conn-badge ${online ? "online" : "offline"}`;
        connBadge.textContent = online ? "ONLINE" : "OFFLINE";
        connCell.appendChild(connBadge);

        const signal = online ? DeviceStatus.signalText(device.last_rssi) : null;

        if (signal) {
            const sub = document.createElement("small");
            sub.className = "conn-sub";
            sub.textContent = signal;
            connCell.appendChild(sub);
        }

        row.appendChild(connCell);

        // Waktu terakhir online
        const lastSeenCell = document.createElement("td");
        lastSeenCell.textContent =
            formatDeviceDate(device.last_seen);

        row.appendChild(lastSeenCell);

        
        // Aksi perangkat
        const actionCell = document.createElement("td");
            
        if (currentUser.role?.toLowerCase() === "admin") {
            const actionButton = document.createElement("button");
        
            actionButton.className = device.is_active
                ? "device-action-button deactivate"
                : "device-action-button activate";
        
            actionButton.textContent = device.is_active
                ? "Nonaktifkan"
                : "Aktifkan";
        
            actionButton.addEventListener("click", () => {
                updateDeviceStatus(device.id, device.is_active);
            });
        
            actionCell.appendChild(actionButton);
        
        } else {
            const actionText = document.createElement("span");
        
            actionText.className = "device-action-info";
            actionText.textContent = "Hanya admin";
        
            actionCell.appendChild(actionText);
        }
        
        row.appendChild(actionCell);
        
        tableBody.appendChild(row);
    });
}

// =====================================
// 6. AMBIL DATA PERANGKAT DARI API
// =====================================

async function loadDevices(silent = false) {
    const refreshButton = document.getElementById("refreshDevices");

    if (!silent) {
        refreshButton.disabled = true;
        refreshButton.textContent = "Memuat...";
    }

    try {
        const result = await apiRequest("/devices", {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        if (!result.success || !Array.isArray(result.data)) {
            throw new Error("Format data perangkat tidak valid.");
        }

        displayDevices(result.data);

        if (!silent) {
            showDeviceMessage(
                "Data perangkat berhasil dimuat.",
                "success"
            );
        }

    } catch (error) {
        console.error("Gagal mengambil perangkat:", error);

        if (!silent) {
            showDeviceMessage(error.message);
        }

    } finally {
        if (!silent) {
            refreshButton.disabled = false;
            refreshButton.textContent = "↻ Muat Ulang";
        }
    }
}

// =====================================
// 7. TOMBOL MUAT ULANG
// =====================================

document.getElementById("refreshDevices").addEventListener(
    "click",
    () => loadDevices()
);

// Muat data pertama kali + perbarui otomatis tiap 5 detik (status online/offline)
if (token && currentUser) {
    loadDevices();

    setInterval(() => {
        if (!document.hidden) loadDevices(true);
    }, 5000);
}
