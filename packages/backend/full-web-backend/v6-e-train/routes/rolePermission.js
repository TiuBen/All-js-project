// v6-e-train/routes/rolePermission.js - 角色权限管理路由（仅超级管理员）
// 权限配置只允许 ADMIN 角色访问：前端权限管理页同样只对 ADMIN 开放
const express = require("express");
const router = express.Router();

const rolePermission = require("../controllers/rolePermission");
const { authenticate } = require("../middleware/authenticate");
const { requireRole } = require("../middleware/requirePermission");
const { ROLES } = require("../utils/permissions");

router.use(authenticate, requireRole(ROLES.ADMIN));

router.get("/", rolePermission.list);
router.put("/:role", rolePermission.update);

module.exports = (parent) => parent.use("/role-permissions", router);
