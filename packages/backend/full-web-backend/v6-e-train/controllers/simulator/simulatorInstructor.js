// v6-e-train/controllers/simulator/simulatorInstructor.js - 带培（教员）视角接口控制器
// 只做参数提取与响应包装；教员身份取登录 Session（req.session.userId）

const service = require("../../services/simulatorInstructorService");

// ---------- 查询（Read）----------
// GET /api/simulator-instructor/treeview → 练习库树，练习节点携带 record/records（分配给本人的带培记录）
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
// PUT /api/simulator-instructor/evaluation { record_id, scores, recordText, signatures, allScored }
// 教员保存评分到 instructor_evaluation；allScored=true → 状态推进到 COMPLETED
async function saveEvaluation(req, res) {
    try {
        const userId = req.session?.userId;
        if (!userId) return res.status(401).json({ success: false, message: "未登录" });
        const { record_id, scores, recordText, signatures, all_scored } = req.body || {};
        if (!record_id) return res.status(400).json({ success: false, message: "缺少 record_id" });
        res.json({
            success: true,
            data: await service.saveEvaluation(userId, record_id, {
                scores,
                recordText,
                signatures,
                allScored: !!all_scored,
            }),
        });
    } catch (err) {
        res.status(400).json({ success: false, message: err.message });
    }
}

module.exports = { treeview, saveEvaluation };
