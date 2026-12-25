// v6-e-train/routes/theory.js - 理论题库域路由（目录树 + 题目查询）
// 目录树 CRUD；题目由导入脚本维护（scripts/import-questions.js），接口只开放查询
// 权限：theory.question.view 读目录/题目列表；theory.question.view_detail 看题目详情；
//       theory.question.create / update / delete 改目录（后续试卷/评论同域权限见 utils/permissions.js）
const express = require("express");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/requirePermission");

// ---------- 目录树（/api/theory-categories） ----------
const categoryRouter = express.Router();
const category = require("../controllers/theory/category");

// 整棵目录树：GET /api/theory-categories
categoryRouter.get("/", requirePermission("theory.question.view"), category.list);

// 新建目录：POST /api/theory-categories { name, parent_id }（仅限地方题库内；tree_type 由后端继承父节点）
categoryRouter.post("/", requirePermission("theory.question.create"), category.create);

// 更新目录（改名/排序；换父被禁止，跨题库移动从接口上杜绝）：PUT /api/theory-categories/:id
categoryRouter.put("/:id", requirePermission("theory.question.update"), category.update);

// 删除目录（执照题库/顶层根/有子目录或挂题时拒绝）：DELETE /api/theory-categories/:id
categoryRouter.delete("/:id", requirePermission("theory.question.delete"), category.remove);

// ---------- 题目（/api/theory-dbs） ----------
const dbRouter = express.Router();
const question = require("../controllers/theory/db");

// 分页查询题目：GET /api/theory-dbs?page=&page_size=&category_id=&type=&keyword=
// category_id 含全部后代目录；keyword 题干模糊；type 题型（SINGLE_CHOICE/TRUE_FALSE/...）
dbRouter.get("/", requirePermission("theory.question.view"), question.list);

// 单题详情：GET /api/theory-dbs/:id
dbRouter.get("/:id", requirePermission("theory.question.view_detail"), question.detail);

module.exports = (router) => {
    router.use("/theory-categories", authenticate, categoryRouter);
    router.use("/theory-dbs", authenticate, dbRouter);
};
