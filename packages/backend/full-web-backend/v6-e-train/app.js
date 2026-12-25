// v6-e-train/app.js - 培训/考核微服务入口（Express + PostgreSQL）
// 与 v4-tower-duty 同模式：本文件只负责组装中间件与路由，由根 index.js 挂载端口
// 也可以单独启动：在 v6-e-train 目录下 nodemon app.js（监听 3206）
const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");

const { sessionMiddleware } = require("./config/session");
const routes = require("./routes/router");

const app = express();

// 仅当请求经过可信 Nginx 代理时使用（保证 x-forwarded-for 取到真实 IP）
app.set("trust proxy", 1);

// 中间件
// 前后端跨域部署时需携带 Cookie（withCredentials），origin 按请求回显、开启凭证
app.use(cors({ origin: true, credentials: true }));
app.options("*", cors({ origin: true, credentials: true }));
app.use(bodyParser.json({ limit: "5mb" }));
app.use(bodyParser.urlencoded({ extended: true }));

// 登录 Session（必须在认证路由之前加载；Cookie 名 e_train.sid，存 PG user_sessions 表）
app.use(sessionMiddleware);

// 业务路由统一挂在 /api 下
app.use("/api", routes);

// 健康检查
app.get("/health", (req, res) => {
    res.json({ status: "OK", service: "e-train API", timestamp: new Date().toISOString() });
});

// 404
app.use("*", (req, res) => {
    res.status(404).json({ success: false, message: "Route not found" });
});

// 全局错误兜底
app.use((error, req, res, next) => {
    console.error("Unhandled error:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
});

// 单独启动监听（仅直接运行本文件时生效；由根 index.js require 挂载时不重复监听）
// 端口可用环境变量 PORT 覆盖，默认 3206
if (require.main === module) {
    const PORT = process.env.PORT || 3206;
    app.listen(PORT, () => {
        console.log(`[e-train] server listening on http://127.0.0.1:${PORT}`);
    });
}

module.exports = app;
