// src/components/TreeViewer/index.jsx - 通用树状视图（Windows 资源管理器风格）
//
// 特性：
// - 折叠/展开：点击行切换，chevron 旋转，图标按层级变化
//   （一级 FolderTree / 二级 Folder|FolderOpen / 三级及更深 FileText，node.icon 可覆盖）
// - 分组模式切换：顶部辅助按钮条（可选），如「按时间 ↔ 按姓名」；
//   按钮配置由外部传入（modes/mode/onModeChange），mode 用页面 useState 管理，切换后外部重建 data
// - 节点结构：{ id, label, children?, icon?, meta?, gender?, data? }
//   meta 显示在行尾（如子级数目），gender 渲染男女头像，data 携带原始数据随 onSelect 抛回
// - data prop：树数据由外部通过 url api 拉取后传入（nodes 是 data 的别名，二者等价）
// - 内置右键菜单（contextMenu 开启时）：新建子级 / 新建同级 / 上移 / 下移 / 重命名 / 复制，
//   传了 onDelete 时菜单追加「删除」；整个组件区域一律屏蔽浏览器默认菜单
//   · permissions(node, action)：可选置灰规则，action ∈ createChild/createSibling/
//     moveUp/moveDown/rename/copy/delete，返回 false 该项置灰（后端强校验仍是兜底）
//   · 菜单项在对应回调未传时也置灰（如没接复制接口的树「复制」不可用）
//   · menuHint(node)：可选，菜单顶部提示行（如「执照题库 · 只读目录」）
//   · 上移/下移按同级边界自动置灰
//   · 新建/重命名用 prompt 输入名称，删除用 confirm，取消（cancelled）不报错
import { useEffect, useState } from 'react';
import {
  ChevronRight,
  ChevronDown,
  FolderTree,
  Folder,
  FolderOpen,
  FileText,
  UserRound,
  FolderPlus,
  FilePlus2,
  ArrowUp,
  ArrowDown,
  Pencil,
  CopyPlus,
  Trash2,
  Lock,
} from 'lucide-react';

// 在嵌套 nodes 里定位节点：返回 { parent, siblings, index }（siblings 为显示顺序）
function findInTree(nodes, id, parent = null) {
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].id === id) return { parent, siblings: nodes, index: i };
    if (nodes[i].children) {
      const found = findInTree(nodes[i].children, id, nodes[i]);
      if (found) return found;
    }
  }
  return null;
}

// 右键菜单固定项（label 与图标，顺序即菜单展示顺序；i===2/4 处加分隔线）
const MENU_ITEMS = [
  { action: 'createChild', label: '新建子级', icon: FolderPlus },
  { action: 'createSibling', label: '新建同级', icon: FilePlus2 },
  { action: 'moveUp', label: '上移', icon: ArrowUp },
  { action: 'moveDown', label: '下移', icon: ArrowDown },
  { action: 'rename', label: '重命名', icon: Pencil },
  { action: 'copy', label: '复制', icon: CopyPlus },
];

// 需要输入名称的操作：prompt 标题与默认值
const PROMPTS = {
  createChild: { title: '新建子级：', def: '新建节点' },
  createSibling: { title: '新建同级：', def: '新建节点' },
  rename: { title: '重命名为：', def: null }, // 默认值 = 当前 label
};

export default function TreeViewer({
  data,                // 树数据（nodes 的别名）：[{ id, label, children?, icon?, meta?, data? }]
  nodes: nodesProp,    // 同 data，二者传其一
  selectedId,          // 当前选中节点 id（受控）
  onSelect,            // 点击节点回调 (node) => void
  modes,               // 模式切换按钮：[{ value, label, icon? }]，不传则不渲染按钮条
  mode,                // 当前模式（受控，页面 useState 管理）
  onModeChange,        // 切换模式回调 (value) => void
  contextMenu = false, // 是否启用内置右键菜单（六操作 [+ 删除]）
  permissions,         // (node, action) => boolean，可选置灰规则
  menuHint,            // (node) => string，可选菜单顶部提示行
  onCreateChild,       // (node, name) => Promise
  onCreateSibling,     // (node, name) => Promise
  onMove,              // (node, dir) => Promise，dir -1 上移 / +1 下移
  onRename,            // (node, name) => Promise
  onCopy,              // (node) => Promise
  onDelete,            // (node) => Promise，传了才显示「删除」项
  className = '',
}) {
  const nodes = nodesProp || data || [];
  // 展开状态：默认全部折叠，用户逐级点击展开（不随数据刷新重置，
  // 数据重建时节点 id 相同则保持原展开状态）
  const [expanded, setExpanded] = useState({});
  // 右键菜单状态：{ x, y, node }；node 为右键所在行（同时会把该行置为选中）
  const [ctxMenu, setCtxMenu] = useState(null);

  // 选中节点来自外部（如 URL 直达练习）时，自动展开它的所有祖先目录让它可见
  // 只依赖 selectedId：用户手动折叠祖先不会被重新撑开，数据刷新也不会覆盖手动展开状态
  useEffect(() => {
    if (selectedId === undefined || selectedId === null) return;
    setExpanded((prev) => {
      const next = { ...prev };
      let changed = false;
      const walk = (list) => {
        for (const n of list) {
          if (n.id === selectedId) return true;
          if (n.children && walk(n.children)) {
            if (!next[n.id]) {
              next[n.id] = true;
              changed = true;
            }
            return true;
          }
        }
        return false;
      };
      walk(nodes);
      return changed ? next : prev;
    });
  }, [selectedId]);

  // 菜单打开时：点击任意处 / 再次右键 / Escape 关闭
  useEffect(() => {
    if (!ctxMenu) return undefined;
    const close = () => setCtxMenu(null);
    const onKey = (e) => e.key === 'Escape' && setCtxMenu(null);
    document.addEventListener('click', close);
    document.addEventListener('contextmenu', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', close);
      document.removeEventListener('contextmenu', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [ctxMenu]);

  // 行右键：浏览器默认菜单由容器统一屏蔽，contextMenu 开启时弹内置菜单
  const openCtxMenu = (e, node) => {
    if (!contextMenu) return; // 未开启：无菜单（容器已 preventDefault，不出浏览器默认菜单）
    e.preventDefault();
    e.stopPropagation(); // 防止 document 的关闭监听立刻把刚打开的菜单关掉
    onSelect && onSelect(node); // 右键即选中，菜单操作始终有「被选中的节点」
    setCtxMenu({ x: e.clientX, y: e.clientY, node });
  };

  const toggle = (id) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  // 执行菜单操作：先关闭菜单，再异步执行回调（出错 alert，取消不报错）
  const runAction = (fn) => {
    setCtxMenu(null);
    Promise.resolve()
      .then(fn)
      .catch((err) => {
        if (err?.message !== 'cancelled') alert(err.message || '操作失败');
      });
  };

  // 某操作是否可用：回调存在 + permissions 放行 + 边界检查（上移/下移）
  const canDo = (node, action) => {
    const callbacks = {
      createChild: onCreateChild,
      createSibling: onCreateSibling,
      moveUp: onMove,
      moveDown: onMove,
      rename: onRename,
      copy: onCopy,
      delete: onDelete,
    };
    if (!callbacks[action]) return false;
    if (permissions && !permissions(node, action)) return false;
    if (action === 'moveUp' || action === 'moveDown') {
      const located = findInTree(nodes, node.id);
      if (!located) return false;
      if (action === 'moveUp' && located.index <= 0) return false;
      if (action === 'moveDown' && located.index >= located.siblings.length - 1) return false;
    }
    return true;
  };

  // 点菜单项：需要名称的先 prompt，删除先 confirm
  const handleItem = (item, node) => {
    const promptDef = PROMPTS[item.action];
    if (promptDef) {
      const name = window.prompt(promptDef.title, promptDef.def || node.label);
      if (!name) return; // 取消：菜单已关，直接返回
      if (item.action === 'rename' && name === node.label) return;
      const cb = { createChild: onCreateChild, createSibling: onCreateSibling, rename: onRename }[item.action];
      return runAction(() => cb(node, name));
    }
    if (item.action === 'delete') {
      if (!window.confirm(`确认删除「${node.label}」？`)) return;
      return runAction(() => onDelete(node));
    }
    if (item.action === 'moveUp' || item.action === 'moveDown') {
      return runAction(() => onMove(node, item.action === 'moveUp' ? -1 : 1));
    }
    return runAction(() => onCopy(node));
  };

  // 人的节点：分男女的小头像（男蓝 / 女粉），替代文件夹图标
  const GenderAvatar = ({ gender }) => (
    <span
      className={
        'w-4 h-4 shrink-0 rounded-full flex items-center justify-center ' +
        (gender === 'female' ? 'bg-rose-100 text-rose-500' : 'bg-blue-100 text-blue-600')
      }
    >
      <UserRound size={10} />
    </span>
  );

  const renderRow = (node, depth) => {
    const hasChildren = node.children && node.children.length > 0;
    const isOpen = !!expanded[node.id];
    const selected = selectedId === node.id;
    const isPerson = node.gender === 'male' || node.gender === 'female';
    // 图标按层级（node.icon 可覆盖）：
    // 一级目录 FolderTree；二级目录 Folder（展开 FolderOpen）；三级及更深 FileText
    const Icon =
      node.icon ||
      (depth === 0 ? FolderTree : depth === 1 ? (isOpen ? FolderOpen : Folder) : FileText);

    return (
      <div key={node.id}>
        <div
          // 点击即选中（有子级的同时展开/折叠，右侧内容跟着切到该节点）
          onClick={() => {
            onSelect && onSelect(node);
            if (hasChildren) toggle(node.id);
          }}
          onContextMenu={(e) => openCtxMenu(e, node)}
          className={
            'flex items-center gap-1.5 h-7 pr-2 cursor-pointer select-none text-sm transition-colors ' +
            (selected
              ? 'bg-primary/10 text-primary font-medium'
              : node.muted
                ? 'text-gray-300 hover:bg-gray-100 hover:text-gray-400' // muted：置灰（如未参与的培训）
                : 'text-gray-700 hover:bg-gray-100')
          }
          style={{ paddingLeft: 8 + depth * 16 }}
          title={node.label}
        >
          {/* chevron 占位：叶子也占同宽，保证图标列对齐 */}
          {hasChildren ? (
            isOpen ? (
              <ChevronDown size={13} className="shrink-0 text-gray-400" />
            ) : (
              <ChevronRight size={13} className="shrink-0 text-gray-400" />
            )
          ) : (
            <span className="w-[13px] shrink-0" />
          )}
          {isPerson ? <GenderAvatar gender={node.gender} /> : <Icon size={14} className={selected ? 'shrink-0' : 'shrink-0 text-gray-400'} />}
          <span className="flex-1 truncate">{node.label}</span>
          {node.meta && <span className="text-[10px] text-gray-400 shrink-0">{node.meta}</span>}
        </div>
        {hasChildren && isOpen && node.children.map((c) => renderRow(c, depth + 1))}
      </div>
    );
  };

  return (
    <div
      className={'flex flex-col min-h-0 ' + className}
      onContextMenu={(e) => e.preventDefault()} // 整个组件区域一律屏蔽浏览器默认右键菜单
    >
      {/* 辅助按钮条：分组模式切换 */}
      {modes && modes.length > 0 && (
        <div className="flex items-center gap-1 px-2 py-2 border-b border-gray-100">
          {modes.map((m) => {
            const MIcon = m.icon;
            return (
              <button
                key={m.value}
                onClick={() => onModeChange && onModeChange(m.value)}
                className={
                  'h-7 px-2 rounded text-xs flex items-center gap-1 transition-colors ' +
                  (mode === m.value
                    ? 'bg-primary text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200')
                }
              >
                {MIcon && <MIcon size={12} />}
                {m.label}
              </button>
            );
          })}
        </div>
      )}
      {/* 树主体 */}
      <div className="flex-1 overflow-y-auto py-1">{nodes.map((n) => renderRow(n, 0))}</div>

      {/* 内置右键菜单（fixed 定位在鼠标处） */}
      {ctxMenu && contextMenu && (
        <div
          style={{ position: 'fixed', left: ctxMenu.x, top: ctxMenu.y, zIndex: 50 }}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="w-44 py-1 bg-white rounded-md shadow-lg border border-gray-200 select-none">
            {/* 只读/提示行（如「执照题库 · 只读目录」） */}
            {menuHint && menuHint(ctxMenu.node) && (
              <div className="px-3 py-1.5 text-xs text-gray-400 flex items-center gap-1.5">
                <Lock size={12} className="shrink-0" />
                {menuHint(ctxMenu.node)}
              </div>
            )}
            {MENU_ITEMS.map((item, i) => (
              <div key={item.action}>
                {(i === 2 || i === 4) && <div className="my-1 border-t border-gray-100" />}
                <button
                  disabled={!canDo(ctxMenu.node, item.action)}
                  onClick={() => handleItem(item, ctxMenu.node)}
                  className={
                    'flex items-center gap-2 px-3 py-1.5 text-sm rounded-sm w-full text-left ' +
                    (canDo(ctxMenu.node, item.action)
                      ? 'text-gray-700 hover:bg-gray-100 cursor-pointer'
                      : 'text-gray-300 cursor-not-allowed')
                  }
                >
                  <item.icon size={13} className="shrink-0" />
                  {item.label}
                </button>
              </div>
            ))}
            {/* 删除：传了 onDelete 才显示（danger 红色） */}
            {onDelete && (
              <>
                <div className="my-1 border-t border-gray-100" />
                <button
                  disabled={!canDo(ctxMenu.node, 'delete')}
                  onClick={() => handleItem({ action: 'delete' }, ctxMenu.node)}
                  className={
                    'flex items-center gap-2 px-3 py-1.5 text-sm rounded-sm w-full text-left ' +
                    (canDo(ctxMenu.node, 'delete')
                      ? 'text-red-600 hover:bg-red-50 cursor-pointer'
                      : 'text-gray-300 cursor-not-allowed')
                  }
                >
                  <Trash2 size={13} className="shrink-0" />
                  删除
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
