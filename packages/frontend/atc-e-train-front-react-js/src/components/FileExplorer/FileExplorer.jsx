import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Folder, FolderOpen, FileText } from 'lucide-react';
import FileContextMenu, { DEFAULT_FILE_MENU, DEFAULT_FOLDER_MENU } from './FileContextMenu';
import { defaultCreateNode, findNode } from './fileExplorerUtils';

function defaultMenuFor(node) {
  return node.type === 'folder' ? DEFAULT_FOLDER_MENU : DEFAULT_FILE_MENU;
}

/**
 * Generic Windows-style tree/file explorer.
 *
 * Node shape:
 * { id, name, type: 'folder'|'file', children?: Node[], fileType?: string, data?: any }
 *
 * Data mutations are intentionally delegated to the host page/backend through callbacks.
 */
export default function FileExplorer({
  data = [],
  selectedId,
  onSelect,
  onOpen,
  getContextMenuItems,
  permissions,
  onCreateFolderSibling,
  onCreateFileSibling,
  onCreateFolder,
  onCreateFile,
  onRename,
  onDelete,
  onCopy,
  onMove,
  onMoveUp,
  onMoveDown,
  onProperties,
  renderIcon,
  renderContent,
  emptyContent = <div className="p-6 text-sm text-gray-400">请选择一个文件或文件夹</div>,
  className = '',
  treeTitle = '目录',
  showTreeHeader = true,
  confirmDelete = true,
  contextMenu = true,
  treeOnly = false,
}) {
  const [internalSelectedId, setInternalSelectedId] = useState(null);
  const [expanded, setExpanded] = useState({});
  const [menu, setMenu] = useState(null);

  const activeId = selectedId !== undefined ? selectedId : internalSelectedId;
  const selectedNode = useMemo(
    () => activeId == null ? null : findNode(data, activeId)?.node || null,
    [data, activeId]
  );

  const selectNode = useCallback((node) => {
    if (selectedId === undefined) setInternalSelectedId(node.id);
    onSelect?.(node);
  }, [selectedId, onSelect]);

  const toggleFolder = useCallback((id) => {
    setExpanded((previous) => ({ ...previous, [id]: !previous[id] }));
  }, []);

  // 外部设置选中节点（如 URL 直达/刷新恢复）时，自动展开其所有祖先目录让选中项可见
  useEffect(() => {
    if (selectedId === undefined || selectedId === null) return;
    setExpanded((previous) => {
      const next = { ...previous };
      let changed = false;
      const walk = (list) => {
        for (const node of list || []) {
          if (node.id === selectedId) return true;
          if (Array.isArray(node.children) && walk(node.children)) {
            if (!next[node.id]) {
              next[node.id] = true;
              changed = true;
            }
            return true;
          }
        }
        return false;
      };
      walk(data);
      return changed ? next : previous;
    });
  }, [selectedId, data]);

  const openMenu = (event, node) => {
    event.preventDefault();
    event.stopPropagation();
    if (!contextMenu) return;
    selectNode(node);
    const base = getContextMenuItems
      ? getContextMenuItems(node)
      : defaultMenuFor(node);
    const location = findNode(data, node.id);
    const items = (base || []).map((item) => {
      const allowed = permissions ? permissions(node, item.action) !== false : true;
      let disabled = item.disabled === true || !allowed;
      // 同级首尾节点的上移/下移置灰
      if (location) {
        if (item.action === 'moveUp' && location.index === 0) disabled = true;
        if (item.action === 'moveDown' && location.index === location.siblings.length - 1) disabled = true;
      }
      return { ...item, disabled };
    });
    setMenu({ x: event.clientX, y: event.clientY, node, items });
  };

  const runMenuAction = async (item, node) => {
    setMenu(null);
    const action = item.action;
    try {
      if (item.disabled) return;
      if (action === 'open') {
        onOpen?.(node);
        return;
      }
      if (action === 'toggle') {
        if (node.type === 'folder') toggleFolder(node.id);
        return;
      }
      if (action === 'createFolderSibling') {
        const name = window.prompt('新建同级文件夹名称：');
        if (!name?.trim()) return;
        if (!onCreateFolderSibling) return;
        const newNode = defaultCreateNode({ type: 'folder', name: name.trim() });
        await onCreateFolderSibling(node, name.trim(), newNode);
        return;
      }
      if (action === 'createFileSibling') {
        const name = window.prompt('新建同级文件名称：');
        if (!name?.trim()) return;
        if (!onCreateFileSibling) return;
        const newNode = defaultCreateNode({ type: 'file', name: name.trim() });
        await onCreateFileSibling(node, name.trim(), newNode);
        return;
      }
      if (action === 'createFolder' || action === 'createFile') {
        const name = window.prompt(action === 'createFolder' ? '新建子文件夹名称：' : '新建子文件名称：');
        if (!name?.trim()) return;
        const type = action === 'createFolder' ? 'folder' : 'file';
        const callback = type === 'folder' ? onCreateFolder : onCreateFile;
        if (!callback) return;
        await callback(node, name.trim(), defaultCreateNode({ type, name: name.trim() }));
        if (type === 'folder') setExpanded((previous) => ({ ...previous, [node.id]: true }));
        return;
      }
      if (action === 'rename') {
        const name = window.prompt('重命名为：', node.name);
        if (!name?.trim() || name.trim() === node.name) return;
        await onRename?.(node, name.trim());
        return;
      }
      if (action === 'delete') {
        if (confirmDelete && !window.confirm(`确认删除「${node.name}」？`)) return;
        await onDelete?.(node);
        return;
      }
      if (action === 'copy') return await onCopy?.(node);
      if (action === 'move') return await onMove?.(node);
      if (action === 'moveUp') return await onMoveUp?.(node);
      if (action === 'moveDown') return await onMoveDown?.(node);
      if (action === 'properties') return onProperties?.(node);
      // Custom action handlers are supplied through item.onSelect.
      if (typeof item.onSelect === 'function') await item.onSelect(node);
    } catch (error) {
      if (error?.message !== 'cancelled') {
        window.alert(error?.message || '操作失败');
      }
    }
  };

  const renderRows = (nodes, depth = 0) => (nodes || []).map((node) => {
    const isFolder = node.type === 'folder';
    const isExpanded = !!expanded[node.id];
    const selected = activeId === node.id;
    const hasChildren = isFolder && Array.isArray(node.children) && node.children.length > 0;
    const Icon = isFolder ? (isExpanded ? FolderOpen : Folder) : FileText;
    return (
      <div key={node.id}>
        <div
          role="treeitem"
          aria-selected={selected}
          aria-expanded={isFolder ? isExpanded : undefined}
          tabIndex={0}
          onClick={() => {
            selectNode(node);
            if (isFolder) toggleFolder(node.id);
            else onOpen?.(node);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              selectNode(node);
              if (isFolder) toggleFolder(node.id);
              else onOpen?.(node);
            } else if (event.key === 'ArrowRight' && isFolder && !isExpanded) {
              toggleFolder(node.id);
            } else if (event.key === 'ArrowLeft' && isFolder && isExpanded) {
              toggleFolder(node.id);
            }
          }}
          onContextMenu={(event) => openMenu(event, node)}
          className={[
            'flex h-8 items-center gap-1.5 pr-2 text-sm cursor-pointer select-none rounded-sm',
            selected ? 'bg-blue-100 text-blue-800' : 'text-gray-700 hover:bg-gray-100',
            node.disabled ? 'opacity-40' : '',
          ].join(' ')}
          style={{ paddingLeft: 8 + depth * 16 }}
          title={node.name}
        >
          {isFolder ? (
            isExpanded ? <span className="w-[14px] text-gray-400">⌄</span> :
              <span className="w-[14px] text-gray-400">›</span>
          ) : <span className="w-[14px]" />}
          {renderIcon ? renderIcon(node, { expanded: isExpanded, depth }) :
            <Icon size={15} className="shrink-0 text-gray-500" />}
          <span className="min-w-0 flex-1 truncate">{node.name}</span>
          {node.meta != null && <span className="shrink-0 text-xs text-gray-400">{node.meta}</span>}
        </div>
        {isFolder && isExpanded && hasChildren && (
          <div role="group">{renderRows(node.children, depth + 1)}</div>
        )}
      </div>
    );
  });

  return (
    <div
      className={`flex min-h-0 h-full overflow-hidden rounded-lg border border-gray-200 bg-white ${className}`}
      onContextMenu={(event) => { if (!contextMenu) event.preventDefault(); }}
    >
      <aside className={`flex flex-col ${treeOnly ? 'w-full border-r-0' : 'w-64 min-w-[12rem] border-r border-gray-200'}`}>
        {showTreeHeader && (
          <div className="border-b border-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
            {treeTitle}
          </div>
        )}
        <div role="tree" className="min-h-0 flex-1 overflow-auto p-1">
          {renderRows(data)}
        </div>
      </aside>
      {!treeOnly && (
        <main className="min-w-0 flex-1 overflow-auto">
          {renderContent
            ? renderContent({ selectedNode, selectedId: activeId, refreshSelection: () => {} })
            : selectedNode
              ? <div className="p-5">
                  <div className="mb-2 text-lg font-semibold text-gray-800">{selectedNode.name}</div>
                  <div className="text-sm text-gray-500">
                    {selectedNode.type === 'folder' ? '文件夹' : (selectedNode.fileType || '文件')}
                  </div>
                </div>
              : emptyContent}
        </main>
      )}
      <FileContextMenu
        menu={menu}
        onClose={() => setMenu(null)}
        onAction={runMenuAction}
      />
    </div>
  );
}
