// src/pages/train-simulator/SimulatorPlan/PlanCalendar.jsx - 培训计划月历
// 复用自研 Calendar 组件（full 月视图）：
//   每个培训任务（simulator-plan 一条 = 一份练习安排）渲染一个 chip（label = 练习名）
//   点击日期数字 / 格子空白区 → onCreateTask('YYYY-MM-DD')：弹出「新建培训任务」空白安排
//   点击具体任务 chip → onTaskClick(plan)：展示并编辑该条已保存任务
import { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import Calendar from '../../../components/Calendar';

export default function PlanCalendar({ plans, onCreateTask, onTaskClick, className = '' }) {
  const [month, setMonth] = useState(dayjs().startOf('month'));
  const [selected, setSelected] = useState(null);

  // 每个已保存计划（后端 simulator-plan）→ 一个日历任务 chip，点击即展示该任务
  const events = useMemo(
    () =>
      (plans || [])
        .filter((p) => p.start_date)
        .map((p) => {
          const teachers = (p.teacherNames || []).join('、') || '未安排';
          const students = (p.studentNames || []).join('、') || '未安排';
          return {
            date: p.start_date,
            label: p.exercise_name || '培训计划',
            title: `${p.start_date} · 练习：${p.exercise_name || '—'} · 教员：${teachers} · 学员：${students}`,
            // chip 自身拦截点击（stopPropagation），必须显式把点击转回任务回调
            onClick: () => {
              setSelected(dayjs(p.start_date));
              onTaskClick && onTaskClick(p);
            },
          };
        }),
    [plans, onTaskClick]
  );

  // 日期数字 / 格子空白区点击 → 新建培训任务（空草稿）
  const handleCreate = (d) => {
    setSelected(d);
    onCreateTask && onCreateTask(d.format('YYYY-MM-DD'));
  };

  return (
    <Calendar
      mode="full"
      month={month}
      onMonthChange={setMonth}
      selected={selected}
      onSelect={handleCreate}
      onDateTitleClick={handleCreate}
      events={events}
      className={'w-full ' + className}
    />
  );
}
