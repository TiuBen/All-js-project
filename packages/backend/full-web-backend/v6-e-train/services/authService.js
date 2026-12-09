// v6-e-train/services/authService.js - 登录认证业务（howto.md：Argon2id 密码验证）
// 登录账号 = 用户名（username）或员工编号（employee_no）；
// 不区分「账号不存在」和「密码错误」，统一返回 null 由控制器给 401，避免泄露用户信息
// 登录成功/失败/退出都会写事件日志（event-log 表），前端做时间线展示
const { hash, verify } = require("@node-rs/argon2");
const pool = require("../config/pg");
const eventLog = require("./eventLogService");

// ---------- 密码哈希（Create）----------
// Argon2id（@node-rs/argon2 默认算法即 argon2id），给 set-password 脚本和后续改密接口共用
function hashPassword(password) {
    return hash(password);
}

// ---------- 登录账号查询（Read）----------
// 按用户名或员工编号查登录用户（含密码哈希）
async function findUserForLogin(loginId) {
    const { rows } = await pool.query(
        `SELECT * FROM "user" WHERE "username" = $1 OR "employee_no" = $1 LIMIT 1`,
        [loginId]
    );
    return rows[0] || null;
}

// 按 id 查用户（getMe / authenticate 用）
async function getUserById(id) {
    const { rows } = await pool.query('SELECT * FROM "user" WHERE id = $1', [id]);
    return rows[0] || null;
}

// ---------- 登录验证（Read）----------
// 验证通过返回用户行；失败统一返回 null（已写 login_failed 事件）
async function verifyPasswordLogin(loginId, password, ip) {
    const user = await findUserForLogin(loginId);

    // 账号不存在 / 被停用 / 未设置密码 → 统一按失败处理
    if (!user || user.is_active === false || !user.password_hash) {
        await eventLog.logEvent({
            userId: user?.id || null,
            userName: user?.name || loginId, // 查不到用户时快照存登录账号本身
            action: "login_failed",
            content: `${user?.name || loginId} 登录失败（账号或密码错误）`,
            ip,
        });
        return null;
    }

    // Argon2id 验证（哈希串非法等情况 verify 会抛错，一律按密码错误处理）
    const valid = await verify(user.password_hash, password).catch(() => false);
    if (!valid) {
        await eventLog.logEvent({
            userId: user.id,
            userName: user.name,
            action: "login_failed",
            content: `${user.name} 登录失败（账号或密码错误）`,
            ip,
        });
        return null;
    }

    return user;
}

// ---------- 获取当前用户（Read）----------
// getMe / authenticate 共用：账号不存在或已停用返回 null
async function getCurrentUser(userId) {
    const user = await getUserById(userId);
    if (!user || user.is_active === false) return null;
    return user;
}

// ---------- 退出登录事件（Create）----------
async function logLogout(user, ip) {
    await eventLog.logEvent({
        userId: user.id,
        userName: user.name,
        action: "logout",
        content: `${user.name} 退出了登录`,
        ip,
    });
}

module.exports = { hashPassword, findUserForLogin, getUserById, verifyPasswordLogin, getCurrentUser, logLogout };
