// src/pages/train-simulator/SimulatorExamTeacher/ScoreTable.jsx - 带培评语打分（教员批改）
// 布局按 效果.jpg（评分项目占满整个可用宽度）：
//   顶部紧凑头部：标题「培训考核评分」+ 绿点状态（考核中/已完成）
//     + 统计内联（考核项目总数 / 已评分 x/总数 / 当前得分合计）
//   左侧考核分类导航：分组名 + 「序号范围 · N项」，点选切换，一票否决组红色
//   右侧当前分组的评分列表：每行 = 考核内容 + 满分徽标 + 得分输入框（得分制，
//     填 0~满分，未评为「—」）
//   底部：考核记录 / 考官签名 / 教员签名 点击展开输入 + 右侧自动保存状态
// 数据存本地 state（scores/recordText/signatures），改动后 800ms 防抖自动保存，
// PUT /api/simulator-instructor/evaluation 落库到 simulator-record.instructor_evaluation
// （全部项已评分 → 后端把 status 推进到 COMPLETED，学员侧自评随之解锁）
// 学员视角的只读展示见 SimulatorExamStudent/TeacherScoreCards.jsx（横向卡片条）
import { useEffect, useMemo, useRef, useState } from 'react';
import tableDef from './scoring.json';
import { simulatorInstructorApi } from '../../../api';

// 一项是否已评分：填了数字就算（0 也是有效得分）
export const isScored = (v) => v !== '' && v !== undefined && v !== null && !Number.isNaN(Number(v));

export default function ScoreTable({ record, onSaved, className = '' }) {
  // 得分制：{ [项编号]: 得分 }；初始取记录里已存的（接口化后从后端来）
  const [scores, setScores] = useState(record.scores || {});
  const [recordText, setRecordText] = useState(record.recordText || '');
  const [signatures, setSignatures] = useState(record.signatures || {});
  const [activeGroup, setActiveGroup] = useState(tableDef.groups[0].name);
  const [openSection, setOpenSection] = useState(null); // 底部展开区：record | signatures | null
  const [saveState, setSaveState] = useState({ status: 'on' }); // on=自动保存已开启/saving/saved
  const dirty = useRef(false); // 是否有用户改动（首次挂载不触发自动保存）

  const groups = tableDef.groups;
  const group = groups.find((g) => g.name === activeGroup) || groups[0];

  // 统计：总数 / 已评分数 / 得分合计（头部统计共用）
  const allItems = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const scoredCount = allItems.filter((it) => isScored(scores[it.no])).length;
  const totalScore = allItems.reduce((s, it) => s + (Number(scores[it.no]) || 0), 0);

  // 改动后防抖自动保存：PUT /api/simulator-instructor/evaluation（instructor_evaluation 落库）
  useEffect(() => {
    if (!dirty.current) return undefined;
    setSaveState({ status: 'saving' });
    const t = setTimeout(() => {
      simulatorInstructorApi
        .saveEvaluation(record.id, {
          scores,
          recordText,
          signatures,
          allScored: scoredCount >= allItems.length, // 全部项已评分 → 后端推进到 COMPLETED
        })
        .then(() => {
          dirty.current = false;
          setSaveState({ status: 'saved', at: new Date() });
          onSaved && onSaved(); // 通知父组件刷新树（状态/评分回读）
        })
        .catch((err) => {
          dirty.current = false; // 失败后下次改动可重试
          setSaveState({ status: 'error', message: err.message || '未知错误' });
        });
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scores, recordText, signatures]);

  const markDirty = () => {
    dirty.current = true;
  };

  const setScore = (no, v) => {
    markDirty();
    setScores((s) => ({ ...s, [no]: v }));
  };

  return (
    <section className={'card p-0 flex flex-col overflow-hidden ' + className}>
      {/* ===== 顶部：紧凑头部（统计内联，不占额外高度） ===== */}
      <div className="shrink-0 px-5 py-3 border-b border-gray-100 flex items-center justify-between">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-gray-800">
            培训考核评分
            <span
              className={
                'ml-2 text-xs font-normal align-middle ' +
                (scoredCount >= allItems.length ? 'text-emerald-500' : 'text-emerald-400/80')
              }
            >
              ● {scoredCount >= allItems.length ? '已完成' : '考核中'}
            </span>
          </h3>
          <p className="text-xs text-gray-400 mt-0.5 truncate">
            {record.exercise} · {record.date} · 受训学员：{record.student}
          </p>
        </div>
        {/* 三项统计内联展示 */}
        <div className="shrink-0 flex items-center gap-4 text-sm">
          {[
            { label: '考核项目', value: allItems.length },
            { label: '已评分', value: `${scoredCount}/${allItems.length}` },
            { label: '当前得分', value: totalScore, highlight: true },
          ].map((c) => (
            <span key={c.label} className="text-gray-400">
              {c.label}{' '}
              <span
                className={
                  'font-semibold ' +
                  (c.highlight
                    ? totalScore > 0
                      ? 'text-emerald-600'
                      : 'text-gray-600'
                    : 'text-gray-700')
                }
              >
                {c.value}
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* ===== 中部：左分类导航 + 右评分列表 ===== */}
      <div className="flex-1 min-h-0 flex">
        {/* 左：考核分类 */}
        <nav className="w-52 shrink-0 border-r border-gray-100 overflow-y-auto p-3">
          <div className="text-xs text-gray-400 px-2 mb-2">考核分类</div>
          <ul className="space-y-1">
            {groups.map((g) => {
              const from = g.items[0].no;
              const to = g.items[g.items.length - 1].no;
              const active = g.name === group.name;
              return (
                <li key={g.name}>
                  <button
                    onClick={() => setActiveGroup(g.name)}
                    className={
                      'w-full text-left px-3 py-2 rounded-md transition-colors ' +
                      (active ? 'bg-blue-50' : 'hover:bg-gray-50')
                    }
                  >
                    <div
                      className={
                        'text-sm font-medium ' +
                        (g.veto
                          ? 'text-red-500'
                          : active
                            ? 'text-slate-800'
                            : 'text-gray-700')
                      }
                    >
                      {g.name}
                    </div>
                    <div
                      className={
                        'text-[11px] mt-0.5 ' + (active ? 'text-blue-400' : 'text-gray-400')
                      }
                    >
                      {from === to ? from : `${from}-${to}`} · {g.items.length}项
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* 右：当前分组评分列表（占满剩余宽度） */}
        <div className="flex-1 min-w-0 overflow-y-auto">
          <div className="px-5 pt-4 pb-1">
            <h4
              className={
                'text-lg font-semibold ' + (group.veto ? 'text-red-500' : 'text-slate-800')
              }
            >
              {group.name}
            </h4>
            <p className="text-xs text-gray-400 mt-0.5">
              第 {group.items[0].no}-{group.items[group.items.length - 1].no} 项 · 共{' '}
              {group.items.length} 项
            </p>
          </div>
          <ul className="px-5 pb-4 divide-y divide-gray-100">
            {group.items.map((it) => (
              <li key={it.no} className="flex items-center gap-3 py-3">
                {/* 考核内容：占满剩余宽度 */}
                <div className="flex-1 min-w-0 text-sm text-gray-700 leading-6">
                  <span className="text-gray-400 mr-1.5">{it.no}.</span>
                  {it.text}
                </div>
                {/* 满分徽标（否决项红色） */}
                <span
                  className={
                    'shrink-0 text-[11px] px-1.5 py-0.5 rounded ' +
                    (group.veto ? 'text-red-400 bg-red-50' : 'text-gray-400 bg-gray-100')
                  }
                >
                  {it.score}分
                </span>
                {/* 得分输入：0~满分，未评为「—」 */}
                <input
                  type="number"
                  min={0}
                  max={it.score}
                  value={scores[it.no] ?? ''}
                  onChange={(e) => setScore(it.no, e.target.value)}
                  placeholder="—"
                  className={
                    'shrink-0 w-16 h-8 px-2 text-sm text-center rounded-md border outline-none transition-colors ' +
                    (group.veto
                      ? 'border-red-200 focus:border-red-400 focus:bg-red-50/40'
                      : 'border-gray-200 focus:border-blue-400 focus:bg-blue-50/50')
                  }
                />
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* ===== 底部：考核记录/签名 可展开 + 自动保存状态 ===== */}
      <div className="shrink-0 border-t border-gray-100">
        {(openSection === 'record' || openSection === 'signatures') && (
          <div className="px-5 py-3 border-b border-gray-100 space-y-3">
            {openSection === 'record' && (
              <div>
                <div className="text-xs text-gray-400 mb-1">{tableDef.recordLabel}</div>
                <textarea
                  rows={3}
                  value={recordText}
                  onChange={(e) => {
                    markDirty();
                    setRecordText(e.target.value);
                  }}
                  className="w-full text-sm px-2.5 py-1.5 rounded-md border border-gray-200 outline-none focus:border-blue-400 focus:bg-blue-50/30 resize-y transition-colors"
                />
              </div>
            )}
            {openSection === 'signatures' && (
              <div className="flex gap-6">
                {tableDef.signatures.map((s) => (
                  <div key={s} className="flex items-center gap-2 flex-1">
                    <span className="text-xs text-gray-400 shrink-0">{s}：</span>
                    <input
                      type="text"
                      value={signatures[s] || ''}
                      onChange={(e) => {
                        markDirty();
                        setSignatures((sg) => ({ ...sg, [s]: e.target.value }));
                      }}
                      className="flex-1 text-sm px-2 py-1 rounded-md border border-gray-200 outline-none focus:border-blue-400 focus:bg-blue-50/50 transition-colors"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="px-5 py-2.5 flex items-center justify-between">
          {/* 左：两个可展开入口 */}
          <div className="flex items-center gap-1 text-xs">
            {[
              { key: 'record', label: '考核记录' },
              { key: 'signatures', label: tableDef.signatures.join(' · ') },
            ].map((s) => (
              <button
                key={s.key}
                onClick={() => setOpenSection(openSection === s.key ? null : s.key)}
                className={
                  'px-2 py-1 rounded transition-colors ' +
                  (openSection === s.key
                    ? 'text-blue-500 bg-blue-50'
                    : 'text-gray-400 hover:text-gray-600 hover:bg-gray-50')
                }
              >
                {s.label}
              </button>
            ))}
          </div>
          {/* 右：自动保存状态 */}
          <span
            className={
              'text-xs ' +
              (saveState.status === 'error'
                ? 'text-red-500'
                : saveState.status === 'saved'
                  ? 'text-emerald-500'
                  : saveState.status === 'saving'
                    ? 'text-gray-400'
                    : 'text-emerald-500/70')
            }
          >
            {saveState.status === 'saving'
              ? '保存中…'
              : saveState.status === 'error'
                ? `保存失败：${saveState.message}（修改后自动重试）`
                : saveState.status === 'saved'
                  ? `已自动保存 ${saveState.at.toLocaleTimeString('zh-CN', { hour12: false })}`
                  : '自动保存已开启'}
          </span>
        </div>
      </div>
    </section>
  );
}
