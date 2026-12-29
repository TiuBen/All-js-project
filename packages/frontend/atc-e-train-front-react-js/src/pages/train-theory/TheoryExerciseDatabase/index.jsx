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
import { canTreeCrud, TREE_KINDS } from '../../../permissions/treeCrudPolicy';

export default function TheoryExerciseDatabase() {
  const {
    nodes, selectedNode, select, loadCategories,
    createChild, createSibling, rename, remove, move,
  } = useTheoryCategoryStore();
  // 目录按操作分开授权：新增=theory.question.create，改名/移动=update，删除=delete；无权限时只读浏览题库
  const { role, hasPermission } = usePermission();
  const canCreate = hasPermission('theory.question.create');
  const canUpdate = hasPermission('theory.question.update');
  const canDelete = hasPermission('theory.question.delete');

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
          // 所有人右键都展示菜单，无权限项由 permissions 置灰（后端写库前再强校验）
          contextMenu
          // 置灰规则（后端强校验兜底）：
          //   结构：执照题库整棵只读；地方题库根仅可新建子级（根由系统固定）
          //   角色：管理员/培训主管可 CRUD 次一级及以下目录（顶级目录仅管理员且根固定不可改）；
          //        教员不可操作目录（仅可 CRUD 模拟机练习）；普通员工/学员全部置灰
          permissions={(node, action) => {
            const d = node.data || {};
            const isTopLevel = !d.parent_id;

            // 结构性约束（与后端目录规则一致）
            if (d.tree_type === 'LICENSE') return false;
            if (isTopLevel && action !== 'createChild') return false;

            // TreeViewer 菜单动作 → 统一写操作（理论目录全部是 FOLDER）
            let crudAction = 'update';
            if (action === 'createChild' || action === 'createSibling') crudAction = 'create';
            else if (action === 'delete') crudAction = 'delete';
            else if (action === 'copy') crudAction = 'copy';

            // 接口 RBAC 权限（与后端路由 requirePermission 对应）
            const rbacOk =
              crudAction === 'create' || crudAction === 'copy'
                ? canCreate
                : crudAction === 'delete'
                  ? canDelete
                  : canUpdate;
            if (!rbacOk) return false;

            // createChild 是在当前节点下新建子目录 → 新目录不是顶级；其余动作按当前节点层级
            const targetTopLevel = action === 'createChild' ? false : isTopLevel;
            return canTreeCrud(role, crudAction, {
              kind: TREE_KINDS.FOLDER,
              isTopLevel: targetTopLevel,
            });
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
