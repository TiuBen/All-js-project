// src/permissions/Permission.jsx - 通用权限包裹组件
// mode:
//   "hide"（默认）：无权限不渲染（可传 fallback 替换）
//   "disable"：无权限保留内容但阻止点击/提交（置灰 + 拦截冒泡）
// 用法：
//   <Permission permission="simulator.question.update"><button onClick={save}>保存</button></Permission>
//   <Permission permission="personnel.user.delete" mode="disable"><button>删除</button></Permission>
import usePermission from './usePermission';

export default function Permission({ permission, mode = 'hide', fallback = null, children }) {
  const { hasPermission } = usePermission();

  if (hasPermission(permission)) return children;
  if (mode === 'disable') {
    return (
      <span
        aria-disabled="true"
        title="没有操作权限"
        className="opacity-40 cursor-not-allowed"
        onClickCapture={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onMouseDownCapture={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {children}
      </span>
    );
  }
  return fallback;
}
