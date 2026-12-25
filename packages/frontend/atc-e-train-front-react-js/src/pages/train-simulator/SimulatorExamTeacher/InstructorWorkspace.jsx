// src/pages/train-simulator/SimulatorExamTeacher/InstructorWorkspace.jsx - 带培批改编排（教员视角）
// 布局对照受训页（SimulatorExamStudent/index.jsx 的 Tabs Content）：
//   上卡 = 考核项目概览（TeacherScoreCards，editable=true 得分可直接输入）
//   下卡 = 培训评价与反馈 —— 没有学员自我评价：左 = 教员评价（可编辑）∥ 右 = 教员签名（可编辑）
// 状态集中在这里（scores/recordText/signatures），800ms 防抖 PUT /api/simulator-instructor/evaluation
// 落库 instructor_evaluation；全部项已评分 → 后端把 status 推进到 COMPLETED（学员侧自评解锁）
import { useEffect, useMemo, useRef, useState } from 'react';
import { PenLine, PenTool } from 'lucide-react';
import tableDef from './scoring.json';
import { isScored } from './ScoreTable';
import { simulatorInstructorApi } from '../../../api';
import TeacherScoreCards from '../SimulatorExamStudent/TeacherScoreCards';

export default function InstructorWorkspace({ record, onSaved, className = '' }) {
  const [scores, setScores] = useState(record.scores || {});
  const [recordText, setRecordText] = useState(record.recordText || '');
  const [signatures, setSignatures] = useState(record.signatures || {});
  const [saveState, setSaveState] = useState({ status: 'on' }); // on/saving/saved/error
  const dirty = useRef(false); // 是否有用户改动（首次挂载不触发自动保存）

  const groups = tableDef.groups;
  const allItems = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const scoredCount = allItems.filter((it) => isScored(scores[it.no])).length;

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

  const setScore = (no, v) => {
    dirty.current = true;
    setScores((s) => ({ ...s, [no]: v }));
  };

  // 评价状态：全部项已评分 → 评分完成；否则已评分 N/总数
  const statusText = scoredCount >= allItems.length ? '评分完成' : `已评分 ${scoredCount}/${allItems.length}`;

  return (
    <>
      {/* 上卡：考核项目概览（得分可编辑） */}
      <TeacherScoreCards
        record={record}
        editable
        onScoresChange={setScore}
        className={className}
      />

      {/* 下卡：培训评价与反馈 —— 教员评价（可编辑）∥ 教员签名（可编辑） */}
      <section className="card p-0 flex flex-col overflow-hidden min-h-0">
        {/* 区块头：标题 + 核心区域徽标 + 副标题 + 评分进度 */}
        <div className="shrink-0 px-5 pt-4 pb-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-gray-800">培训评价与反馈</h3>
            <span className="text-[11px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-500">核心区域</span>
          </div>
          <p className="text-xs text-gray-400 mt-0.5">
            教员评价 · 教员签名
            <span className="ml-2 text-gray-300">|</span>
            <span className="ml-2 text-amber-500">{statusText}</span>
          </p>
        </div>

        {/* 两列并排：教员评价（可编辑）∥ 教员签名（可编辑） */}
        <div className="flex-1 min-h-0 grid grid-cols-2 gap-3 px-4 pb-2 pt-1">
          {/* 教员评价：培训/考核情况记录 */}
          <div className="rounded-lg border border-gray-200 flex flex-col min-h-0 overflow-hidden">
            <div className="shrink-0 px-3 pt-2.5 pb-1 flex items-center gap-1.5 text-sm font-medium text-gray-700">
              <PenLine size={14} className="text-gray-400" />
              教员评价
            </div>
            <div className="flex-1 min-h-0 px-3 pb-2">
              <textarea
                value={recordText}
                onChange={(e) => {
                  dirty.current = true;
                  setRecordText(e.target.value);
                }}
                placeholder="培训/考核情况记录、评语……"
                className="w-full h-full text-sm px-3 py-2 rounded-md border border-gray-200 outline-none focus:border-blue-400 focus:bg-blue-50/30 resize-none leading-6 transition-colors"
              />
            </div>
            <div className="shrink-0 px-3 pb-2 text-[11px] text-gray-300">
              {tableDef.recordLabel}
            </div>
          </div>

          {/* 教员签名：考官签名 / 教员签名 */}
          <div className="rounded-lg border border-gray-200 flex flex-col min-h-0 overflow-hidden">
            <div className="shrink-0 px-3 pt-2.5 pb-1 flex items-center gap-1.5 text-sm font-medium text-gray-700">
              <PenTool size={14} className="text-gray-400" />
              教员签名
            </div>
            <div className="flex-1 min-h-0 px-3 pb-2 flex flex-col justify-center gap-4">
              {tableDef.signatures.map((s) => (
                <div key={s} className="flex items-center gap-2">
                  <span className="text-xs text-gray-400 shrink-0 w-20">{s}</span>
                  <input
                    type="text"
                    value={signatures[s] || ''}
                    onChange={(e) => {
                      dirty.current = true;
                      setSignatures((sg) => ({ ...sg, [s]: e.target.value }));
                    }}
                    placeholder="签名"
                    className="flex-1 h-9 text-sm px-3 rounded-md border border-gray-200 outline-none focus:border-blue-400 focus:bg-blue-50/50 transition-colors"
                  />
                </div>
              ))}
            </div>
            <div className="shrink-0 px-3 pb-2 text-[11px] text-gray-300">
              {tableDef.signatures.join(' · ')}
            </div>
          </div>
        </div>

        {/* 底栏：自动保存状态（对照学员页底栏位置） */}
        <div className="shrink-0 px-4 pb-2 text-right">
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
      </section>
    </>
  );
}
