import React, { useState } from 'react';
import FileExplorer from './FileExplorer';
import {
  appendChildNode,
  cloneNodeWithNewIds,
  insertSiblingNode,
  moveNodeInTree,
} from './fileExplorerUtils';

const initialTree = [
  {
    id: 'simulator',
    name: '模拟机题库',
    type: 'folder',
    children: [
      {
        id: 'passenger',
        name: '客运航班',
        type: 'folder',
        children: [
          {
            id: 'approach',
            name: '进近检查',
            type: 'file',
            fileType: 'simulator-exercise',
            data: { exerciseId: 'EX-001' },
          },
        ],
      },
    ],
  },
];

export default function FileExplorerExample() {
  const [tree, setTree] = useState(initialTree);

  // 示例仅演示接口接法。真实项目中建议在这些回调里调用 API，
  // 再用服务端返回的新树数据更新 state。
  const handleCreateFolder = async (parent, name, newNode) => {
    setTree((previous) => appendChildNode(previous, parent.id, newNode));
  };

  const handleCreateFolderSibling = async (target, name, newNode) => {
    setTree((previous) => insertSiblingNode(previous, target.id, newNode).nodes);
  };

  const handleCreateFileSibling = async (target, name, newNode) => {
    setTree((previous) => insertSiblingNode(previous, target.id, newNode).nodes);
  };

  const handleCreateFile = async (parent, name, newNode) => {
    setTree((previous) => appendChildNode(previous, parent.id, newNode));
  };

  const handleCopy = async (target) => {
    const copy = cloneNodeWithNewIds(target);
    copy.name = `${target.name} 副本`;
    setTree((previous) => insertSiblingNode(previous, target.id, copy).nodes);
  };

  const handleMoveUp = async (target) => {
    setTree((previous) => moveNodeInTree(previous, target.id, -1));
  };

  const handleMoveDown = async (target) => {
    setTree((previous) => moveNodeInTree(previous, target.id, 1));
  };

  const handleRename = async (target, name) => {
    setTree((previous) => {
      const rename = (nodes) => nodes.map((node) =>
        node.id === target.id ? { ...node, name } :
          node.children ? { ...node, children: rename(node.children) } : node
      );
      return rename(previous);
    });
  };

  const handleDelete = async (target) => {
    const remove = (nodes) => nodes
      .filter((node) => node.id !== target.id)
      .map((node) => node.children ? { ...node, children: remove(node.children) } : node);
    setTree((previous) => remove(previous));
  };

  return (
    <div className="h-[600px]">
      <FileExplorer
        data={tree}
        onCreateFolderSibling={handleCreateFolderSibling}
        onCreateFileSibling={handleCreateFileSibling}
        onCreateFolder={handleCreateFolder}
        onCreateFile={handleCreateFile}
        onRename={handleRename}
        onCopy={handleCopy}
        onMoveUp={handleMoveUp}
        onMoveDown={handleMoveDown}
        onDelete={handleDelete}
        onOpen={(node) => {
          if (node.type === 'file') console.log('打开业务文件：', node.fileType, node.data);
        }}
        renderContent={({ selectedNode }) => {
          if (!selectedNode) return <div className="p-6 text-gray-400">请选择左侧项目</div>;
          if (selectedNode.type === 'folder') {
            return <div className="p-6"><h2 className="text-lg font-semibold">{selectedNode.name}</h2><p className="mt-2 text-sm text-gray-500">这里可以放目录概览、子项统计等内容。</p></div>;
          }
          if (selectedNode.fileType === 'simulator-exercise') {
            return <div className="p-6"><h2 className="text-lg font-semibold">模拟机练习详情</h2><p className="mt-2 text-sm text-gray-500">练习 ID：{selectedNode.data?.exerciseId}</p><p className="mt-3">这里替换成你的 SimulatorExerciseDetail 组件。</p></div>;
          }
          return <div className="p-6">暂不支持的文件类型</div>;
        }}
      />
    </div>
  );
}
