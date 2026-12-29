// src/pages/train-simulator/SimulatorExamStudent/SimulatorTraineeTreeView.jsx - 受训树
// 数据源：GET /api/simulator-trainee/treeview（后端 simulatorTraineeService）
//   = simulator-exercise 练习库树（年份 → 月份 → 练习）
//     + 当前登录用户的 simulator-record 按 exercise_id 关联，练习节点携带 record：
//       { id, status(SimulatorRecordStatus), instructorId, instructorName,
//         availableTeachers: [{id,name}], planId, planDate } | null
// 展示规则：
//   练习无 record（该用户没做过）→ 节点置灰（muted），点击后右侧显示「未参与培训」
//   参训多次（records.length > 1）→ 行尾显示「N 次」，评价区按次数多 Tab 展示
//   有 record 且 status=PENDING（还没开始）→ 右侧出现选择教员下拉（index.jsx 编排）
// 刷新：refreshToken 变化时重新拉取；拉取后若选中节点仍存在，自动抛回最新节点数据
import { useEffect, useMemo, useState } from 'react';
import FileExplorer from '../../../components/FileExplorer';
import { simulatorTraineeApi } from '../../../api';

// 后端节点 → FileExplorer 节点：{ id, name, type: 'folder'|'file', children, disabled, meta, data }
// 同一练习参训多次（records.length > 1）时在行尾显示次数；没做过的练习节点置灰（disabled）
function convert(nodes) {
  return (nodes || []).map((n) => {
    const isFile = n.node_type === 'FILE';
    const children = n.children && n.children.length ? convert(n.children) : undefined;
    return {
      id: n.id,
      name: n.name,
      type: isFile ? 'file' : 'folder',
      ...(children ? { children } : {}),
      disabled: isFile && !n.record, // 没做过的练习置灰
      meta:
        isFile && n.records && n.records.length > 1
          ? `${n.records.length} 次`
          : undefined,
      data: n, // 原始节点（含 record / records）随 onSelect 抛回
    };
  });
}

// 在树里按 id 找节点（刷新后重抛最新数据用）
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

export default function SimulatorTraineeTreeView({ selectedId, onSelect, refreshToken = 0, className = '' }) {
  const [nodes, setNodes] = useState([]); // 后端原始树（非 FileExplorer 结构）

  // 拉取受训树：挂载 / refreshToken 变化（选完教员等操作后由父组件递增）
  useEffect(() => {
    let alive = true;
    simulatorTraineeApi
      .treeview()
      .then((tree) => {
        if (!alive) return;
        setNodes(tree);
        // 刷新后选中节点还在 → 用最新数据回调（父组件里 record 状态保持新鲜）
        if (selectedId != null) {
          const fresh = findNode(tree, selectedId);
          if (fresh) onSelect && onSelect(fresh);
        }
      })
      .catch(() => {}); // 拉取失败左树为空，不打断页面
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshToken]);

  const handleSelect = (tvNode) => {
    // FileExplorer 节点的 data = 后端原始节点
    onSelect && onSelect(tvNode.data || tvNode);
  };

  // convert 结果按 nodes 记忆：否则每次渲染都生成新数组，FileExplorer 会因
  // data 引用变化把展开状态重置（表现为一点节点整棵树缩回去）
  const tree = useMemo(() => convert(nodes), [nodes]);

  return (
    <FileExplorer
      data={tree}
      selectedId={selectedId}
      onSelect={handleSelect}
      contextMenu={false}
      treeOnly
      showTreeHeader={false}
      className={`!border-0 !rounded-none ${className}`}
    />
  );
}
