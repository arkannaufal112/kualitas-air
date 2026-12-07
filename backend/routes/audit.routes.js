const express = require("express");
const router = express.Router();

const {
    getAuditLogsController,
} = require("../controllers/audit.controller");

const {
    authenticateToken,
    authorizeAdmin,
} = require("../middleware/auth.middleware");

// Semua endpoint audit hanya untuk admin
router.use(authenticateToken, authorizeAdmin);

router.get("/", getAuditLogsController);

module.exports = router;