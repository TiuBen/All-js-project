// v6-e-train/controllers/simulator/simulatorPlan.js - 培训计划接口控制器（CRUD）
// 只做参数提取与响应包装；创建人取登录 Session（req.session.userId），业务校验在 service 层

const service = require("../../services/simulatorPlanService");

// ---------- 新增（Create）----------
// POST /api/simulator-plans { date, exercises: [id], teachers: [id], students: [id] }
// 一份计划包含多份练习（exercises 数组）；落库后按学员 × 练习逐条生成 simulator-record
async function create(req, res) {
    try {
        const { date, exercises, teachers, students } = req.body || {};
        const created = await service.createPlans({
            date,
            exercises,
            teachers,
            students,
            creater_id: req.session?.userId, // 登录用户为创建人
        });
        res.json({ success: true, data: created });
    } catch (err) {
        res.status(400).json({ success: false, message: err.message });
    }
}

// ---------- 查询（Read）----------
// GET /api/simulator-plans?start=YYYY-MM-DD&end=YYYY-MM-DD（不传则全量）
// 数据范围由 req.user.permissions 决定：view_all 全量，view_own 仅本人相关
async function list(req, res) {
    try {
        res.json({ success: true, data: await service.listPlans(req.query, req.user) });
    } catch (err) {
        res.status(400).json({ success: false, message: err.message });
    }
}

// ---------- 删除（Delete）----------
// DELETE /api/simulator-plans?date=YYYY-MM-DD → 清空当天全部计划（含记录）
async function removeByDate(req, res) {
    try {
        const removed = await service.removePlansByDate(req.query.date);
        res.json({ success: true, data: { removed } });
    } catch (err) {
        res.status(400).json({ success: false, message: err.message });
    }
}

// DELETE /api/simulator-plans/:id → 删除单份计划（含记录）
// 无 delete_all 权限时（仅 delete_own）只允许删除本人创建的计划
async function remove(req, res) {
    try {
        const canAll = (req.user?.permissions || []).includes("simulator.plan.delete_all");
        const ok = await service.removePlan(req.params.id, canAll ? null : req.user?.id);
        if (!ok) return res.status(404).json({ success: false, message: "计划不存在" });
        res.json({ success: true, data: ok });
    } catch (err) {
        res.status(400).json({ success: false, message: err.message });
    }
}

module.exports = { create, list, removeByDate, remove };
