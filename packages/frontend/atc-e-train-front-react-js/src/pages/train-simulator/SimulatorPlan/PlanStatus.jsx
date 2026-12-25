// src/pages/train-simulator/SimulatorPlan/PlanStatus.jsx - 培训计划数据统计（占位）
// 简单统计卡：从 plans（后端 simulator-plan 列表）实时算出
import { useMemo } from 'react';

const StatItem = ({ num, label }) => (
  <div className="py-3">
    <div className="text-2xl font-bold text-gray-800 leading-7">{num}</div>
    <div className="text-xs text-gray-400 mt-0.5">{label}</div>
  </div>
);

export default function PlanStatus({ plans = [], exercises = [], users = [], className = '' }) {
  const stats = useMemo(() => {
    const list = plans || [];
    return {
      exerciseCount: exercises.length, // 可安排练习数
      userCount: users.length, // 员工总数
      dayCount: new Set(list.map((p) => p.start_date).filter(Boolean)).size, // 已安排天数（有计划的日期去重）
      traineeCount: new Set(list.flatMap((p) => p.students || [])).size, // 已排参训人员（去重）
    };
  }, [plans, exercises, users]);

  return (
    <aside className={'card p-4 flex flex-col ' + className}>
      <div className="text-xs font-semibold text-gray-400 pb-2 border-b border-gray-100">
        数据统计
      </div>
      <div className="divide-y divide-gray-50">
        <StatItem num={stats.exerciseCount} label="可安排练习" />
        <StatItem num={stats.userCount} label="员工总数" />
        <StatItem num={stats.dayCount} label="已安排天数" />
        <StatItem num={stats.traineeCount} label="已排参训人员" />
      </div>
      <p className="mt-auto pt-3 text-[10px] text-gray-300 leading-4">
        点击左侧日历日期，在弹窗中勾选或拖拽完成排班
      </p>
    </aside>
  );
}
