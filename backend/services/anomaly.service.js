/**
 * Tahap 1 ML - deteksi anomali / sensor bermasalah (tanpa data berlabel).
 *
 * Metode: statistik robust (median + MAD) pada jendela riwayat per perangkat,
 * ditambah aturan fisik (lonjakan tidak masuk akal, nilai macet, kode galat
 * khas DS18B20). Pembacaan anomali TETAP disimpan, hanya diberi tanda agar
 * operator tahu klasifikasinya mungkin tidak dapat dipercaya.
 */

const PARAMETERS = ["ph", "temperature", "turbidity"];

// Perubahan maksimum yang masuk akal antara dua pembacaan berurutan.
const MAX_STEP = { ph: 1.5, temperature: 5, turbidity: 150 };

// Lantai simpangan baku agar air yang sangat stabil tidak memicu alarm palsu.
const MIN_SIGMA = { ph: 0.1, temperature: 0.5, turbidity: 1 };

const Z_LIMIT = 6;
const MIN_HISTORY_FOR_Z = 8;
const STUCK_RUN = 10;

function median(values) {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);

    return sorted.length % 2
        ? sorted[mid]
        : (sorted[mid - 1] + sorted[mid]) / 2;
}

function robustSigma(values, center) {
    const mad = median(values.map((v) => Math.abs(v - center)));
    return 1.4826 * mad;
}

/**
 * @param {object} current  {ph,temperature,turbidity}
 * @param {object[]} history  pembacaan sebelumnya, TERBARU DULU
 */
function detectAnomaly(current, history = []) {
    const reasons = [];
    let score = 0;

    // Kode galat DS18B20: 85.0 = nilai reset saat daya, -127 = tidak terbaca
    if (current.temperature === 85) {
        reasons.push({
            parameter: "temperature",
            rule: "sensor_error",
            value: 85,
            message:
                "Suhu tepat 85,0 °C adalah nilai reset DS18B20 (bukan suhu air asli): periksa catu daya/pull-up sensor.",
        });
    }

    for (const parameter of PARAMETERS) {
        const value = Number(current[parameter]);
        const past = history
            .map((row) => Number(row[parameter]))
            .filter(Number.isFinite);

        // 1. Lonjakan terhadap pembacaan sebelumnya
        if (past.length > 0) {
            const jump = Math.abs(value - past[0]);

            if (jump > MAX_STEP[parameter]) {
                reasons.push({
                    parameter,
                    rule: "lonjakan",
                    value,
                    message: `${parameter} melonjak ${jump.toFixed(2)} dari pembacaan sebelumnya (batas wajar ${MAX_STEP[parameter]}).`,
                });
                score = Math.max(score, jump / MAX_STEP[parameter]);
            }
        }

        // 2. Penyimpangan dari pola (z-score robust)
        if (past.length >= MIN_HISTORY_FOR_Z) {
            const center = median(past);
            const sigma = Math.max(
                robustSigma(past, center),
                MIN_SIGMA[parameter]
            );
            const z = Math.abs(value - center) / sigma;

            if (z > Z_LIMIT) {
                reasons.push({
                    parameter,
                    rule: "menyimpang",
                    value,
                    message: `${parameter} menyimpang jauh dari pola terbaru (z=${z.toFixed(1)}).`,
                });
                score = Math.max(score, z);
            }
        }

        // 3. Nilai macet (persis sama berkali-kali) - bukan untuk suhu,
        //    karena DS18B20 beresolusi kasar dan wajar stabil.
        if (parameter !== "temperature" && past.length >= STUCK_RUN - 1) {
            const run = [value, ...past.slice(0, STUCK_RUN - 1)];

            if (run.every((v) => v === run[0])) {
                reasons.push({
                    parameter,
                    rule: "macet",
                    value,
                    message: `${parameter} tidak berubah dalam ${STUCK_RUN} pembacaan berturut-turut: sensor mungkin macet.`,
                });
            }
        }
    }

    return {
        is_anomaly: reasons.length > 0,
        score: Number(score.toFixed(2)),
        reasons,
    };
}

module.exports = { detectAnomaly };
