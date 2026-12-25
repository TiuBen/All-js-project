// v6-e-train/controllers/rolePermission/index.js - 角色权限管理接口控制器（仅超级管理员）
// GET  /api/role-permissions        → { roles, permissions, list }（角色列表 + 权限目录 + 各角色当前授权）
// PUT  /api/role-permissions/:role  → { permissions: [...] } 覆盖保存某角色授权
const permissionService = require("../../services/permissionService");

async function list(req, res) {
    try {
        const [list, catalog] = await Promise.all([
            permissionService.listRolePermissions(),
            Promise.resolve(permissionService.getPermissionCatalog()),
        ]);
        res.json({ success: true, data: { list, roles: catalog.roles, permissions: catalog.permissions } });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
}

async function update(req, res) {
    try {
        const saved = await permissionService.updateRolePermissions(req.params.role, req.body?.permissions);
        res.json({ success: true, data: saved });
    } catch (err) {
        res.status(400).json({ success: false, message: err.message });
    }
}

module.exports = { list, update };
