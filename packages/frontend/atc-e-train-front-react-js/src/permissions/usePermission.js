// src/permissions/usePermission.js - 权限判断 Hook（逻辑里判断用，组件包裹用 Permission.jsx）
// 数据源：userStore.permissions（登录 / auth/me / 切换账号时由后端随用户信息下发）
import useUserStore from '../store/userStore';
import { ROLES } from './permission.constants';

export default function usePermission() {
  const permissions = useUserStore((s) => s.permissions);
  const role = useUserStore((s) => s.currentUser?.role);

  const hasPermission = (permission) => permissions.includes(permission);
  const hasAnyPermission = (list) => list.some((p) => permissions.includes(p));
  const hasAllPermissions = (list) => list.every((p) => permissions.includes(p));

  return {
    permissions,
    role,
    isAdmin: role === ROLES.ADMIN,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
  };
}
