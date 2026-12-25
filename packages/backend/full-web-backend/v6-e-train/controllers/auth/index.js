// v6-e-train/controllers/auth/index.js - 登录认证接口控制器
// 按 howto.md：POST /api/auth/password（登录）、GET /api/auth/me（当前用户）、POST /api/auth/logout（退出）
// Session 里只存用户 ID；登录成功重新生成 Session ID（防 Session Fixation）
const authService = require("../../services/authService");
const permissionService = require("../../services/permissionService");
const eventLog = require("../../services/eventLogService");
const { COOKIE_NAME } = require("../../config/session");
const { getIp } = require("../../utils/getIp");

// 用户行 → 返回给前端的安全字段（剔除密码哈希；带 role + permissions）
// 前端登录态存 userStore.currentUser（含 permissions），用于 Permission 组件 / 菜单路由控制
function publicUser(user) {
    const { password_hash, ...rest } = user;
    return rest;
}

// ---------- 账号密码登录 ----------
// POST /api/auth/password { loginId, password }
async function passwordLogin(req, res, next) {
    try {
        const { loginId, password } = req.body || {};
        if (
            typeof loginId !== "string" ||
            typeof password !== "string" ||
            !loginId.trim() ||
            !password
        ) {
            return res.status(400).json({ success: false, message: "请输入账号和密码" });
        }

        const ip = getIp(req);
        const user = await authService.verifyPasswordLogin(loginId.trim(), password, ip);
        if (!user) {
            return res.status(401).json({ success: false, message: "账号或密码错误，或账号不可用" });
        }

        // 防止 Session Fixation：登录成功先重新生成 Session ID
        req.session.regenerate((err) => {
            if (err) return next(err);

            // Session 中只保存用户 ID
            req.session.userId = user.id;

            req.session.save(async (saveErr) => {
                if (saveErr) return next(saveErr);

                // 登录成功事件（日志失败不影响登录）
                eventLog
                    .logEvent({
                        userId: user.id,
                        userName: user.name,
                        action: "login",
                        content: `${user.name} 登陆了系统`,
                        ip,
                    })
                    .catch(() => {});

                // 登录响应附带角色权限，前端登录成功即拿到 permissions
                let permissions = [];
                try {
                    permissions = await permissionService.getPermissionsForRole(user.role);
                } catch {
                    permissions = [];
                }
                res.json({
                    success: true,
                    message: "登录成功",
                    data: publicUser({ ...user, permissions }),
                });
            });
        });
    } catch (err) {
        next(err);
    }
}

// ---------- 获取当前登录用户 ----------
// GET /api/auth/me（authenticate 之后）
async function getMe(req, res, next) {
    try {
        // authenticate 已查过一次用户，这里直接用，避免重复查询
        return res.json({ success: true, data: publicUser(req.user) });
    } catch (err) {
        next(err);
    }
}

// ---------- 退出登录 ----------
// POST /api/auth/logout —— 不强制 authenticate：即使 Session 已失效也要清理 Cookie（howto.md 第七节）
async function logout(req, res, next) {
    try {
        const ip = getIp(req);
        const userId = req.session?.userId;

        // 有登录态时先写退出事件（查一次拿姓名快照）
        if (userId) {
            const user = await authService.getUserById(userId).catch(() => null);
            if (user) await authService.logLogout(user, ip).catch(() => {});
        }

        req.session.destroy((err) => {
            if (err) return next(err);
            res.clearCookie(COOKIE_NAME, {
                httpOnly: true,
                secure: process.env.NODE_ENV === "production",
                sameSite: "lax",
            });
            res.json({ success: true, message: "已退出登录" });
        });
    } catch (err) {
        next(err);
    }
}

module.exports = { passwordLogin, getMe, logout };
