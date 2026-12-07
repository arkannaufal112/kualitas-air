// =====================================
// TAMPILAN KELAS MUTU AIR (I - IV)
// Semua teks dari server dipasang lewat textContent (bukan innerHTML).
// =====================================

const WaterClass = (() => {
    const NUMERAL = { 1: "I", 2: "II", 3: "III", 4: "IV", 5: "> IV" };

    const PARAM_LABEL = {
        ph: "pH",
        temperature: "Suhu",
        turbidity: "Kekeruhan"
    };

    function make(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function list(title, items) {
        const box = make("div", "class-col");
        box.appendChild(make("p", "card-label", title));

        const ul = make("ul");
        (items || []).forEach((item) => ul.appendChild(make("li", "", item)));
        box.appendChild(ul);

        return box;
    }

    function shortLabel(reading) {
        const cls = reading?.water_class;
        return cls ? `Kelas ${NUMERAL[cls]}` : "-";
    }

    /** Menggambar rincian kelas ke dalam sebuah elemen. */
    function renderPanel(container, info) {
        container.replaceChildren();

        if (!info) {
            container.hidden = true;
            return;
        }

        container.hidden = false;
        container.className = `class-panel sev-${info.severity}`;

        const head = make("div", "class-head");
        head.appendChild(make("span", "class-pill", info.class_name));
        head.appendChild(make("strong", "", info.class_label));
        container.appendChild(head);

        container.appendChild(make("p", "class-desc", info.description));

        const grid = make("div", "class-grid");
        grid.appendChild(list("PERUNTUKAN", info.peruntukan));
        grid.appendChild(list("CONTOH", info.contoh));
        container.appendChild(grid);

        if (info.limiting_parameters?.length) {
            const box = make("div", "class-limiting");
            box.appendChild(
                make("p", "card-label", "PARAMETER PENENTU KELAS")
            );

            info.limiting_parameters.forEach((item) => {
                const unit = item.unit ? ` ${item.unit}` : "";
                box.appendChild(
                    make(
                        "p",
                        "",
                        `${PARAM_LABEL[item.parameter] || item.parameter} ` +
                        `${item.value}${unit} melampaui batas kelas sebelumnya ` +
                        `(${item.allowed_for_previous_class})`
                    )
                );
            });

            container.appendChild(box);
        }

        container.appendChild(make("p", "class-advice", info.saran));

        (info.warnings || []).forEach((warning) => {
            container.appendChild(make("p", "class-warning", `⚠ ${warning}`));
        });

        const air = info.reference_air_temperature;
        const airText = air
            ? ` Suhu udara acuan ${air.value} °C (${air.source}).`
            : "";

        container.appendChild(
            make("p", "class-disclaimer", `${info.disclaimer}${airText}`)
        );
    }

    /** Peringatan anomali + prediksi model ML (pembanding aturan). */
    function renderMl(reading) {
        const box = document.getElementById("mlInfo");
        if (!box) return;

        box.replaceChildren();
        box.hidden = false;

        const anomalyReasons = reading.anomaly?.reasons || [];

        if (reading.anomaly_flag) {
            box.appendChild(
                make("p", "class-warning",
                    "⚠ Pembacaan ini terdeteksi anomali, kelas di atas mungkin tidak dapat dipercaya. " +
                    anomalyReasons.map((r) => r.message).join(" "))
            );
        }

        if (reading.ml_class) {
            const percent = Math.round(Number(reading.ml_confidence) * 100);
            const same = reading.ml_class === reading.water_class;

            let text = `Model ML memprediksi ${reading.ml_class > 4 ? "Di Luar Kelas IV" : "Kelas " + NUMERAL[reading.ml_class]} ` +
                `(keyakinan ${percent}%). ` +
                (same ? "Sejalan dengan aturan." : "BERBEDA dari aturan: sebaiknya verifikasi dengan uji lab.");

            if (percent < 50) text += " Keyakinan rendah.";

            box.appendChild(make("p", same ? "class-desc" : "class-warning", text));
        } else {
            box.appendChild(
                make("p", "class-desc",
                    "Model ML belum aktif. Tambahkan sampel berlabel lab pada bagian Uji Sampel; model aktif otomatis setelah lolos uji mutu.")
            );
        }
    }

    /** Memperbarui kartu status utama berdasarkan kelas. */
    function applyToStatus(reading) {
        const info = reading?.class_info;
        const panel = document.getElementById("classPanel");

        if (!info) {
            if (panel) panel.hidden = true;
            return false;
        }

        const title = document.getElementById("qualityTitle");
        const description = document.getElementById("qualityDescription");
        const badge = document.getElementById("qualityBadge");

        title.textContent = `${info.class_name} — ${info.class_label}`;
        title.style.color = "";
        title.className = `sev-text-${info.severity}`;

        description.textContent =
            "Ditentukan oleh parameter terburuk dari pH, suhu, dan kekeruhan.";

        badge.textContent = info.class_name.toUpperCase();
        badge.className = `quality-badge sev-${info.severity}`;

        if (panel) renderPanel(panel, info);

        renderMl(reading);

        return true;
    }

    return { NUMERAL, shortLabel, renderPanel, applyToStatus };
})();
