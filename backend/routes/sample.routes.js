const express = require("express");
const router = express.Router();

const {
    addSample,
    getSamples,
    removeSample,
} = require("../controllers/sample.controller");

const {
    authenticateToken,
    authorizeAdmin,
} = require("../middleware/auth.middleware");

router.use(authenticateToken);

// Admin & operator boleh menambah dan melihat sampel lab
router.post("/", addSample);
router.get("/", getSamples);

// Hanya admin yang boleh menghapus
router.delete("/:id", authorizeAdmin, removeSample);

module.exports = router;
