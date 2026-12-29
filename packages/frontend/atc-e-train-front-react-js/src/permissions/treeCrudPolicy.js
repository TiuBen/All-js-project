// src/permissions/treeCrudPolicy.js - FileExplorer 树节点 CRUD 角色策略（与后端 utils/treeCrudPolicy.js 保持一致）
//
// 规则：
//   - 所有已登录角色都可以在树上右键弹出菜单；无权限角色由下方策略把菜单项置灰；
//   - ADMIN（超级管理员）：FOLDER 任意层级（含无父级的顶级目录）+ FILE 全部 CRUD；
//   - TRAINING_MANAGER（培训主管）：FOLDER 仅「次一级及以下」（parent_id 非空）可 CRUD，
//     顶级目录不可创建/操作；FILE 全部 CRUD；
//   - TEACHER（教员）：仅 FILE 全部 CRUD；FOLDER 一律不可操作；
//   - EMPLOYEE（普通员工）/ TRAINEE（学员）：无写权限（右键菜单可见但置灰）。
//
// 注意：这只是树节点角色规则；接口 RBAC 权限（simulator.question.* / theory.question.*）仍由
// 页面按操作叠加校验（后端路由 + 服务层会再强校验一遍）。
import { ROLES } from './permission.constants';

export const TREE_KINDS = {
  FOLDER: 'FOLDER',
  FILE: 'FILE',
};

export const TREE_CRUD_ACTIONS = ['create', 'update', 'delete', 'copy'];

// 角色 → 指定节点类型（/是否顶级目录）允许的动作列表
export function actionsForTreeRole(role, kind, isTopLevel) {
  if (role === ROLES.ADMIN) return TREE_CRUD_ACTIONS;
  if (role === ROLES.TRAINING_MANAGER) {
    if (kind === TREE_KINDS.FILE) return TREE_CRUD_ACTIONS;
    // FOLDER：仅次一级（parent_id 非空）可 CRUD；顶级目录由超级管理员管理
    return isTopLevel ? [] : TREE_CRUD_ACTIONS;
  }
  if (role === ROLES.TEACHER) {
    return kind === TREE_KINDS.FILE ? TREE_CRUD_ACTIONS : [];
  }
  return [];
}

export function normalizeTreeKind(kind) {
  return String(kind || '').toUpperCase() === TREE_KINDS.FILE
    ? TREE_KINDS.FILE
    : TREE_KINDS.FOLDER;
}

// 当前角色是否可对指定节点执行写操作
// @param {string} role currentUser.role
// @param {string} action create / update / delete / copy
// @param {Object} meta { kind: 'FOLDER'|'FILE', isTopLevel?: boolean }
export function canTreeCrud(role, action, meta = {}) {
  const kind = normalizeTreeKind(meta.kind);
  const isTopLevel = kind === TREE_KINDS.FOLDER && !!meta.isTopLevel;
  const act = String(action || '').toLowerCase();
  return actionsForTreeRole(role, kind, isTopLevel).includes(act);
}
