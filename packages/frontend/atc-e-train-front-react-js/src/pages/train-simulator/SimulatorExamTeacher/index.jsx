// src/pages/train-simulator/SimulatorExamTeacher/index.jsx - 带培记录（教员视角）
// 左树固定「按时间」：年 → 月 → 培训（叶子是培训条目，不是用户名字），
//   只显示当前登录教员（instructor='CURRENT' 的 mock 记录）参与的培训
// 右侧：点选培训叶子 → 该次培训的评语打分（ScoreTable：深色统计头 + 分类导航 + 得分制评分列表）
import { useEffect, useMemo, useState } from 'react';
import TreeViewer from '../../../components/TreeViewer';
import useUserStore from '../../../store/userStore';
import { buildRecordTree } from '../../../store/trainTree';
import { MOCK_TRAIN_RECORDS } from '../../../store/trainSimulatorStore';
import ScoreTable from './ScoreTable';

export default function SimulatorExamTeacher() {
  const [selected, setSelected] = useState(null); // 选中的培训叶子节点（含 data 原始记录）

  // 当前登录用户（模拟登录，默认第一个教员；auth 接入后替换）
  useEffect(() => {
    useUserStore
      .getState()
      .loadUsers()
      .then(() => useUserStore.getState().ensureCurrentUser())
      .catch(() => {});
  }, []);

  // 教员视角：我（当前登录教员）带培的培训记录 → 年/月/培训树
  const nodes = useMemo(
    () => buildRecordTree(MOCK_TRAIN_RECORDS.filter((r) => r.instructor === 'CURRENT')),
    []
  );

  return (
    <div className="flex gap-2 h-full min-h-0">
      <aside className="w-64 shrink-0 card p-0 flex flex-col overflow-hidden">
        <TreeViewer
          nodes={nodes}
          selectedId={selected?.id}
          onSelect={setSelected}
          className="flex-1"
        />
      </aside>

      {selected?.data ? (
        <ScoreTable record={selected.data} className="flex-1 min-w-0" key={selected.id} />
      ) : (
        <section className="flex-1 min-w-0 card flex items-center justify-center">
          <span className="text-base font-medium text-gray-300">
            在左侧选择一次培训，进行评分批改
          </span>
        </section>
      )}
    </div>
  );
}
