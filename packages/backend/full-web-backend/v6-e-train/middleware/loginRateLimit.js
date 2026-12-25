// v6-e-train/middleware/loginRateLimit.js - 登录频率限制（防暴力破解）
// 按 howto.md：每个 IP 15 分钟最多 10 次「失败」登录尝试
// skipSuccessfulRequests：登录成功的请求不计入计数（右上角演示账号频繁切换、
// 正常退出重登都不会触发限制），只有密码错误等失败尝试才消耗次数，防爆破语义不变
const rateLimit = require("express-rate-limit");

const loginRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message: "登录尝试过于频繁，请稍后再试" },
});

module.exports = { loginRateLimit };
