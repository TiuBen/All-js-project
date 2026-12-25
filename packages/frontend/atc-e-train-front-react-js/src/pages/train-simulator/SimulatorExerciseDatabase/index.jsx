// src/pages/train-simulator/SimulatorExerciseDatabase/index.jsx - 模拟机题库：左练习库树 + 右内容
// 左树 = 模拟机练习库（PG simulator-exercise 表：年份目录 → 12 个月 → 练习 EXERCISE），
// 数据由 api（/simulator-categories）拉取后传 TreeViewer 的 data，右键用内置菜单（六操作），
// 权限按 node_type 置灰（后端强校验兜底）：
//   年份顶层（parent_id 为空的 FOLDER）：不可新建子级（固定 12 个月），可新建同级（新建年份）及其余操作
//   月份（FOLDER）：仅「新建子级」等，不可新建同级（年份下固定 12 个月）—— 练习（EXERCISE）挂在月份名下
//   练习（EXERCISE）：重命名/复制/上移/下移/删除可用，不可新建子级（练习是叶子）
// 右侧内容按选中节点切换：
//   练习节点（node_type=EXERCISE）→ ExerciseEditor（有 data 直接回填；无 data 空白表单，练习编号默认填节点名）
//   目录节点（FOLDER）→ PreviewNodeContent（浅灰统计 目录数/练习数）；未选中 → 右侧留空
// 新建练习后自动选中新节点 → 直接进入 ExerciseEditor。
// URL 带当前选中节点 id：/simulator/database/:exerciseId（练习节点即练习 id，可直接分享/刷新恢复），
// 选中树节点时同步写入 URL，地址栏参数变化（前进后退/直接打开链接）时反向选中对应节点。
import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import TreeViewer from '../../../components/TreeViewer';
import ExerciseEditor from './ExerciseEditor';
import PreviewNodeContent from './PreviewNodeContent';
import useSimulatorCategoryStore from '../../../store/simulatorCategoryStore';
import usePermission from '../../../permissions/usePermission';

// 在 TreeViewer 节点树里按 id 找节点（练习 id 来自 URL 参数）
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
  const { hasPermission } = usePermission();
  const canCreate = hasPermission('simulator.question.create');
  const canUpdate = hasPermission('simulator.question.update');
  const canDelete = hasPermission('simulator.question.delete');
  const canManage = canCreate || canUpdate || canDelete;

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

  // 练习节点 = node_type EXERCISE（叶子，带 data 内容），展示练习说明编辑器
  const isExercise = selectedNode?.data?.node_type === 'EXERCISE';
  const isFolder = selectedNode?.data?.node_type === 'FOLDER';

  // 「新建练习」：月份目录下直接创建（输入练习编号）；未选月份/选中年份时提示先选月份
  const handleCreateExercise = async () => {
    if (!canCreate) {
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
      const created = await createChild(selectedNode.id, name.trim(), 'EXERCISE');
      // 新建后自动选中新练习并进入 URL → 右侧直接展示 ExerciseEditor（练习编号预填节点名）
      if (created?.id) navigate(`/simulator/database/${created.id}`);
    } catch (err) {
      alert('新建失败：' + (err.message || '未知错误'));
    }
  };

  return (
    <div className="flex gap-2 h-full min-h-0">
      <aside className="w-64 shrink-0 card p-0 flex flex-col overflow-hidden">
        <TreeViewer
          data={nodes} // 练习库树由 api（/simulator-categories）拉取后传入
          selectedId={selectedNode?.id}
          onSelect={handleSelect}
          contextMenu={canManage}
          // 置灰规则（后端强校验兜底）：
          //   年份顶层：不可新建子级（固定 12 个月）；可新建同级（新建年份）/重命名/复制/移动/删除
          //   月份目录：不可新建同级（年份下固定 12 个月）；可新建子级（练习）及其余操作
          //   练习 EXERCISE：叶子，不可新建子级，其余可用
          permissions={(node, action) => {
            // 先按动作校验权限：新建/复制=create，删除=delete，其余（重命名/上移/下移）=update
            if (action === 'createChild' || action === 'createSibling' || action === 'copy') {
              if (!canCreate) return false;
            } else if (action === 'delete') {
              if (!canDelete) return false;
            } else if (!canUpdate) {
              return false;
            }
            const d = node.data || {};
            if (d.node_type === 'EXERCISE') return action !== 'createChild';
            if (!d.parent_id) return action !== 'createChild'; // 年份顶层
            return action !== 'createSibling'; // 月份目录
          }}
          // TreeViewer 的回调统一抛节点对象，这里取 id 调 store 方法
          onCreateChild={(node, name) =>
            // 月份下新建 = 练习（EXERCISE）；其他目录下新建 = 目录（FOLDER）
            createChild(node.id, name, node.data?.node_type === 'FOLDER' && node.data?.parent_id ? 'EXERCISE' : 'FOLDER')
          }
          onCreateSibling={(node, name) => createSibling(node.id, name)}
          onMove={(node, dir) => move(node.id, dir)}
          onRename={(node, name) => rename(node.id, name)}
          onCopy={(node) => duplicate(node.id)}
          onDelete={(node) => remove(node.id)}
        />
      </aside>
      <section className="flex-1 min-w-0 card overflow-y-auto">
        {isExercise ? (
          // 选中练习：直接展示编辑器的练习说明（有 data 回填，无 data 空白且练习编号填节点名）
          // key 换节点时重置编辑器
          <ExerciseEditor
            key={selectedNode.id}
            node={selectedNode.data}
            nodeName={selectedNode.label || selectedNode.data?.name}
            readOnly={!canUpdate}
          />
        ) : isFolder ? (
          // 选中目录节点（年份/月份）：浅灰文字统计该目录内目录数 / 练习数
          <PreviewNodeContent
            node={selectedNode}
            onCreateExercise={canCreate ? handleCreateExercise : undefined}
          />
        ) : (
          // 未选中任何节点：右侧留空
          null
        )}
      </section>
    </div>
  );
}
