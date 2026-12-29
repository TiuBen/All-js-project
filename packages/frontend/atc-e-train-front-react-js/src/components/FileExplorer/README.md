# FileExplorer（React + JavaScript）

一个可复用的 Windows 风格左侧目录树 + 右侧业务内容区域组件。

## 依赖

- React
- `lucide-react`
- Tailwind CSS（示例样式使用 Tailwind utility classes）

安装图标依赖：

```bash
npm install lucide-react
```

## 文件结构

```text
src/
├── components/
│   └── FileExplorer/
│       ├── index.js
│       ├── FileExplorer.jsx
│       ├── FileTreeNode.jsx
│       ├── FileContextMenu.jsx
│       └── fileExplorerUtils.js
└── pages/
    └── FileExplorerExample.jsx
```

## 节点数据结构

```js
{
  id: 'folder-1',
  name: '模拟机题库',
  type: 'folder', // folder | file
  children: [],   // folder 可有 children；file 不应有 children
}
```

业务文件可增加 `fileType` 和 `data`：

```js
{
  id: 'exercise-1',
  name: '进近检查',
  type: 'file',
  fileType: 'simulator-exercise',
  data: { exerciseId: '123' }
}
```

## 基本用法

```jsx
import FileExplorer from '@/components/FileExplorer';

<FileExplorer
  data={treeData}
  onSelect={(node) => console.log(node)}
  onOpen={(node) => console.log('open', node)}
  onCreateFolder={(parent, name, proposedNode) => api.createFolder(parent.id, name)}
  onCreateFile={(parent, name, proposedNode) => api.createFile(parent.id, name)}
  onRename={(node, name) => api.rename(node.id, name)}
  onDelete={(node) => api.remove(node.id)}
  onCopy={(node) => api.copy(node.id)}
  onMove={(node) => openMoveDialog(node)}
  onProperties={(node) => openProperties(node)}
  renderContent={({ selectedNode }) => (
    selectedNode ? <YourBusinessPanel node={selectedNode} /> : <EmptyPanel />
  )}
/>
```

## 右键菜单定制

`getContextMenuItems(node)` 返回菜单项数组。内置 action：

- `open`
- `createFolder`
- `createFile`
- `rename`
- `copy`
- `move`
- `delete`
- `properties`

自定义 action 可传 `onSelect(node)`：

```jsx
const getContextMenuItems = (node) => [
  { id: 'open', label: '打开', action: 'open' },
  {
    id: 'editQuestion',
    label: '编辑试题',
    action: 'editQuestion',
    onSelect: (selectedNode) => openQuestionEditor(selectedNode),
  },
];
```

权限回调：

```jsx
permissions={(node, action) => {
  if (node.readOnly && ['rename', 'delete'].includes(action)) return false;
  return true;
}}
```

注意：权限回调返回 `false` 会禁用菜单项。后端仍必须校验权限和目录规则。

## 重要说明

1. 本组件不内置固定层级限制。每个业务页面可通过 `permissions` 和自己的创建回调实现不同规则。
2. 组件不直接修改传入的 `data`。创建、重命名、删除等操作由页面回调调用后端 API，并更新页面数据。
3. `onCreateFolder(parentNode, name, proposedNode)` 和 `onCreateFile(parentNode, name, proposedNode)` 的第三个参数是组件生成的建议节点；实际项目可使用后端返回的节点。
4. `renderContent` 决定右侧展示什么业务组件。
5. 点击文件夹会选中并展开/折叠；点击文件会选中并触发 `onOpen`。
6. 当前版本提供基础目录树与右键操作入口；复制、移动、属性等具体行为由业务页面实现。
7. 如果项目没有使用 Tailwind，需要将组件中的 className 替换为项目自己的 CSS。
