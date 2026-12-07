/**
 * Klasifikasi kelas mutu air (Kelas I - IV) dari pH, suhu, dan kekeruhan.
 *
 * Acuan: baku mutu air sungai & sejenisnya, PP 22/2021 Lampiran VI
 * (pH 6-9; suhu deviasi 3/3/3/5 °C
 * terhadap suhu udara).
 *
 * PENTING - keterbatasan yang sengaja ditampilkan ke pengguna:
 *  - Hanya 4 parameter yang diukur. Bakteri (coliform/E. coli), logam berat,
 *    BOD/COD, DO, amonia, dsb. TIDAK terdeteksi oleh sensor ini.
 *  - Kekeruhan (NTU) bukan parameter resmi PP 22/2021 (yang resmi adalah TSS
 *    mg/L). Batas NTU di bawah adalah ASUMSI TEKNIS dan harus dikalibrasi
 *    dengan uji laboratorium pada sumber air yang dipantau.
 *  - Karena pH sama (6-9) untuk semua kelas, pembeda Kelas II/III praktis
 *    hanya kekeruhan. Di sinilah model ML (lihat rencana) paling membantu.
 *
 * Aturan keputusan: kelas akhir = kelas TERBURUK dari semua parameter
 * (prinsip "parameter pembatas"). Nilai yang melewati batas Kelas IV
 * dilaporkan sebagai kelas 5 ("Melebihi Kelas IV"), bukan dipaksa jadi IV.
 */

const MAX_CLASS = 4;
const OUT_OF_CLASS = 5;

const ROMAN = { 1: "I", 2: "II", 3: "III", 4: "IV" };

const DEFAULT_AIR_TEMPERATURE = 28; // °C, ubah lewat env AIR_TEMP_REFERENCE

/** Batas tiap parameter per kelas. */
const CLASS_LIMITS = {
    // Kelas I memakai 6,5-8,5 (selaras threshold lama / air minum),
    // Kelas II-IV memakai 6-9 sesuai PP 22/2021.
    ph: {
        unit: "",
        type: "range",
        classes: { 1: [6.5, 8.5], 2: [6, 9], 3: [6, 9], 4: [6, 9] },
    },
    // ASUMSI TEKNIS (bukan angka resmi) - kalibrasi dengan lab.
    turbidity: {
        unit: "NTU",
        type: "max",
        classes: { 1: 5, 2: 25, 3: 100, 4: 400 },
        assumption: true,
    },
    // Deviasi dari suhu udara (PP 22/2021: 3 untuk I-III, 5 untuk IV).
    temperature: {
        unit: "°C",
        type: "deviation",
        classes: { 1: 3, 2: 3, 3: 3, 4: 5 },
    },
};

/** Keterangan tiap kelas (sesuai klasifikasi yang diminta). */
const CLASS_DEFINITIONS = {
    1: {
        code: 1,
        name: "Kelas I",
        label: "Sangat Bersih / Layak Minum (indikasi)",
        severity: "success",
        description:
            "Tingkat kemurnian tertinggi; berdasarkan parameter sensor tidak ada indikasi pencemaran.",
        peruntukan: [
            "Air baku untuk diolah menjadi air minum",
            "Keperluan domestik lain yang mensyaratkan mutu yang sama",
        ],
        contoh: [
            "Air pegunungan alami yang belum terjamah limbah",
            "Air sumur dalam di kawasan lindung",
        ],
        saran:
            "Indikasi baik. Sebelum diminum langsung, tetap lakukan uji mikrobiologi (E. coli/coliform) di laboratorium.",
    },
    2: {
        code: 2,
        name: "Kelas II",
        label: "Bersih / Waspada untuk Dikonsumsi Langsung",
        severity: "info",
        description:
            "Masih tergolong baik, tetapi tidak disarankan langsung diminum tanpa penyaringan atau perebusan yang tepat.",
        peruntukan: [
            "Prasarana/sarana rekreasi air (mis. berenang)",
            "Pembudidayaan ikan air tawar",
            "Peternakan",
            "Mengairi pertanaman",
        ],
        contoh: [
            "Air sungai bagian hulu yang jauh dari pabrik",
            "Danau wisata yang terjaga kebersihannya",
        ],
        saran:
            "Jangan diminum langsung. Saring dan rebus sampai mendidih sebelum dikonsumsi.",
    },
    3: {
        code: 3,
        name: "Kelas III",
        label: "Tercemar Ringan",
        severity: "warning",
        description:
            "Kualitas mulai menurun akibat aktivitas manusia; hanya untuk keperluan non-konsumsi manusia.",
        peruntukan: [
            "Pembudidayaan ikan air tawar (jenis yang lebih tahan)",
            "Peternakan",
            "Irigasi pertanian",
        ],
        contoh: [
            "Sungai di pinggiran kota/pedesaan yang menerima limbah rumah tangga skala kecil (mis. air bekas cucian)",
        ],
        saran:
            "Tidak untuk dikonsumsi manusia. Telusuri sumber pencemar di sekitar lokasi.",
    },
    4: {
        code: 4,
        name: "Kelas IV",
        label: "Tercemar Berat / Limbah",
        severity: "danger",
        description:
            "Kandungan polutan tinggi; berbahaya jika bersentuhan langsung dengan kulit maupun dikonsumsi hewan ternak.",
        peruntukan: [
            "Mengairi pertanaman tertentu yang tahan zat kimia",
            "Keperluan industri (mis. air pendingin mesin)",
        ],
        contoh: ["Sungai di kawasan industri"],
        saran:
            "Hindari kontak langsung dan jangan dipakai untuk ternak. Lakukan uji laboratorium lengkap.",
    },
    5: {
        code: 5,
        name: "Di Luar Kelas IV",
        label: "Melebihi Baku Mutu Kelas IV",
        severity: "critical",
        description:
            "Salah satu parameter melewati batas Kelas IV sehingga tidak memenuhi baku mutu kelas mana pun.",
        peruntukan: ["Tidak memenuhi peruntukan kelas mana pun"],
        contoh: ["Air limbah mentah atau sumber tercemar sangat berat"],
        saran:
            "Jangan digunakan. Pastikan sensor terpasang benar (probe terendam, kabel tidak lepas), lalu lakukan uji ulang dan uji laboratorium.",
    },
};

const DISCLAIMER =
    "Hasil bersifat indikatif dari 3 parameter (pH, suhu, kekeruhan). " +
    "Bakteri patogen, logam berat, BOD/COD, dan DO tidak terdeteksi; " +
    "penetapan kelas resmi memerlukan uji laboratorium.";

function getAirTemperature(options = {}) {
    const fromOptions = Number(options.airTemperature);

    if (
        options.airTemperature !== undefined &&
        options.airTemperature !== null &&
        Number.isFinite(fromOptions)
    ) {
        return { value: fromOptions, source: "sensor" };
    }

    const fromEnv = Number(process.env.AIR_TEMP_REFERENCE);

    if (process.env.AIR_TEMP_REFERENCE && Number.isFinite(fromEnv)) {
        return { value: fromEnv, source: "konfigurasi" };
    }

    return { value: DEFAULT_AIR_TEMPERATURE, source: "default" };
}

/** Kelas terendah (terbaik) yang masih memenuhi parameter ini; 5 jika tidak ada. */
function classifyParameter(parameter, value, airTemperature) {
    const limit = CLASS_LIMITS[parameter];

    for (let cls = 1; cls <= MAX_CLASS; cls++) {
        const bound = limit.classes[cls];
        let ok;

        if (limit.type === "range") {
            ok = value >= bound[0] && value <= bound[1];
        } else if (limit.type === "max") {
            ok = value <= bound;
        } else {
            ok = Math.abs(value - airTemperature) <= bound;
        }

        if (ok) {
            return cls;
        }
    }

    return OUT_OF_CLASS;
}

function describeLimit(parameter, cls, airTemperature) {
    const limit = CLASS_LIMITS[parameter];

    if (cls > MAX_CLASS) {
        cls = MAX_CLASS;
    }

    const bound = limit.classes[cls];

    if (limit.type === "range") {
        return `${bound[0]} - ${bound[1]}`;
    }

    if (limit.type === "max") {
        return `maks ${bound} ${limit.unit}`;
    }

    return `${airTemperature - bound} - ${airTemperature + bound} ${limit.unit} (suhu udara ${airTemperature} °C ± ${bound})`;
}

/** Peringatan kemungkinan sensor bermasalah (bukan bagian penentuan kelas). */
function buildWarnings(data) {
    const warnings = [];

    if (data.ph <= 0.1 || data.ph >= 13.9) {
        warnings.push(
            "pH berada di ujung rentang sensor: probe pH mungkin lepas atau perlu kalibrasi."
        );
    }

    if (data.turbidity === 0) {
        warnings.push(
            "Kekeruhan bernilai 0: periksa sensor kekeruhan (air jernih sempurna jarang terjadi)."
        );
    }

    return warnings;
}

/**
 * Menentukan kelas air dari satu pembacaan sensor.
 *
 * @param {{ph:number, temperature:number, turbidity:number}} data
 * @param {{airTemperature?:number}} options
 */
function classifyWaterClass(data, options = {}) {
    const air = getAirTemperature(options);

    const parameterClasses = {};
    const detail = [];

    for (const parameter of Object.keys(CLASS_LIMITS)) {
        const value = Number(data[parameter]);
        const cls = classifyParameter(parameter, value, air.value);

        parameterClasses[parameter] = cls;
        detail.push({ parameter, value, class_reached: cls });
    }

    const waterClass = Math.max(...Object.values(parameterClasses));

    // Parameter pembatas = parameter yang menentukan kelas akhir.
    // Untuk Kelas I tidak ada pembatas.
    const limitingParameters =
        waterClass === 1
            ? []
            : detail
                  .filter((item) => item.class_reached === waterClass)
                  .map((item) => {
                      const limit = CLASS_LIMITS[item.parameter];
                      const previous = Math.max(1, waterClass - 1);

                      return {
                          parameter: item.parameter,
                          value: item.value,
                          unit: limit.unit,
                          class_reached: waterClass,
                          allowed_for_previous_class: describeLimit(
                              item.parameter,
                              previous,
                              air.value
                          ),
                      };
                  });

    const definition = CLASS_DEFINITIONS[waterClass];

    return {
        water_class: waterClass,
        class_numeral: waterClass > MAX_CLASS ? "> IV" : ROMAN[waterClass],
        class_name: definition.name,
        class_label: definition.label,
        severity: definition.severity,
        description: definition.description,
        peruntukan: definition.peruntukan,
        contoh: definition.contoh,
        saran: definition.saran,
        drinkable_indication: waterClass === 1,
        parameter_classes: parameterClasses,
        limiting_parameters: limitingParameters,
        warnings: buildWarnings(data),
        reference_air_temperature: {
            value: air.value,
            source: air.source,
        },
        method: "rule-based PP 22/2021 (3 parameter terukur)",
        turbidity_limits_are_assumptions: true,
        disclaimer: DISCLAIMER,
    };
}

module.exports = {
    CLASS_LIMITS,
    CLASS_DEFINITIONS,
    classifyWaterClass,
};
