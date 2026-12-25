// v6-e-train/routes/router.js - 路由总入口（按业务域合并为 5 个域文件，仅路由声明，无业务逻辑）
// 域文件各自 export 一个 mount(router) 函数，负责把自己的子路由挂到 /api 下
const express = require("express");
const router = express.Router();

require("./auth")(router); // /api/auth（登录 / 当前用户 / 退出）
require("./rolePermission")(router); // /api/role-permissions（角色权限管理，仅超级管理员）
require("./eventMessage")(router); // /api/event-logs（事件时间线）
require("./user")(router); // /api/users（用户 CRUD）
require("./simulator")(router); // /api/simulator-categories + /api/simulator-dbs
require("./theory")(router); // /api/theory-categories + /api/theory-dbs

module.exports = router;
