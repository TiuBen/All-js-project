// v6-e-train/routes/user.js - 用户路由（C R U D + 个人档案 + 任务统计）
// 读接口：登录即可（树/选人组件需要人员目录）；写接口按 RBAC 权限校验：
//   POST 需 personnel.user.create / DELETE 需 personnel.user.delete
//   PUT 按是否含 role 字段分开校验：改角色需 personnel.user.update_role，其余需 personnel.user.update
const express = require("express");
const router = express.Router();
const user = require("../controllers/user");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/requirePermission");

// PUT /users/:id 权限：带 role 字段视为改角色（update_role），否则改资料（update）
// 「改资料」与「改角色」分开授权，防止培训主管随意提升他人权限
const requireUserUpdatePermission = (req, res, next) => {
    const perm = req.body && "role" in req.body ? "personnel.user.update_role" : "personnel.user.update";
    return requirePermission(perm)(req, res, next);
};

// 全部用户接口都需要登录
router.use(authenticate);

// 用户列表：GET /api/users?keyword=张&is_instructor=true
router.get("/", user.list);

// 个人职业档案：GET /api/users/profile（当前登录用户聚合数据）
// 必须注册在 /:id 之前，否则 "profile" 会被当作 id 匹配
router.get("/profile", user.profile);

// 我的任务统计：GET /api/users/task（当前登录用户四类任务 未完成/总计）
// 同样必须注册在 /:id 之前，否则 "task" 会被当作 id 匹配
router.get("/task", user.task);

// 查询单个用户：GET /api/users/:id
router.get("/:id", user.detail);

// 新建用户：POST /api/users（需 personnel.user.create）
router.post("/", requirePermission("personnel.user.create"), user.create);

// 更新用户：PUT /api/users/:id（改角色需 personnel.user.update_role，改资料需 personnel.user.update）
router.put("/:id", requireUserUpdatePermission, user.update);

// 删除用户：DELETE /api/users/:id（需 personnel.user.delete）
router.delete("/:id", requirePermission("personnel.user.delete"), user.remove);

module.exports = (parent) => parent.use("/users", router);
