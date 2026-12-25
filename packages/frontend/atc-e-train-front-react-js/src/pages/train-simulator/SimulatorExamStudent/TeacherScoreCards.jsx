// src/pages/train-simulator/SimulatorExamStudent/TeacherScoreCards.jsx - 考核项目概览
//   头部：{年}年{月} · 学员/带教教员（练习标题、参训次数 Tab、状态徽标在外层 Tab 条，见 index.jsx）
//   概览行：各大项「名称 + N项」横向排列，点击切换（选中蓝色高亮，一票否决组红名）
//   明细面板（红圈）：选中大项的各项明细 —— 「no. 内容」+ 右侧「得分 / 满分 分」
//     （已评分红色、未评分灰色 —；教员的评分内容就展示在这里）
// editable=true 时得分格变为可输入（教员批改用，学员页不传保持只读）
import { useState } from 'react';
import tableDef from '../SimulatorExamTeacher/scoring.json';
import { isScored } from '../SimulatorExamTeacher/ScoreTable';

export default function TeacherScoreCards({ record, editable = false, onScoresChange, className = '' }) {
  const scores = record.scores || {};
  const [activeGroup, setActiveGroup] = useState(tableDef.groups[0].name);

  const groups = tableDef.groups;
  const group = groups.find((g) => g.name === activeGroup) || groups[0];
  const allItems = groups.flatMap((g) => g.items); // 总考核项数（头部「N 项考核内容」用）

  // date 'YYYY-MM-DD' → 「2026 年 11 月」
  const [y, m] = record.date.split('-');

  return (
    <section className={'card p-0 flex flex-col overflow-hidden min-h-0 ' + className}>
      {/* 头部：学员/教员（练习标题、参训次数 Tab、状态徽标已上移到外层 Tab 条，见 index.jsx） */}
      <div className="shrink-0 px-5 pt-4 pb-3 border-b border-gray-100">
        <p className="text-xs text-gray-400">
          {y} 年 {Number(m)} 月 · 学员：{record.student || '—'}
          {record.instructor ? ` · 带教教员：${record.instructor}` : ''}
        </p>
      </div>

      {/* 考核项目概览：大项点击切换 */}
      <div className="shrink-0 px-5 pt-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-semibold text-gray-700">考核项目概览</span>
          <span className="text-xs text-gray-400">{allItems.length} 项考核内容</span>
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-1.5">
          {groups.map((g) => {
            const active = g.name === group.name;
            return (
              <button key={g.name} onClick={() => setActiveGroup(g.name)} className="text-left">
                <div
                  className={
                    'text-sm ' +
                    (g.veto
                      ? 'text-red-500 font-semibold'
                      : active
                        ? 'text-blue-600 font-semibold'
                        : 'text-gray-600 font-medium hover:text-gray-800')
                  }
                >
                  {g.name}
                </div>
                <div
                  className={
                    'text-xs mt-0.5 ' + (active ? 'text-blue-400' : 'text-gray-400')
                  }
                >
                  {g.items.length} 项
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 明细面板（红圈）：选中大项的各项 + 得分/满分 */}
      <div className="flex-1 min-h-0 px-5 pb-4 pt-2.5">
        <div className="h-full min-h-0 rounded-lg bg-gray-50 border border-gray-100 px-4 py-1 overflow-y-auto">
          <div
            className={
              'text-sm font-semibold py-2 ' + (group.veto ? 'text-red-500' : 'text-gray-700')
            }
          >
            {group.name}
          </div>
          <ul className="divide-y divide-gray-200/70">
            {group.items.map((it) => {
              const scored = isScored(scores[it.no]);
              return (
                <li key={it.no} className="flex items-center gap-3 py-2.5">
                  <span className="flex-1 min-w-0 text-sm text-gray-600 leading-6">
                    <span className="text-gray-400 mr-1.5">{it.no}.</span>
                    {it.text}
                  </span>
                  {/* 满分徽标（否决项红色） */}
                  <span
                    className={
                      'shrink-0 text-[11px] px-1.5 py-0.5 rounded ' +
                      (group.veto ? 'text-red-400 bg-red-50' : 'text-gray-400 bg-gray-100')
                    }
                  >
                    {it.score}分
                  </span>
                  {/* 得分：editable 时为输入框（教员批改），否则只读「得分 / 满分 分」 */}
                  {editable ? (
                    <input
                      type="number"
                      min={0}
                      max={it.score}
                      value={scores[it.no] ?? ''}
                      onChange={(e) => onScoresChange && onScoresChange(it.no, e.target.value)}
                      placeholder="—"
                      className={
                        'shrink-0 w-16 h-8 px-2 text-sm text-center rounded-md border outline-none transition-colors ' +
                        (group.veto
                          ? 'border-red-200 focus:border-red-400 focus:bg-red-50/40'
                          : 'border-gray-200 focus:border-blue-400 focus:bg-blue-50/50')
                      }
                    />
                  ) : (
                    <span
                      className={
                        'shrink-0 text-sm font-medium tabular-nums ' +
                        (scored ? 'text-red-500' : 'text-gray-300')
                      }
                    >
                      {scored ? scores[it.no] : '—'} / {it.score} 分
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
