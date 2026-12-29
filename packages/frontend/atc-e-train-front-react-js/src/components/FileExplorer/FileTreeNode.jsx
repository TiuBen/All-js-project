import React from 'react';
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  File,
  FileText,
} from 'lucide-react';

export default function FileTreeNode({
  node,
  depth,
  expanded,
  selected,
  onToggle,
  onSelect,
  onContextMenu,
  renderIcon,
}) {
  const isFolder = node.type === 'folder';
  const hasChildren = isFolder && Array.isArray(node.children) && node.children.length > 0;
  const Icon = isFolder ? (expanded ? FolderOpen : Folder) : (node.iconComponent || FileText);

  return (
    <div>
      <div
        role="treeitem"
        aria-selected={selected}
        aria-expanded={isFolder ? expanded : undefined}
        tabIndex={0}
        onClick={() => {
          onSelect(node);
          if (isFolder) onToggle(node.id);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onSelect(node);
            if (isFolder) onToggle(node.id);
          } else if (event.key === 'ArrowRight' && isFolder && !expanded) {
            onToggle(node.id);
          } else if (event.key === 'ArrowLeft' && isFolder && expanded) {
            onToggle(node.id);
          }
        }}
        onContextMenu={(event) => onContextMenu(event, node)}
        className={[
          'flex h-8 items-center gap-1.5 pr-2 text-sm cursor-pointer select-none rounded-sm',
          selected ? 'bg-blue-100 text-blue-800' : 'text-gray-700 hover:bg-gray-100',
          node.disabled ? 'opacity-40' : '',
        ].join(' ')}
        style={{ paddingLeft: 8 + depth * 16 }}
        title={node.name}
      >
        {isFolder ? (
          expanded ? <ChevronDown size={14} className="shrink-0 text-gray-400" /> :
            <ChevronRight size={14} className="shrink-0 text-gray-400" />
        ) : <span className="w-[14px] shrink-0" />}
        {renderIcon ? renderIcon(node, { expanded, depth }) : <Icon size={15} className="shrink-0 text-gray-500" />}
        <span className="min-w-0 flex-1 truncate">{node.name}</span>
        {node.meta != null && <span className="shrink-0 text-xs text-gray-400">{node.meta}</span>}
      </div>

      {isFolder && expanded && hasChildren && (
        <div role="group">
          {node.children.map((child) => (
            <FileTreeNode
              key={child.id}
              node={child}
              depth={depth + 1}
              expanded={false /* controlled by parent renderer below */}
              selected={false}
              onToggle={onToggle}
              onSelect={onSelect}
              onContextMenu={onContextMenu}
              renderIcon={renderIcon}
            />
          ))}
        </div>
      )}
    </div>
  );
}
