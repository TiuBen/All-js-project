// src/pages/train-simulator/SimulatorExamStudent/index.jsx - 受训记录（学员视角）
// 左树固定「按时间」：年 → 月 → 培训（叶子是培训条目，不是用户名字），
//   只显示当前登录用户（student='CURRENT' 的 mock 记录）的受训条目
// 右侧按 效果.md 上下分区（grid 0.8fr / 1.2fr，评价区占大头）：
//   上：考核项目概览（TeacherScoreCards：大项点击切换，明细面板显示教员评分）
//   下：培训评价与反馈（核心区域）—— 学员自我评价(StudentFeedback) ∥ 教员评价(只读)
//       并排对照；学员只能查看教员评价，不能修改
import { useEffect, useMemo, useState } from 'react';
import { Eye } from 'lucide-react';
import TreeViewer from '../../../components/TreeViewer';
import useUserStore from '../../../store/userStore';
import { buildRecordTree } from '../../../store/trainTree';
import { MOCK_TRAIN_RECORDS } from '../../../store/trainSimulatorStore';
import StudentFeedback from './StudentFeedback';
import TeacherScoreCards from './TeacherScoreCards';

export default function SimulatorExamStudent() {
  const [selected, setSelected] = useState(null); // 选中的培训叶子节点（含 data 原始记录）

  // 当前登录用户（模拟登录，默认第一个教员；auth 接入后替换）
  useEffect(() => {
    useUserStore
      .getState()
      .loadUsers()
      .then(() => useUserStore.getState().ensureCurrentUser())
      .catch(() => {});
  }, []);

  // 学员视角：我（当前登录用户）受训的记录 → 年/月/培训树
  const nodes = useMemo(
    () => buildRecordTree(MOCK_TRAIN_RECORDS.filter((r) => r.student === 'CURRENT')),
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
        // 上下分区：考核概览 0.8fr / 评价反馈 1.2fr（评价是本页核心）
        <div
          className="flex-1 min-w-0 grid gap-2 min-h-0 grid-rows-[minmax(220px,0.8fr)_minmax(320px,1.2fr)]"
          key={selected.id}
        >
          <TeacherScoreCards record={selected.data} />
          <EvaluationWorkspace record={selected.data} />
        </div>
      ) : (
        <section className="flex-1 min-w-0 card flex items-center justify-center">
          <span className="text-base font-medium text-gray-300">
            在左侧选择一次培训，查看教员评分并填写自我评价
          </span>
        </section>
      )}
    </div>
  );
}

// 培训评价与反馈（核心区域）：学员自我评价 ∥ 教员评价 并排对照
// recordText = 教员在评分表里写的培训/考核情况记录，学员侧只读展示
function EvaluationWorkspace({ record }) {
  // 评价状态：双方评价完成 → 教员已完成；学员写了 → 等待教员评价；否则待学员填写
  const status = record.feedback
    ? record.recordText
      ? '教员已完成'
      : '等待教员评价'
    : '待学员填写';

  return (
    <section className="card p-0 flex flex-col overflow-hidden min-h-0">
      {/* 区块头：标题 + 核心区域徽标 + 副标题 + 评价状态 */}
      <div className="shrink-0 px-5 pt-4 pb-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-gray-800">培训评价与反馈</h3>
          <span className="text-[11px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-500">
            核心区域
          </span>
        </div>
        <p className="text-xs text-gray-400 mt-0.5">
          学员自我评价 · 教员评价 · 双向对照
          <span className="ml-2 text-gray-300">|</span>
          <span className="ml-2 text-amber-500">{status}</span>
        </p>
      </div>

      {/* 两列并排：学员自我评价（可编辑） ∥ 教员评价（只读） */}
      <div className="flex-1 min-h-0 grid grid-cols-2 gap-3 px-4 pb-4 pt-1">
        <StudentFeedback record={record} />
        {/* 教员评价：学员只读，不能修改 */}
        <div className="rounded-lg border border-gray-200 flex flex-col min-h-0 overflow-hidden">
          <div className="shrink-0 px-3 pt-2.5 pb-1 flex items-center gap-1.5 text-sm font-medium text-gray-700">
            <Eye size={14} className="text-gray-400" />
            教员评价
          </div>
          <div className="flex-1 min-h-0 px-3 pb-2">
            <p className="w-full h-full text-sm px-3 py-2 rounded-md bg-gray-50 text-gray-600 leading-6 overflow-y-auto whitespace-pre-wrap">
              {record.recordText || '等待教员填写评价……'}
            </p>
          </div>
          <div className="shrink-0 px-3 pb-2 text-[11px] text-gray-300">
            评价教员：{record.instructor}
            {record.recordText && record.evaluatedAt ? ` · ${record.evaluatedAt}` : ''}
          </div>
        </div>
      </div>
    </section>
  );
}
