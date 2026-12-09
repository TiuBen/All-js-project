// v6-e-train/routes/simulatorDbRoute.js - 模拟机练习内容库路由（CRUD，按目录关联查询）
const express = require("express");
const router = express.Router();
const db = require("../controllers/simulatorDbController");

// 列表（可按目录过滤）：GET /api/simulator-dbs?category_id=xxx
router.get("/", db.list);

// 新建：POST /api/simulator-dbs { category_id, data }（creater 取登录态）
router.post("/", db.create);

// 单条：GET /api/simulator-dbs/:id
router.get("/:id", db.get);

// 更新内容：PUT /api/simulator-dbs/:id { data }
router.put("/:id", db.update);

// 删除：DELETE /api/simulator-dbs/:id
router.delete("/:id", db.remove);

module.exports = router;
