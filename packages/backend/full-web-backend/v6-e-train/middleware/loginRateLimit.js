// v6-e-train/middleware/loginRateLimit.js - 登录频率限制（防暴力破解）
// 按 howto.md：每个 IP 15 分钟最多 10 次登录尝试
const rateLimit = require("express-rate-limit");

const loginRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message: "登录尝试过于频繁，请稍后再试" },
});

module.exports = { loginRateLimit };
