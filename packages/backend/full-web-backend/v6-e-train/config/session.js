// v6-e-train/config/session.js - 登录 Session 配置（PostgreSQL 存储 + HttpOnly Cookie）
// 按 howto.md：express-session + connect-pg-simple，Session 表 user_sessions 自动创建；
// Cookie 里只存 Session ID，用户 ID 存服务端 Session；有效期 8 小时，持续活动自动续期（rolling）
const session = require("express-session");
const connectPgSimple = require("connect-pg-simple");
const pool = require("./pg"); // 复用 e_train PG 连接池，Session 表也建在 e_train 库

const PgSession = connectPgSimple(session);

// Cookie 名称：logout 清 Cookie 时要用同名，抽成常量避免两处不一致
const COOKIE_NAME = "e_train.sid";

const sessionMiddleware = session({
    store: new PgSession({
        pool,
        tableName: "user_sessions", // Session 表自动创建，不走 Prisma
        createTableIfMissing: true,
        pruneSessionInterval: 15 * 60, // 每 15 分钟清理一次过期 Session
    }),
    name: COOKIE_NAME,
    // 生产环境必须通过环境变量配置高强度密钥（openssl rand -hex 48）
    secret: process.env.SESSION_SECRET || "e-train-dev-secret-change-me",
    resave: false,
    saveUninitialized: false,
    rolling: true, // 用户持续活动时自动续期（Cookie 和 Session 仍有过期时间，不是永久有效）
    cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 8 * 60 * 60 * 1000, // 登录有效期 8 小时
    },
});

module.exports = { sessionMiddleware, COOKIE_NAME };
