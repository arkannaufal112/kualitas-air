const express = require("express");
const router = express.Router();

const { getMlStatus } = require("../controllers/ml.controller");
const { authenticateToken } = require("../middleware/auth.middleware");

router.use(authenticateToken);
router.get("/status", getMlStatus);

// Model hasil penelitian bersifat tetap; pelatihan model lama dinonaktifkan.
router.post("/train", (req, res) => {
    return res.status(410).json({
        success: false,
        message: "Pelatihan ulang dinonaktifkan. Backend menggunakan model Random Forest hasil penelitian.",
    });
});

module.exports = router;
