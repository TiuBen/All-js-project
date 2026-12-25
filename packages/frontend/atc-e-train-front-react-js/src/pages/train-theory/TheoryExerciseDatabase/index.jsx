// src/pages/train-theory/TheoryExerciseDatabase/index.jsx - 理论题库：左目录树 + 右题目分页列表
// 左树 = 真实目录树（PG theory-category：执照题库/地方题库 → 部分 → 大类），api 拉取后传 data，
// 右键用 TreeViewer 内置菜单（六操作 + 删除），权限按 tree_type 置灰（后端强校验兜底）：
//   执照题库（LICENSE）：整棵子树只读，菜单只显示只读提示
//   地方题库根节点：仅可新建子级（根由系统固定）
//   地方题库普通节点：全部可用（上移/下移按边界置灰）
// 右侧 = 题目分页列表（theory-db 表，导入的执照题库只读数据；选中目录含子目录）
import { useEffect } from 'react';
import TreeViewer from '../../../components/TreeViewer';
import useTheoryCategoryStore from '../../../store/theoryCategoryStore';
import QuestionList from './QuestionList';
import usePermission from '../../../permissions/usePermission';

export default function TheoryExerciseDatabase() {
  const {
    nodes, selectedNode, select, loadCategories,
    createChild, createSibling, rename, remove, move,
  } = useTheoryCategoryStore();
  // 目录按操作分开授权：新增=theory.question.create，改名/移动=update，删除=delete；无权限时只读浏览题库
  const { hasPermission } = usePermission();
  const canCreate = hasPermission('theory.question.create');
  const canUpdate = hasPermission('theory.question.update');
  const canDelete = hasPermission('theory.question.delete');
  const canManage = canCreate || canUpdate || canDelete;

  // 挂载拉取目录树（执照题库/地方题库 → 部分 → 大类）
  useEffect(() => {
    loadCategories().catch(() => {}); // 失败时左树为空，不打断页面
  }, []);

  return (
    <div className="flex gap-2 h-full min-h-0">
      <aside className="w-64 shrink-0 card p-0 flex flex-col overflow-hidden">
        <TreeViewer
          data={nodes} // 目录树由 api（/theory-categories）拉取后传入
          selectedId={selectedNode?.id}
          onSelect={select}
          contextMenu={canManage}
          // 置灰规则：执照题库只读；地方题库根仅可新建子级；其余全部可用
          permissions={(node, action) => {
            if (!canManage) return false;
            // 先按动作校验权限：新建类=create，删除=delete，其余=update
            if (action === 'createChild' || action === 'createSibling') {
              if (!canCreate) return false;
            } else if (action === 'delete') {
              if (!canDelete) return false;
            } else if (!canUpdate) {
              return false;
            }
            const d = node.data || {};
            if (d.tree_type === 'LICENSE') return false;
            if (!d.parent_id) return action === 'createChild';
            return true;
          }}
          // 执照题库节点菜单顶部显示只读提示
          menuHint={(node) =>
            node.data?.tree_type === 'LICENSE' ? '执照题库 · 只读目录' : null
          }
          // TreeViewer 的回调统一抛节点对象，这里取 id 调 store 方法
          onCreateChild={(node, name) => createChild(node.id, name)}
          onCreateSibling={(node, name) => createSibling(node.id, name)}
          onMove={(node, dir) => move(node.id, dir)}
          onRename={(node, name) => rename(node.id, name)}
          onDelete={(node) => remove(node.id)}
          // 理论题库没有复制接口 → 不传 onCopy，「复制」自动置灰
        />
      </aside>
      <section className="flex-1 min-w-0 card overflow-hidden">
        <QuestionList />
      </section>
    </div>
  );
}
