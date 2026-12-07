const crypto = require("crypto");
const bcrypt = require("bcrypt");

const PREFIX = "sha256$";

/**
 * Membuat API Key acak (256-bit).
 */
function generateApiKey() {
    return crypto.randomBytes(32).toString("hex");
}

/**
 * Hash API Key. Key ini acak 256-bit (bukan kata sandi buatan manusia),
 * sehingga SHA-256 sudah aman dan ~1000x lebih ringan daripada bcrypt
 * (penting karena ESP32 mengirim data terus-menerus).
 */
async function hashApiKey(apiKey) {
    const digest = crypto.createHash("sha256").update(apiKey).digest("hex");
    return PREFIX + digest;
}

/**
 * Verifikasi. Hash bcrypt lama ("$2...") tetap diterima, jadi perangkat yang
 * sudah terdaftar tidak perlu didaftarkan ulang.
 */
async function verifyApiKey(apiKey, hashedApiKey) {
    if (typeof hashedApiKey !== "string") {
        return false;
    }

    if (hashedApiKey.startsWith(PREFIX)) {
        const expected = Buffer.from(hashedApiKey.slice(PREFIX.length), "hex");
        const actual = crypto.createHash("sha256").update(String(apiKey)).digest();

        return (
            expected.length === actual.length &&
            crypto.timingSafeEqual(expected, actual)
        );
    }

    return bcrypt.compare(apiKey, hashedApiKey);
}

module.exports = {
    generateApiKey,
    hashApiKey,
    verifyApiKey,
};
