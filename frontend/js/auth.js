const loginForm = document.getElementById("loginForm");
const loginButton = document.getElementById("loginButton");
const buttonText = document.getElementById("buttonText");
const loginMessage = document.getElementById("loginMessage");

function showMessage(message, type = "error") {
    loginMessage.textContent = message;
    loginMessage.className = `message ${type}`;
}

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value;

    loginButton.disabled = true;
    buttonText.textContent = "Memproses...";
    loginMessage.className = "message";

    try {
        const result = await apiRequest("/auth/login", {
            method: "POST",
            body: JSON.stringify({
                username,
                password,
            }),
        });

        // Simpan JWT dan informasi pengguna
        localStorage.setItem("token", result.data.token);
        localStorage.setItem(
            "user",
            JSON.stringify(result.data.user)
        );

        showMessage("Login berhasil. Mengalihkan...", "success");

        setTimeout(() => {
            window.location.href = "pages/dashboard.html";
        }, 700);

    } catch (error) {
        showMessage(error.message);
    } finally {
        loginButton.disabled = false;
        buttonText.textContent = "Masuk ke Dashboard";
    }
});