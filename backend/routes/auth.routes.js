const express = require("express");
const router = express.Router();

const { login } = require("../controllers/auth.controller");
const { loginLimiter } = require("../middleware/rate-limit.middleware");

// Login maksimal 5 permintaan dalam 15 menit per IP
router.post("/login", loginLimiter, login);

module.exports = router;