// src/pages/train-simulator/SimulatorExamTeacher/SimulatorTeacherTreeView.jsx - 带培树（教员视角）
// 数据源：GET /api/simulator-instructor/treeview（后端 simulatorInstructorService）
//   = simulator-exercise 练习库树（年份 → 月份 → 练习）
//     + instructor_id 为当前登录教员的 simulator-record 按 exercise_id 关联，练习节点携带：
//       record:   最新一条带培记录 | null
//       records:  全部带培记录（倒序）——多名学员/多次带培，右侧 Tabs 逐条展示
// 展示规则：
//   练习无 record（没有分配给本人的带培）→ 节点置灰（muted），点击后右侧显示占位文案
//   records.length > 1 → 行尾显示「N 条」，Tabs = 每条记录（学员名 + 日期）
// 刷新：refreshToken 变化时重新拉取；拉取后若选中节点仍存在，自动抛回最新节点数据
import { useEffect, useMemo, useState } from 'react';
import FileExplorer from '../../../components/FileExplorer';
import { simulatorInstructorApi } from '../../../api';

// 后端节点 → FileExplorer 节点：{ id, name, type: 'folder'|'file', children, disabled, meta, data }
// 同一练习多条带培记录（不同学员/多次）时在行尾显示条数；没有带培记录的练习节点置灰（disabled）
function convert(nodes) {
  return (nodes || []).map((n) => {
    const isFile = n.node_type === 'FILE';
    const children = n.children && n.children.length ? convert(n.children) : undefined;
    return {
      id: n.id,
      name: n.name,
      type: isFile ? 'file' : 'folder',
      ...(children ? { children } : {}),
      disabled: isFile && !n.record, // 没有带培记录的练习置灰
      meta:
        isFile && n.records && n.records.length > 1
          ? `${n.records.length} 条`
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

export default function SimulatorTeacherTreeView({ selectedId, onSelect, refreshToken = 0, className = '' }) {
  const [nodes, setNodes] = useState([]); // 后端原始树（非 FileExplorer 结构）

  // 拉取带培树：挂载 / refreshToken 变化（保存评分后由父组件递增）
  useEffect(() => {
    let alive = true;
    simulatorInstructorApi
      .treeview()
      .then((tree) => {
        if (!alive) return;
        setNodes(tree);
        // 刷新后选中节点还在 → 用最新数据回调（父组件里评分/状态保持新鲜）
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

  // convert 结果按 nodes 记忆：否则每次渲染都生成新数组，FileExplorer 会因
  // data 引用变化把展开状态重置（表现为一点节点整棵树缩回去）
  const tree = useMemo(() => convert(nodes), [nodes]);

  const handleSelect = (tvNode) => {
    // FileExplorer 节点的 data = 后端原始节点
    onSelect && onSelect(tvNode.data || tvNode);
  };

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
