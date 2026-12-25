// src/pages/train-simulator/SimulatorExamStudent/StudentFeedback.jsx - 学员自我评价（核心区域·左卡）
// 按 效果.md：大尺寸多行文本框撑满、自动保存草稿（800ms 防抖）、显示最后编辑时间
// 内容存本地 state（初始值取 record.feedback，接口化后从后端来），后续接 trainee_evaluations 表
import { useEffect, useRef, useState } from 'react';
import { UserRound } from 'lucide-react';

export default function StudentFeedback({ record, disabled = false, className = '' }) {
  const [text, setText] = useState(record.feedback || '');
  const [lastEdited, setLastEdited] = useState(null); // 最后编辑时间（草稿自动保存后回填）
  const dirty = useRef(false); // 是否有用户改动（首次挂载不触发）

  // 改动后防抖自动保存草稿（接口待接入，先占位）
  useEffect(() => {
    if (disabled || !dirty.current) return undefined;
    const t = setTimeout(() => {
      // TODO: 接 trainee_evaluations 表后改为 PUT 草稿 { content, submittedAt }
      dirty.current = false;
      setLastEdited(new Date());
    }, 800);
    return () => clearTimeout(t);
  }, [text, disabled]);

  return (
    <section
      className={'rounded-lg border border-gray-200 flex flex-col min-h-0 overflow-hidden ' + className}
    >
      <div className="shrink-0 px-3 pt-2.5 pb-1 flex items-center gap-1.5 text-sm font-medium text-gray-700">
        <UserRound size={14} className="text-gray-400" />
        学员自我评价
      </div>
      <div className="flex-1 min-h-0 px-3 pb-2">
        <textarea
          value={text}
          disabled={disabled}
          onChange={(e) => {
            dirty.current = true;
            setText(e.target.value);
          }}
          placeholder={
            disabled ? '培训完成后开放填写……' : '本次培训中，我认为自己需要总结和改进的方面……'
          }
          className={
            'w-full h-full text-sm px-3 py-2 rounded-md border outline-none resize-none leading-6 transition-colors ' +
            (disabled
              ? 'bg-gray-50 border-gray-100 text-gray-300 cursor-not-allowed' // 不可用：灰底灰字
              : 'border-gray-200 focus:border-blue-400 focus:bg-blue-50/30')
          }
        />
      </div>
      <div className="shrink-0 px-3 pb-2 text-[11px] text-gray-300">
        {disabled
          ? '培训进行中 · 完成后可填写自我评价'
          : lastEdited
            ? `草稿已自动保存 · 最后编辑 ${lastEdited.toLocaleTimeString('zh-CN', { hour12: false })}`
            : '支持自动保存草稿'}
      </div>
    </section>
  );
}
