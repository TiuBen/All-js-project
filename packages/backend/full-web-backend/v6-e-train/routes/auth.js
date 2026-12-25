// v6-e-train/routes/auth.js - 登录认证路由
// POST /api/auth/password  账号密码登录（频率限制 + 登录验证）
// GET  /api/auth/me        获取当前登录用户（需登录）
// POST /api/auth/logout    退出登录（不强制 authenticate：Session 失效也要清 Cookie）
const express = require("express");
const router = express.Router();

const auth = require("../controllers/auth");
const { authenticate } = require("../middleware/authenticate");
const { loginRateLimit } = require("../middleware/loginRateLimit");

// 账号密码登录（登录入口做频率限制；IP 省份白名单 checkLoginRegion 后续接入）
router.post("/password", loginRateLimit, auth.passwordLogin);

// 获取当前登录用户
router.get("/me", authenticate, auth.getMe);

// 退出登录
router.post("/logout", auth.logout);

module.exports = (parent) => parent.use("/auth", router);
