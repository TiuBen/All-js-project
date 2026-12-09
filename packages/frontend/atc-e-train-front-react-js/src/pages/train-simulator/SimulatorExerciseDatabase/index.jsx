// src/pages/train-simulator/SimulatorExerciseDatabase/index.jsx - 模拟机题库：左目录树 + 右内容
// 左树 = 模拟机培训目录树（PG simulator-category 表：2025/2026 年 → 1 月-12 月），
// 数据由 api（/simulator-categories）拉取后传 TreeViewer 的 data，右键用内置菜单（六操作），
// 权限按 tree_type 置灰（后端强校验兜底）：
//   YEAR = 系统固定骨架：
//     - 年份顶层（2025/2026 年）：全部操作不可用（固定 2 个年份，不增不移不改）
//     - 月份（1-12 月）：仅「新建子级」可用 —— 练习条目挂在月份名下
//   CUSTOM = 用户自建节点：六项操作全部可用（上移/下移按边界置灰）
// 右侧内容按选中节点切换：
//   叶子节点（无子节点）→ ExerciseEditor 练习说明（按目录 id 调 /simulator-dbs 拉取内容）
//   有子节点的目录     → 占位提示
import { useEffect } from 'react';
import TreeViewer from '../../../components/TreeViewer';
import ExerciseEditor from './ExerciseEditor/ExerciseEditor';
import useSimulatorCategoryStore from '../../../store/simulatorCategoryStore';

export default function SimulatorExerciseDatabase() {
  const {
    nodes, selectedNode, select, loadCategories,
    createChild, createSibling, rename, duplicate, move, remove,
  } = useSimulatorCategoryStore();

  // 挂载拉取目录树（2025/2026 年 → 12 个月）
  useEffect(() => {
    loadCategories().catch(() => {}); // 失败时左树为空，不打断页面
  }, []);

  // 叶子节点 = 没有子节点（对应练习条目），展示练习说明编辑器；key 换节点时重置表单初始值
  const isLeaf = selectedNode && !(selectedNode.children && selectedNode.children.length);

  return (
    <div className="flex gap-2 h-full min-h-0">
      <aside className="w-64 shrink-0 card p-0 flex flex-col overflow-hidden">
        <TreeViewer
          data={nodes} // 目录树由 api（/simulator-categories）拉取后传入
          selectedId={selectedNode?.id}
          onSelect={select}
          contextMenu
          // 置灰规则：年份骨架全禁；月份骨架只可新建子级；自建节点全部可用
          permissions={(node, action) => {
            const d = node.data || {};
            const isSkeleton = d.tree_type === 'YEAR';
            const isYear = isSkeleton && !d.parent_id;
            if (isYear) return false;
            if (isSkeleton) return action === 'createChild';
            return true;
          }}
          // 年份顶层节点菜单顶部显示只读提示
          menuHint={(node) =>
            node.data?.tree_type === 'YEAR' && !node.data?.parent_id ? '年份骨架 · 只读' : null
          }
          // TreeViewer 的回调统一抛节点对象，这里取 id 调 store 方法
          onCreateChild={(node, name) => createChild(node.id, name)}
          onCreateSibling={(node, name) => createSibling(node.id, name)}
          onMove={(node, dir) => move(node.id, dir)}
          onRename={(node, name) => rename(node.id, name)}
          onCopy={(node) => duplicate(node.id)}
          onDelete={(node) => remove(node.id)}
        />
      </aside>
      <section className="flex-1 min-w-0 card overflow-y-auto">
        {isLeaf ? (
          // key 换节点时重置编辑器；categoryId 用于按目录拉取 simulator-db 记录，nodeName 显示在标题
          <ExerciseEditor key={selectedNode.id} categoryId={selectedNode.id} nodeName={selectedNode.name} />
        ) : (
          <div className="h-full flex items-center justify-center">
            <span className="text-base font-medium text-gray-300">
              {selectedNode ? selectedNode.name : '模拟机题库'}
            </span>
          </div>
        )}
      </section>
    </div>
  );
}
