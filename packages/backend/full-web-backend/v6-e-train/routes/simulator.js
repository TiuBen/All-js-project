// v6-e-train/routes/simulator.js - 模拟机域路由（目录树 + 练习内容库 + 计划 + 受训/带培）
// 登录 + RBAC 权限校验（权限编码见 utils/permissions.js）：
//   题库：simulator.question.view / view_detail / create / update / delete
//   计划：simulator.plan.view_all|view_own / create / delete_all|delete_own
//   学员记录：simulator.student_record.view_own / update
//   教员记录：simulator.instructor_record.view_assigned|view_all / comment.*
const express = require("express");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission, requireAnyPermission } = require("../middleware/requirePermission");

// ---------- 目录树（/api/simulator-categories） ----------
const simulatorCategoryRouter = express.Router();
const simulatorCategory = require("../controllers/simulator/simulatorCategory");

// 整棵目录树：GET /api/simulator-categories
simulatorCategoryRouter.get("/", requirePermission("simulator.question.view"), simulatorCategory.list);

// 新建目录：POST /api/simulator-categories { name, parent_id }
simulatorCategoryRouter.post("/", requirePermission("simulator.question.create"), simulatorCategory.create);

// 更新目录（重命名 / 上移下移排序）：PUT /api/simulator-categories/:id { name?, sort_order? }
simulatorCategoryRouter.put("/:id", requirePermission("simulator.question.update"), simulatorCategory.update);

// 复制目录（含子树）：POST /api/simulator-categories/:id/copy
simulatorCategoryRouter.post("/:id/copy", requirePermission("simulator.question.create"), simulatorCategory.copy);

// 删除目录（有子目录时拒绝）：DELETE /api/simulator-categories/:id
simulatorCategoryRouter.delete("/:id", requirePermission("simulator.question.delete"), simulatorCategory.remove);

// ---------- 练习内容库（/api/simulator-dbs） ----------
const simulatorDbRouter = express.Router();
const simulatorDb = require("../controllers/simulator/simulatorDb");

// 列表（练习节点 id 过滤）：GET /api/simulator-dbs?category_id=xxx → 内容数组（一条）
simulatorDbRouter.get("/", requirePermission("simulator.question.view_detail"), simulatorDb.list);

// 更新内容：PUT /api/simulator-dbs/:id { data }（id 即练习节点 id，creater 取登录态）
simulatorDbRouter.put("/:id", requirePermission("simulator.question.update"), simulatorDb.update);

// 删除：DELETE /api/simulator-dbs/:id
simulatorDbRouter.delete("/:id", requirePermission("simulator.question.delete"), simulatorDb.remove);

// ---------- 培训计划（/api/simulator-plans） ----------
// 计划创建后在事务内按 学员 × 练习 逐条生成 simulator-record
//（available_teachers 复制计划 teachers 并排除学员本人；唯一教员不能同时作为参训人员）
const simulatorPlanRouter = express.Router();
const simulatorPlan = require("../controllers/simulator/simulatorPlan");

// 新建：POST /api/simulator-plans { date, exercises: [id数组], teachers: [id], students: [id] }（creater 取登录态）
simulatorPlanRouter.post("/", requirePermission("simulator.plan.create"), simulatorPlan.create);

// 列表：GET /api/simulator-plans?start=YYYY-MM-DD&end=YYYY-MM-DD（不传则全量，含教员/学员姓名解析）
// 返回范围按权限过滤：view_all 全量；view_own 仅本人创建/任教员/任学员的计划
simulatorPlanRouter.get(
    "/",
    requireAnyPermission(["simulator.plan.view_all", "simulator.plan.view_own"]),
    simulatorPlan.list
);

// 清空当天：DELETE /api/simulator-plans?date=YYYY-MM-DD（重排某天时先清后建用）
simulatorPlanRouter.delete("/", requirePermission("simulator.plan.delete_all"), simulatorPlan.removeByDate);

// 删除单份：DELETE /api/simulator-plans/:id（记录一并删除）
simulatorPlanRouter.delete(
    "/:id",
    requireAnyPermission(["simulator.plan.delete_all", "simulator.plan.delete_own"]),
    simulatorPlan.remove
);

// ---------- 受训（学员视角，/api/simulator-trainee） ----------
// 树 = simulator-exercise 全量 + 当前登录用户的 simulator-record 按 exercise_id 关联（带状态）
const simulatorTraineeRouter = express.Router();
const simulatorTrainee = require("../controllers/simulator/simulatorTrainee");

// 受训树：GET /api/simulator-trainee/treeview
simulatorTraineeRouter.get("/treeview", requirePermission("simulator.student_record.view_own"), simulatorTrainee.treeview);

// 选定实际教员：POST /api/simulator-trainee/instructor { record_id, instructor_id }（PENDING 记录，池内选择）
// 学员选定实际教员属于本人受训流程（只看本人记录即可操作）
simulatorTraineeRouter.post("/instructor", requirePermission("simulator.student_record.view_own"), simulatorTrainee.chooseInstructor);

// ---------- 带培（教员视角，/api/simulator-instructor） ----------
// 树 = simulator-exercise 全量 + instructor_id 为当前登录教员的 simulator-record 按 exercise_id 关联
const simulatorInstructorRouter = express.Router();
const simulatorInstructor = require("../controllers/simulator/simulatorInstructor");

// 带培树：GET /api/simulator-instructor/treeview
simulatorInstructorRouter.get(
    "/treeview",
    requireAnyPermission([
        "simulator.instructor_record.view_assigned",
        "simulator.instructor_record.view_all",
    ]),
    simulatorInstructor.treeview
);

// 保存评分：PUT /api/simulator-instructor/evaluation
// { record_id, scores, recordText, signatures, allScored }（instructor_evaluation 落库 + 状态推进）
simulatorInstructorRouter.put(
    "/evaluation",
    requireAnyPermission([
        "simulator.instructor_record.comment.create_assigned",
        "simulator.instructor_record.comment.update_assigned",
        "simulator.instructor_record.comment.update_all",
    ]),
    simulatorInstructor.saveEvaluation
);

module.exports = (router) => {
    router.use("/simulator-categories", authenticate, simulatorCategoryRouter);
    router.use("/simulator-dbs", authenticate, simulatorDbRouter);
    router.use("/simulator-plans", authenticate, simulatorPlanRouter);
    router.use("/simulator-trainee", authenticate, simulatorTraineeRouter);
    router.use("/simulator-instructor", authenticate, simulatorInstructorRouter);
};
