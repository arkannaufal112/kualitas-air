const { getModelInfo } = require("../services/ml.service");

async function getMlStatus(req, res, next) {
    try {
        return res.status(200).json({
            success: true,
            data: { model: await getModelInfo() },
        });
    } catch (error) {
        next(error);
    }
}

module.exports = { getMlStatus };
