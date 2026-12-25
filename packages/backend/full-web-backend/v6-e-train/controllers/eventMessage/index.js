// v6-e-train/controllers/eventMessage/index.js - 事件日志接口控制器（R）
// 只做参数提取与响应包装，业务逻辑在 service 层

const eventLog = require("../../services/eventLogService");

// ---------- 查询列表（Read）----------
// GET /api/event-logs?page=1&pageSize=20&action=login&keyword=张
async function list(req, res) {
    try {
        const { page, pageSize, action, keyword } = req.query;
        const data = await eventLog.listEvents({ page, pageSize, action, keyword });
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
}

module.exports = { list };
