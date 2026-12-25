// v6-e-train/controllers/simulator/simulatorTrainee.js - 受训（学员）视角接口控制器
// 只做参数提取与响应包装；学员身份取登录 Session（req.session.userId）

const service = require("../../services/simulatorTraineeService");

// ---------- 查询（Read）----------
// GET /api/simulator-trainee/treeview → 练习库树，练习节点携带 record（状态/教员池/实际教员）
async function treeview(req, res) {
    try {
        const userId = req.session?.userId;
        if (!userId) return res.status(401).json({ success: false, message: "未登录" });
        res.json({ success: true, data: await service.treeview(userId) });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
}

// ---------- 修改（Update）----------
// POST /api/simulator-trainee/instructor { record_id, instructor_id }
// 学员在 PENDING 记录的 available_teachers 池中选定实际教员，回填 instructor_id
async function chooseInstructor(req, res) {
    try {
        const userId = req.session?.userId;
        if (!userId) return res.status(401).json({ success: false, message: "未登录" });
        const { record_id, instructor_id } = req.body || {};
        if (!record_id || !instructor_id) {
            return res.status(400).json({ success: false, message: "缺少 record_id 或 instructor_id" });
        }
        res.json({ success: true, data: await service.chooseInstructor(userId, record_id, instructor_id) });
    } catch (err) {
        res.status(400).json({ success: false, message: err.message });
    }
}

module.exports = { treeview, chooseInstructor };
