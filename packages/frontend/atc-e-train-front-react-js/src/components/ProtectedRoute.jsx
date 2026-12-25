// src/components/ProtectedRoute.jsx - 页面级权限守卫
// 支持按权限标识（permission：单个标识，或数组表示「任一命中即可」）或指定角色（role）限制访问；
// 无权限时展示 403 提示，不渲染页面内容。
// 后端 API 仍有同样的权限校验（真正的安全屏障在服务端）。
import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import usePermission from '../permissions/usePermission';

export default function ProtectedRoute({ permission, role, children }) {
  const { hasPermission, hasAnyPermission, role: currentRole } = usePermission();
  const hasPerm =
    !permission || (Array.isArray(permission) ? hasAnyPermission(permission) : hasPermission(permission));
  const allowed = hasPerm && (!role || currentRole === role);

  if (allowed) return children;
  return (
    <div className="h-full flex flex-col items-center justify-center gap-2 text-sm text-gray-400">
      <ShieldAlert size={28} className="text-gray-300" />
      <div className="text-gray-500">没有访问权限</div>
      <div className="text-xs text-gray-400">
        {role === 'ADMIN' ? '该页面仅超级管理员可访问' : '当前账号未被授予该功能权限，请联系超级管理员'}
      </div>
      <Link to="/workbench" className="mt-1 text-xs text-primary hover:underline">
        返回工作台
      </Link>
    </div>
  );
}
