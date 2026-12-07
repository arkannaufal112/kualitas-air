// Memberi atribut data-label pada setiap <td> dari <th> tabelnya, supaya tabel
// bisa tampil sebagai kartu di ponsel (lihat enhance.css). Dipantau otomatis
// karena baris tabel dibuat ulang oleh JavaScript.
(() => {
    function label(table) {
        const heads = [...table.querySelectorAll("thead th")].map((th) => th.textContent.trim());

        table.querySelectorAll("tbody tr").forEach((row) => {
            [...row.children].forEach((cell, index) => {
                if (cell.tagName === "TD" && !cell.hasAttribute("colspan") && heads[index]) {
                    if (cell.dataset.label !== heads[index]) cell.dataset.label = heads[index];
                }
            });
        });
    }

    function init() {
        document.querySelectorAll(".table-wrapper table").forEach((table) => {
            label(table);

            const body = table.querySelector("tbody");
            if (body) new MutationObserver(() => label(table)).observe(body, { childList: true });
        });
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
})();
