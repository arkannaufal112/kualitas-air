
// Alamat backend:
//  - Produksi (HTTPS, mis. Vercel): API satu domain dengan halaman -> pakai origin halaman.
//  - Pengembangan lokal (HTTP): backend di port 3000 pada host yang sama.
//  - Atur manual bila perlu, sebelum api.js dimuat:  window.API_ORIGIN = "https://api.contoh.com";
const API_ORIGIN =
    window.API_ORIGIN ||
    (window.location.protocol === "https:"
        ? window.location.origin
        : window.location.protocol === "http:"
            ? `http://${window.location.hostname}:3000`
            : "http://localhost:3000");

const API_BASE_URL = `${API_ORIGIN}/api`;

async function apiRequest(endpoint, options = {}) {
    const token = localStorage.getItem("token");

    const headers = {
        "Content-Type": "application/json",
        ...options.headers,
    };

    // Otomatis sertakan JWT kecuali untuk proses login
    if (token && endpoint !== "/auth/login") {
        headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers,
    });

    const contentType = response.headers.get("content-type");
    let result = {};

    if (contentType && contentType.includes("application/json")) {
        result = await response.json();
    }

    // Token tidak valid atau kedaluwarsa
    if (response.status === 401 && endpoint !== "/auth/login") {
        localStorage.removeItem("token");
        localStorage.removeItem("user");

        window.location.href = window.location.pathname.includes("/pages/")
            ? "../login.html"
            : "login.html";

        throw new Error("Sesi login telah berakhir. Silakan login kembali.");
    }

    if (!response.ok) {
        const error = new Error(
            result.message || `HTTP Error ${response.status}`
        );
        error.details = result.errors || null;
        throw error;
    }

    return result;
}
