// v6-e-train/controllers/simulator/simulatorDb.js - 模拟机练习内容接口控制器（RUD）
// 练习内容 = simulator-exercise 里 FILE 节点自身的 data 字段；
// 节点的创建（树操作）走 /simulator-categories，这里只负责内容读写

const service = require("../../services/simulatorDbService");

// ---------- 查询（Read）----------
// GET /api/simulator-dbs?category_id=练习节点id → [{ id, category_id, data, ... }]（数组包一条）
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

// ---------- 更新（Update）----------
// PUT /api/simulator-dbs/:id { data } → 更新练习节点内容（id 即 simulator-exercise 节点 id）
async function update(req, res) {
    try {
        const data = await service.updateDb(req.params.id, (req.body || {}).data, req.user);
        if (!data) return res.status(404).json({ success: false, message: "记录不存在" });
        res.json({ success: true, data });
    } catch (err) {
        res.status(err.status || 400).json({ success: false, message: err.message });
    }
}

// ---------- 删除（Delete）----------
// DELETE /api/simulator-dbs/:id → 清空练习内容（data 置 NULL，节点保留）
async function remove(req, res) {
    try {
        const ok = await service.removeDb(req.params.id, req.user);
        if (!ok) return res.status(404).json({ success: false, message: "记录不存在" });
        res.json({ success: true, data: ok });
    } catch (err) {
        res.status(err.status || 400).json({ success: false, message: err.message });
    }
}

module.exports = { list, get, update, remove };
