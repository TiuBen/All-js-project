// v6-e-train/services/permissionService.js - 角色权限（RBAC 轻量版：User.role + role-permission 表）
// 数据库 role-permission 表按角色存 permissions JSONB 数组；
// 登录用户解析权限时按 user.role 查表，表里没有该角色时退回 utils/permissions 的默认授权。
// 进程内缓存一份「角色 → 权限数组」映射，修改后失效，避免每次请求都查库。
const pool = require("../config/pg");
const {
    ROLE_OPTIONS,
    PERMISSIONS,
    DEFAULT_ROLE_PERMISSIONS,
    isValidRole,
    normalizePermissions,
} = require("../utils/permissions");

let cache = null; // { [role]: string[] }

async function loadMap() {
    if (cache) return cache;
    const { rows } = await pool.query('SELECT "role", "permissions" FROM "role-permission"');
    const map = { ...DEFAULT_ROLE_PERMISSIONS };
    for (const r of rows) {
        if (Array.isArray(r.permissions)) map[r.role] = normalizePermissions(r.permissions);
    }
    cache = map;
    return map;
}

// 某个角色当前拥有的权限数组（未知角色返回空数组）
async function getPermissionsForRole(role) {
    const map = await loadMap();
    return map[role] || [];
}

// 权限管理页展示用：全部角色 + 各角色权限
async function listRolePermissions() {
    const map = await loadMap();
    return ROLE_OPTIONS.map((r) => ({
        role: r.value,
        label: r.label,
        permissions: map[r.value] || [],
    }));
}

// 保存某角色的权限（覆盖写入；upsert）
async function updateRolePermissions(role, permissions) {
    if (!isValidRole(role)) throw new Error("角色不存在");
    const normalized = normalizePermissions(permissions);
    await pool.query(
        `INSERT INTO "role-permission" ("role", "permissions", "updated_at")
         VALUES ($1, $2::jsonb, CURRENT_TIMESTAMP)
         ON CONFLICT ("role") DO UPDATE SET "permissions" = EXCLUDED."permissions", "updated_at" = CURRENT_TIMESTAMP`,
        [role, JSON.stringify(normalized)]
    );
    cache = null; // 失效缓存，下次请求读取新权限
    return { role, permissions: normalized };
}

function getPermissionCatalog() {
    return { roles: ROLE_OPTIONS, permissions: PERMISSIONS };
}

module.exports = {
    getPermissionsForRole,
    listRolePermissions,
    updateRolePermissions,
    getPermissionCatalog,
    clearCache: () => {
        cache = null;
    },
};
