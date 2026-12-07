
const jwt = require("jsonwebtoken");

function authenticateToken(req, res, next) {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                success: false,
                message: "Token autentikasi diperlukan",
            });
        }

        const token = authHeader.split(" ")[1];

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            {
                issuer: "water-quality-monitor",
            }
        );

        req.user = {
            id: decoded.id,
            username: decoded.username,
            role: decoded.role,
        };

        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Token tidak valid atau sudah kedaluwarsa",
        });
    }
}

/**
 * Memastikan pengguna memiliki role admin.
 */
function authorizeAdmin(req, res, next) {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({
            success: false,
            message: "Akses ditolak. Hanya admin yang diizinkan.",
        });
    }

    next();
}

module.exports = {
    authenticateToken,
    authorizeAdmin,
};
