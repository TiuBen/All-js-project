// v6-e-train/utils/treeCrudPolicy.js - FileExplorer 树节点 CRUD 角色策略（前后端同一套规则）
//
// 规则（与前端 src/permissions/treeCrudPolicy.js 保持一致）：
//   - 所有已登录角色都可以在树上右键弹出菜单；无权限角色的菜单项由前端置灰；
//   - ADMIN（超级管理员）：
//       FOLDER 任意层级（含无父级的顶级目录）+ FILE 全部 CRUD（create/update/delete/copy）
//   - TRAINING_MANAGER（培训主管）：
//       FOLDER 仅「次一级及以下」目录（parent_id 非空）可 CRUD；顶级目录（parent_id 为空）不可创建/操作；
//       FILE 全部 CRUD
//   - TEACHER（教员）：仅 FILE 全部 CRUD；FOLDER 一律不可操作
//   - EMPLOYEE（普通员工）/ TRAINEE（学员）：无写权限（右键菜单可见但置灰）
//
// 后端在分类树 / 练习内容写库前调用 assertTreeCrud；前端用 canTreeCrud 生成 FileExplorer 的 permissions 置灰规则。
// 注意：action 使用统一写操作：create / update（含重命名、上移下移排序）/ delete / copy。
//      「是否顶级目录」只对 FOLDER 有意义；FILE 恒为非顶级（叶子）。

const ROLES = {
    ADMIN: "ADMIN",
    TRAINING_MANAGER: "TRAINING_MANAGER",
    TEACHER: "TEACHER",
    EMPLOYEE: "EMPLOYEE",
    TRAINEE: "TRAINEE",
};

const TREE_KINDS = {
    FOLDER: "FOLDER",
    FILE: "FILE",
};

const TREE_CRUD_ACTIONS = ["create", "update", "delete", "copy"];

// 角色 → 指定节点类型（/是否顶级目录）允许的动作列表
// 规则集中在这里，前端 treeCrudPolicy.js 为同一张表的 ESM 副本
function actionsForTreeRole(role, kind, isTopLevel) {
    if (role === ROLES.ADMIN) return TREE_CRUD_ACTIONS;

    if (role === ROLES.TRAINING_MANAGER) {
        if (kind === TREE_KINDS.FILE) return TREE_CRUD_ACTIONS;
        // FOLDER：仅次一级（parent_id 非空）可 CRUD；顶级目录由超级管理员管理
        return isTopLevel ? [] : TREE_CRUD_ACTIONS;
    }

    if (role === ROLES.TEACHER) {
        return kind === TREE_KINDS.FILE ? TREE_CRUD_ACTIONS : [];
    }

    // EMPLOYEE / TRAINEE / 未知角色：无写权限
    return [];
}

function normalizeTreeKind(kind) {
    return String(kind || "").toUpperCase() === TREE_KINDS.FILE
        ? TREE_KINDS.FILE
        : TREE_KINDS.FOLDER;
}

// 判断角色是否可对节点执行写操作
// @param {string|Object} roleOrUser 角色字符串或含 role 的登录用户对象（req.user）
// @param {string} action create / update / delete / copy
// @param {Object} meta { kind: 'FOLDER'|'FILE', isTopLevel?: boolean }
function canTreeCrud(roleOrUser, action, meta = {}) {
    const role = typeof roleOrUser === "string" ? roleOrUser : roleOrUser?.role;
    const kind = normalizeTreeKind(meta.kind);
    // FILE 是叶子节点，没有「顶级」概念
    const isTopLevel = kind === TREE_KINDS.FOLDER && !!meta.isTopLevel;
    const act = String(action || "").toLowerCase();
    return actionsForTreeRole(role, kind, isTopLevel).includes(act);
}

// 写库前强校验：无权限抛出 403 错误（控制器按 err.status 返回）
function assertTreeCrud(roleOrUser, action, meta = {}) {
    if (canTreeCrud(roleOrUser, action, meta)) return;
    const err = new Error("没有操作权限");
    err.status = 403;
    err.code = "TREE_CRUD_FORBIDDEN";
    throw err;
}

module.exports = {
    ROLES,
    TREE_KINDS,
    TREE_CRUD_ACTIONS,
    actionsForTreeRole,
    canTreeCrud,
    assertTreeCrud,
};
