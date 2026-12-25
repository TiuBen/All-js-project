// v6-e-train/routes/eventMessage.js - 事件日志路由（R）
// GET /api/event-logs —— 事件时间线列表（需登录；action=login/logout/login_failed 可过滤）
const express = require("express");
const router = express.Router();

const eventLog = require("../controllers/eventMessage");
const { authenticate } = require("../middleware/authenticate");

router.get("/", authenticate, eventLog.list);

module.exports = (parent) => parent.use("/event-logs", router);
