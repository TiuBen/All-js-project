// src/pages/train-theory/TheoryExamStudent/index.jsx - 在线考试：左树 + 右内容（待实现）
// 分组模式（按时间/按姓名）用页面 useState 管理，传给 TreePane 后重建树展示
import { useState } from 'react';
import TreePane from '../../../components/TreePane';
import useTrainTheoryStore, { buildTree, TREE_MODES } from '../../../store/trainTheoryStore';

export default function TheoryExamStudent() {
  const [mode, setMode] = useState('ym-user');

  return (
    <div className="flex gap-2 h-full min-h-0">
      <TreePane
        store={useTrainTheoryStore}
        buildTree={buildTree}
        modes={TREE_MODES}
        mode={mode}
        onModeChange={setMode}
      />
      <section className="flex-1 min-w-0 card flex items-center justify-center">
        <span className="text-base font-medium text-gray-300">在线考试</span>
      </section>
    </div>
  );
}
