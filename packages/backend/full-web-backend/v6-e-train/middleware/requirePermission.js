// v6-e-train/middleware/requirePermission.js - 后端权限校验中间件
// 用法：router.post("/", authenticate, requirePermission("personnel.user.create"), controller)
// 前端只是按权限控制显示/禁用，真正的安全屏障在服务端：绕过 React 直接请求 API 也会被 403 拒绝。

// 具备指定权限才放行（权限来自 authenticate 挂到 req.user.permissions）
function requirePermission(permission) {
    return (req, res, next) => {
        const permissions = req.user?.permissions || [];
        if (!permissions.includes(permission)) {
            return res.status(403).json({ success: false, message: "没有操作权限" });
        }
        next();
    };
}

// 具备任意一个权限即放行（用于「查看全部 / 查看本人」这类多数据范围入口）
function requireAnyPermission(permissions) {
    const list = Array.isArray(permissions) ? permissions : [permissions];
    return (req, res, next) => {
        const owned = req.user?.permissions || [];
        if (!list.some((p) => owned.includes(p))) {
            return res.status(403).json({ success: false, message: "没有操作权限" });
        }
        next();
    };
}

// 仅限指定角色（如权限管理页「仅超级管理员」）
function requireRole(role) {
    return (req, res, next) => {
        if (req.user?.role !== role) {
            return res.status(403).json({ success: false, message: "仅超级管理员可操作" });
        }
        next();
    };
}

module.exports = { requirePermission, requireAnyPermission, requireRole };
