// src/pages/workbench/ContextMenu.jsx - 日历右键菜单（零依赖浮动菜单）
// 用法：父组件在 Calendar 的 onCellContextMenu 里 preventDefault 后存 { x, y, date }，
//      渲染本组件并传 items；点选/空白处点击或再右键任意处即关闭
import { useEffect } from 'react';

// 菜单尺寸估算值，用于视口边缘钳制（宽按最宽项，高按项数 * 行高）
const MENU_W = 160;
const MENU_H = 36;

export default function ContextMenu({ pos, items = [], onClose }) {
  // Esc / 滚动 / 窗口变化时关闭，避免菜单钉在原地错位
  useEffect(() => {
    const close = (e) => {
      if (e.type === 'keydown' && e.key !== 'Escape') return;
      onClose && onClose();
    };
    window.addEventListener('keydown', close);
    window.addEventListener('resize', close);
    window.addEventListener('wheel', close, { passive: true });
    return () => {
      window.removeEventListener('keydown', close);
      window.removeEventListener('resize', close);
      window.removeEventListener('wheel', close);
    };
  }, [onClose]);

  if (!pos) return null;

  // 靠近视口右/下边缘时往回收，保证菜单完整可见
  const left = Math.min(pos.x, window.innerWidth - MENU_W - 8);
  const top = Math.min(pos.y, window.innerHeight - items.length * MENU_H - 8);

  return (
    <>
      {/* 透明遮罩：左键点击或在别处右键都关闭 */}
      <div
        className="fixed inset-0 z-40"
        onClick={onClose}
        onContextMenu={(e) => {
          e.preventDefault();
          onClose();
        }}
      />
      <div
        className="fixed z-50 min-w-[160px] py-1 bg-white rounded-md border border-gray-100 shadow-lg"
        style={{ left, top }}
      >
        {items.map((it) => (
          <button
            key={it.label}
            onClick={() => {
              onClose();
              it.onClick && it.onClick(pos.date);
            }}
            className={
              'w-full flex items-center gap-2 px-3 h-8 text-sm transition-colors ' +
              (it.danger
                ? 'text-red-500 hover:bg-red-50'
                : 'text-gray-600 hover:bg-gray-50 hover:text-gray-800')
            }
          >
            {it.icon}
            {it.label}
          </button>
        ))}
      </div>
    </>
  );
}
