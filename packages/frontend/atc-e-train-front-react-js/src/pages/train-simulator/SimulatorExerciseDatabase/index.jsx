// src/pages/train-simulator/SimulatorExerciseDatabase/index.jsx - 模拟机题库：左练习库树 + 右内容
// 左树 = FileExplorer（数据来自 PG simulator-exercise 表：年份目录 FOLDER → 12 个月 FOLDER → 练习 FILE），
// 数据由 api（/simulator-categories）拉取后转换传给 FileExplorer，右键用组件内置菜单：
//   展开/折叠、新建同级文件夹、新建子文件夹、新建同级文件、新建子文件、重命名、复制、上移、下移、删除
// 权限按节点 node_type（FOLDER / FILE）与层级置灰（后端强校验兜底）：
//   · 结构约束：
//       年份目录（顶级 FOLDER）：子级只能是月份目录（FOLDER），不能挂 FILE
//       月份目录（次一级 FOLDER）：子级只能是练习文件（FILE），不能再建目录
//       练习文件（FILE）：叶子，不能再建子级；同级只能是文件
//   · 角色策略（treeCrudPolicy）：ADMIN 全部；培训主管可 CRUD 次一级目录 + 文件（顶级年份仅 ADMIN）；
//     教员仅可 CRUD 文件；普通员工/学员全部置灰
// 右侧内容按选中节点切换：
//   练习文件（node_type=FILE）→ ExerciseEditor（有 data 直接回填；无 data 空白表单，练习编号默认填节点名）
//   目录节点（FOLDER）→ PreviewNodeContent（浅灰统计 目录数/文件数）；未选中 → 右侧留空
// 新建练习后自动选中新节点 → 直接进入 ExerciseEditor。
// URL 带当前选中节点 id：/simulator/database/:exerciseId（练习文件即练习 id，可直接分享/刷新恢复），
// 选中树节点时同步写入 URL，地址栏参数变化（前进后退/直接打开链接）时反向选中对应节点。
import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import FileExplorer from '../../../components/FileExplorer';
import ExerciseEditor from './ExerciseEditor';
import PreviewNodeContent from './PreviewNodeContent';
import useSimulatorCategoryStore from '../../../store/simulatorCategoryStore';
import usePermission from '../../../permissions/usePermission';
import { canTreeCrud, TREE_KINDS } from '../../../permissions/treeCrudPolicy';

// 在 FileExplorer 节点树里按 id 找节点（练习 id 来自 URL 参数）
function findNode(nodes, id) {
  for (const n of nodes) {
    if (n.id === id) return n;
    if (n.children) {
      const found = findNode(n.children, id);
      if (found) return found;
    }
  }
  return null;
}

export default function SimulatorExerciseDatabase() {
  const {
    nodes, selectedNode, select, loadCategories,
    createChild, createSibling, rename, duplicate, move, remove,
  } = useSimulatorCategoryStore();
  const { exerciseId } = useParams();
  const navigate = useNavigate();
  // 题库按操作分开授权：新增/复制=question.create，重命名/移动/保存内容=question.update，删除=question.delete
  const { role, hasPermission } = usePermission();
  const canCreate = hasPermission('simulator.question.create');
  const canUpdate = hasPermission('simulator.question.update');
  const canDelete = hasPermission('simulator.question.delete');
  // 角色策略：文件（练习）CRUD 允许 管理员 / 培训主管 / 教员（树节点按类型与层级置灰见下方 permissions）
  const canCreateExercise = canCreate && canTreeCrud(role, 'create', { kind: TREE_KINDS.FILE });
  const canEditExercise = canUpdate && canTreeCrud(role, 'update', { kind: TREE_KINDS.FILE });

  // 挂载拉取练习库树（年份目录 → 12 个月）
  useEffect(() => {
    loadCategories().catch(() => {}); // 失败时左树为空，不打断页面
  }, []);

  // URL ↔ 选中节点同步（以 URL 为准）：
  //   带 id → 在树里找到就选中（刷新/分享链接可恢复）；找不到（被删/链接错误）回题库根地址
  //   不带 id → 清空选中，右侧显示题库占位
  useEffect(() => {
    if (!nodes.length) return; // 等树加载完再解析 URL 里的 id
    if (!exerciseId) {
      if (selectedNode) select(null);
      return;
    }
    const target = findNode(nodes, Number(exerciseId));
    if (!target) {
      select(null);
      navigate('/simulator/database', { replace: true });
      return;
    }
    // 树刷新后选中对象同步成最新节点（重命名等操作后标题跟着变）
    if (selectedNode?.id !== target.id || selectedNode?.name !== target.name) {
      select(target);
    }
  }, [exerciseId, nodes]);

  // 点树节点：先选中，再把节点 id 写进 URL（浏览器前进后退可回看切换记录）
  const handleSelect = (node) => {
    select(node);
    navigate(`/simulator/database/${node.id}`);
  };

  // 练习文件节点 = node_type FILE（叶子，带 data 内容），展示练习说明编辑器
  const isExercise = selectedNode?.data?.node_type === 'FILE';
  const isFolder = selectedNode?.data?.node_type === 'FOLDER';

  // 「新建练习」：月份目录下直接创建（输入练习编号）；未选月份/选中年份时提示先选月份
  const handleCreateExercise = async () => {
    if (!canCreateExercise) {
      alert('没有操作权限');
      return;
    }
    const d = selectedNode?.data;
    if (!d || d.node_type !== 'FOLDER' || !d.parent_id) {
      alert('请先在左侧选择一个月份目录，再新建练习');
      return;
    }
    const name = window.prompt('请输入练习编号（如 FX-261205）：');
    if (!name || !name.trim()) return;
    try {
      const created = await createChild(selectedNode.id, name.trim(), 'FILE');
      // 新建后自动选中新练习并进入 URL → 右侧直接展示 ExerciseEditor（练习编号预填节点名）
      if (created?.id) navigate(`/simulator/database/${created.id}`);
    } catch (err) {
      alert('新建失败：' + (err.message || '未知错误'));
    }
  };

  return (
    <div className="h-full min-h-0">
      <FileExplorer
        data={nodes}
        treeTitle="目录"
        emptyContent={null}
        selectedId={selectedNode?.id}
        onSelect={handleSelect}
        // 右键菜单由 FileExplorer 内置（展开/折叠、新建同级/子文件夹、新建同级/子文件、重命名、复制、上移、下移、删除）
        // 所有人右键都可见，无权限项置灰（后端写库前再强校验）
        permissions={(node, action) => {
          if (action === 'toggle' || action === 'open') return true;
          const d = node.data || {};
          const kind = d.node_type === 'FILE' ? TREE_KINDS.FILE : TREE_KINDS.FOLDER;
          const isTopLevel = kind === TREE_KINDS.FOLDER && !d.parent_id;

          // 结构性约束（与后端树层级规则一致）：
          //   · 文件的同级只能是文件；目录不能出现在月份目录下
          //   · 只有年份（顶级）目录能新建子文件夹（月份）
          //   · 只有月份（次一级）目录能新建子文件（练习）
          if (action === 'createFolderSibling' && kind !== TREE_KINDS.FOLDER) return false;
          if (action === 'createFileSibling' && kind !== TREE_KINDS.FILE) return false;
          if (action === 'createFolder' && !(kind === TREE_KINDS.FOLDER && isTopLevel)) return false;
          if (action === 'createFile' && !(kind === TREE_KINDS.FOLDER && !isTopLevel)) return false;

          // FileExplorer 菜单动作 → 统一写操作 + 目标节点类型/层级
          let crudAction = 'update';
          let targetKind = kind;
          let targetTopLevel = isTopLevel;
          if (action === 'createFolderSibling') {
            crudAction = 'create';
            targetKind = TREE_KINDS.FOLDER;
            targetTopLevel = isTopLevel;
          } else if (action === 'createFileSibling') {
            crudAction = 'create';
            targetKind = TREE_KINDS.FILE;
            targetTopLevel = false;
          } else if (action === 'createFolder') {
            crudAction = 'create';
            targetKind = TREE_KINDS.FOLDER;
            targetTopLevel = false;
          } else if (action === 'createFile') {
            crudAction = 'create';
            targetKind = TREE_KINDS.FILE;
            targetTopLevel = false;
          } else if (action === 'copy') {
            crudAction = 'copy';
          } else if (action === 'delete') {
            crudAction = 'delete';
          }

          // 接口 RBAC 权限（与后端路由 requirePermission 对应）
          const rbacOk =
            crudAction === 'create' || crudAction === 'copy'
              ? canCreate
              : crudAction === 'delete'
                ? canDelete
                : canUpdate;
          if (!rbacOk) return false;

          return canTreeCrud(role, crudAction, { kind: targetKind, isTopLevel: targetTopLevel });
        }}
        // 新建同级：与当前节点同类型（文件→文件，目录→目录），挂到同一父级；顶层目录的同级仍是顶级目录
        onCreateFolderSibling={(node, name) => createSibling(node.id, name)}
        onCreateFileSibling={(node, name) => createSibling(node.id, name)}
        // 新建子级：年份目录下建月份目录（FOLDER），月份目录下建练习文件（FILE）
        onCreateFolder={(node, name) => createChild(node.id, name, 'FOLDER')}
        onCreateFile={(node, name) => createChild(node.id, name, 'FILE')}
        onMoveUp={(node) => move(node.id, -1)}
        onMoveDown={(node) => move(node.id, 1)}
        onRename={(node, name) => rename(node.id, name)}
        onCopy={(node) => duplicate(node.id)}
        onDelete={(node) => remove(node.id)}
        renderContent={() => {
          if (isExercise) {
            // 选中练习文件：直接展示编辑器的练习说明（有 data 回填，无 data 空白且练习编号填节点名）
            // key 换节点时重置编辑器
            return (
              <ExerciseEditor
                key={selectedNode.id}
                node={selectedNode.data}
                nodeName={selectedNode.name || selectedNode.data?.name}
                readOnly={!canEditExercise}
              />
            );
          }
          if (isFolder) {
            // 选中目录节点（年份/月份）：浅灰文字统计该目录内目录数 / 练习数
            return (
              <PreviewNodeContent
                node={selectedNode}
                onCreateExercise={canCreateExercise ? handleCreateExercise : undefined}
              />
            );
          }
          // 未选中任何节点：右侧留空
          return null;
        }}
      />
    </div>
  );
}
