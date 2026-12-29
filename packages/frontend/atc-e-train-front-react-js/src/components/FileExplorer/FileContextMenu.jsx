import React, { useEffect } from 'react';
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  ChevronDown,
  Copy,
  FilePlus2,
  FolderOpen,
  FolderPlus,
  Info,
  Pencil,
  Trash2,
} from 'lucide-react';

const ICONS = {
  open: FolderOpen,
  toggle: ChevronDown,
  createFolderSibling: FolderPlus,
  createFolder: FolderPlus,
  createFileSibling: FilePlus2,
  createFile: FilePlus2,
  rename: Pencil,
  copy: Copy,
  move: ArrowRightLeft,
  moveUp: ArrowUp,
  moveDown: ArrowDown,
  delete: Trash2,
  properties: Info,
};

export const DEFAULT_FOLDER_MENU = [
  { id: 'toggle', label: '展开 / 折叠', action: 'toggle' },
  { id: 'createFolderSibling', label: '新建同级文件夹', action: 'createFolderSibling' },
  { id: 'createFolder', label: '新建子文件夹', action: 'createFolder' },
  { id: 'createFileSibling', label: '新建同级文件', action: 'createFileSibling', separatorBefore: true },
  { id: 'createFile', label: '新建子文件', action: 'createFile' },
  { id: 'rename', label: '重命名', action: 'rename', separatorBefore: true },
  { id: 'copy', label: '复制', action: 'copy' },
  { id: 'moveUp', label: '上移', action: 'moveUp' },
  { id: 'moveDown', label: '下移', action: 'moveDown' },
  { id: 'delete', label: '删除', action: 'delete', danger: true, separatorBefore: true },
];

export const DEFAULT_FILE_MENU = [
  { id: 'createFolderSibling', label: '新建同级文件夹', action: 'createFolderSibling' },
  { id: 'createFileSibling', label: '新建同级文件', action: 'createFileSibling', separatorBefore: true },
  { id: 'rename', label: '重命名', action: 'rename', separatorBefore: true },
  { id: 'copy', label: '复制', action: 'copy' },
  { id: 'moveUp', label: '上移', action: 'moveUp' },
  { id: 'moveDown', label: '下移', action: 'moveDown' },
  { id: 'delete', label: '删除', action: 'delete', danger: true, separatorBefore: true },
];

export default function FileContextMenu({ menu, onAction, onClose }) {
  useEffect(() => {
    if (!menu) return undefined;
    const close = () => onClose();
    const keydown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('click', close);
    document.addEventListener('keydown', keydown);
    return () => {
      document.removeEventListener('click', close);
      document.removeEventListener('keydown', keydown);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  return (
    <div
      className="fixed z-[1000] min-w-48 rounded-md border border-gray-200 bg-white py-1 shadow-xl"
      style={{ left: menu.x, top: menu.y }}
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
    >
      {menu.items.map((item) => {
        const Icon = item.icon || ICONS[item.action];
        const disabled = item.disabled === true;
        return (
          <React.Fragment key={item.id || item.action}>
            {item.separatorBefore && <div className="my-1 border-t border-gray-100" />}
            <button
              type="button"
              disabled={disabled}
              onClick={() => onAction(item, menu.node)}
              className={[
                'flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm',
                disabled ? 'cursor-not-allowed text-gray-300' :
                  item.danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-700 hover:bg-gray-100',
              ].join(' ')}
            >
              {Icon && <Icon size={14} className="shrink-0" />}
              {item.label}
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}
