// v6-e-train/controllers/simulatorDbController.js - 模拟机练习内容库接口控制器（CRUD）
// 只做参数提取与响应包装；创建人取登录 Session（req.session.userId），业务校验在 service 层

const service = require("../services/simulatorDbService");

// ---------- 查询（Read）----------
// GET /api/simulator-dbs?category_id=xxx → 该目录下的练习内容记录（新→旧）
async function list(req, res) {
    try {
        res.json({ success: true, data: await service.listDb(req.query.category_id) });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
}

// 按 id 查单条：GET /api/simulator-dbs/:id
async function get(req, res) {
    try {
        const data = await service.getDb(req.params.id);
        if (!data) return res.status(404).json({ success: false, message: "记录不存在" });
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
}

// ---------- 新增（Create）----------
// POST /api/simulator-dbs { category_id, data } → creater_id 从登录态取
async function create(req, res) {
    try {
        const { category_id, data } = req.body || {};
        const result = await service.createDb({
            category_id,
            data,
            creater_id: req.session?.userId, // 登录用户为创建人
        });
        res.json({ success: true, data: result });
    } catch (err) {
        res.status(400).json({ success: false, message: err.message });
    }
}

// ---------- 更新（Update）----------
// PUT /api/simulator-dbs/:id { data }
async function update(req, res) {
    try {
        const data = await service.updateDb(req.params.id, (req.body || {}).data);
        if (!data) return res.status(404).json({ success: false, message: "记录不存在" });
        res.json({ success: true, data });
    } catch (err) {
        res.status(400).json({ success: false, message: err.message });
    }
}

// ---------- 删除（Delete）----------
// DELETE /api/simulator-dbs/:id
async function remove(req, res) {
    try {
        const ok = await service.removeDb(req.params.id);
        if (!ok) return res.status(404).json({ success: false, message: "记录不存在" });
        res.json({ success: true, data: ok });
    } catch (err) {
        res.status(400).json({ success: false, message: err.message });
    }
}

module.exports = { list, get, create, update, remove };
