
// =====================================
// 1. AUTENTIKASI DAN HAK AKSES
// =====================================

const token = localStorage.getItem("token");
const storedUser = localStorage.getItem("user");

let currentUser = null;

if (!token || !storedUser) {
    window.location.href = "../login.html";
} else {
    try {
        currentUser = JSON.parse(storedUser);

        if (currentUser.role?.toLowerCase() !== "admin") {
            alert("Halaman Audit Log hanya dapat diakses oleh admin.");
            window.location.href = "dashboard.html";
        } else {
            document.getElementById("userName").textContent =
                currentUser.username || "Pengguna";

            document.getElementById("userRole").textContent =
                "Administrator";

            document.querySelector(".user-avatar").textContent =
                (currentUser.username || "A").charAt(0).toUpperCase();
        }

    } catch (error) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        window.location.href = "../login.html";
    }
}

// =====================================
// 2. KONFIGURASI PAGINATION
// =====================================

const AUDIT_LIMIT = 20;

let currentOffset = 0;
let currentAuditLogs = [];
let totalAuditLogs = 0;
let hasNextPage = false;

// =====================================
// 3. LOGOUT
// =====================================

document.getElementById("logoutButton").addEventListener("click", () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    window.location.href = "../login.html";
});

// =====================================
// 4. FORMAT TANGGAL
// =====================================

function formatAuditDate(dateString) {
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
// 5. LABEL AKTIVITAS
// =====================================

function getActivityLabel(action) {
    const labels = {
        LOGIN_SUCCESS: "Login Berhasil",
        LOGIN_FAILED: "Login Gagal",
        DEVICE_STATUS_CHANGED: "Perubahan Status Perangkat"
    };

    return labels[action] || action || "Aktivitas Lainnya";
}

function getActivityClass(action) {
    const classes = {
        LOGIN_SUCCESS: "login-success",
        LOGIN_FAILED: "login-failed",
        DEVICE_STATUS_CHANGED: "device-changed"
    };

    return classes[action] || "activity-default";
}

// =====================================
// 6. PESAN STATUS
// =====================================

function showAuditMessage(message, type = "error") {
    const element = document.getElementById("auditMessage");

    element.textContent = message;
    element.className = `device-message ${type}`;
}

// =====================================
// 7. TAMPILKAN AUDIT LOG
// =====================================

function displayAuditLogs() {
    const tableBody = document.getElementById("auditLogsTableBody");
    const filterValue = document.getElementById("auditFilter").value;

    tableBody.innerHTML = "";

    // Filter berdasarkan data pada halaman aktif
    const filteredLogs = currentAuditLogs.filter(log => {
        return filterValue === "ALL" || log.action === filterValue;
    });

    document.getElementById("visibleAuditLogs").textContent =
        filteredLogs.length;

    if (filteredLogs.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="6">Tidak ada aktivitas yang sesuai filter.</td>
            </tr>
        `;
        return;
    }

    filteredLogs.forEach((log, index) => {
        const row = document.createElement("tr");

        const values = [
            currentOffset + index + 1,
            formatAuditDate(log.created_at),
            log.username || "-",
        ];

        values.forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = value;
            row.appendChild(cell);
        });

        // Badge aktivitas
        const actionCell = document.createElement("td");
        const badge = document.createElement("span");

        badge.className =
            `audit-badge ${getActivityClass(log.action)}`;

        badge.textContent = getActivityLabel(log.action);

        actionCell.appendChild(badge);
        row.appendChild(actionCell);

        // Deskripsi
        const descriptionCell = document.createElement("td");
        descriptionCell.textContent = log.description || "-";
        row.appendChild(descriptionCell);

        // IP Address
        const ipCell = document.createElement("td");
        ipCell.textContent = log.ip_address || "-";
        row.appendChild(ipCell);

        tableBody.appendChild(row);
    });
}

// =====================================
// 8. UPDATE INFORMASI PAGINATION
// =====================================

function updateAuditPagination() {
    const previousButton = document.getElementById("previousPage");
    const nextButton = document.getElementById("nextPage");

    const start = totalAuditLogs === 0 ? 0 : currentOffset + 1;

    const end = Math.min(
        currentOffset + currentAuditLogs.length,
        totalAuditLogs
    );

    document.getElementById("totalAuditLogs").textContent =
        totalAuditLogs;

    document.getElementById("paginationInfo").textContent =
        `Menampilkan ${start}–${end} dari ${totalAuditLogs} aktivitas`;

    previousButton.disabled = currentOffset === 0;
    nextButton.disabled = !hasNextPage;
}

// =====================================
// 9. AMBIL AUDIT LOG DARI API
// =====================================

async function loadAuditLogs() {
    const refreshButton = document.getElementById("refreshAuditLogs");

    refreshButton.disabled = true;
    refreshButton.textContent = "Memuat...";

    try {
        const result = await apiRequest(
            `/audit-logs?limit=${AUDIT_LIMIT}&offset=${currentOffset}`,
            {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        );

        if (
            !result.success ||
            !Array.isArray(result.data) ||
            !result.pagination
        ) {
            throw new Error("Format data Audit Log tidak valid.");
        }

        currentAuditLogs = result.data;
        totalAuditLogs = result.pagination.total;
        hasNextPage = result.pagination.hasNext;

        displayAuditLogs();
        updateAuditPagination();

        showAuditMessage(
            "Audit Log berhasil dimuat.",
            "success"
        );

    } catch (error) {
        console.error("Gagal mengambil Audit Log:", error);

        showAuditMessage(error.message);

        if (error.message.includes("403")) {
            alert("Akses ditolak. Halaman ini hanya untuk admin.");
            window.location.href = "dashboard.html";
        }

    } finally {
        refreshButton.disabled = false;
        refreshButton.textContent = "↻ Muat Ulang";
    }
}

// =====================================
// 10. EVENT FILTER
// =====================================

document.getElementById("auditFilter").addEventListener(
    "change",
    displayAuditLogs
);

// =====================================
// 11. EVENT PAGINATION
// =====================================

document.getElementById("previousPage").addEventListener("click", () => {
    if (currentOffset >= AUDIT_LIMIT) {
        currentOffset -= AUDIT_LIMIT;
        loadAuditLogs();
    }
});

document.getElementById("nextPage").addEventListener("click", () => {
    if (hasNextPage) {
        currentOffset += AUDIT_LIMIT;
        loadAuditLogs();
    }
});

// =====================================
// 12. MUAT ULANG
// =====================================

document.getElementById("refreshAuditLogs").addEventListener(
    "click",
    loadAuditLogs
);

// =====================================
// 13. MUAT DATA PERTAMA KALI
// =====================================

if (token && currentUser?.role?.toLowerCase() === "admin") {
    loadAuditLogs();
}
