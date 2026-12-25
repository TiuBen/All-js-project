// v6-e-train/middleware/authenticate.js - 登录态校验中间件
// 只检查登录状态和账号状态，不检查 IP 地区（地区限制只在登录入口执行，见 howto.md）
// 校验通过后把「用户行 + 当前角色权限数组」挂到 req.user，后续权限中间件直接读 req.user.permissions
const authService = require("../services/authService");
const permissionService = require("../services/permissionService");

async function authenticate(req, res, next) {
    try {
        const userId = req.session?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: "请先登录" });
        }

        const user = await authService.getUserById(userId);
        if (!user || user.is_active === false) {
            req.session.destroy(() => {}); // 账号已不存在或被停用，清掉残留 Session
            return res.status(401).json({ success: false, message: "账号不存在或已停用" });
        }

        // 按角色解析权限（RBAC：User.role → role-permission.permissions）
        const permissions = await permissionService.getPermissionsForRole(user.role);
        req.user = { ...user, permissions }; // 后续中间件/控制器可直接用 req.user
        next();
    } catch (err) {
        next(err);
    }
}

module.exports = { authenticate };
