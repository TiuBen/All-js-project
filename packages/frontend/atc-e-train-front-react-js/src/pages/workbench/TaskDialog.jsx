// src/pages/workbench/TaskDialog.jsx - 当日任务弹窗
// 点击日历格子里的日期数字弹出：用文字列出当天全部任务（格子里任务列表可滚动预览，
// 这里看全量并可直接跳转），点击某条任务跳转到对应页面；内容高度自适应、超出滚动
import { useEffect } from "react";
import dayjs from "dayjs";

export default function TaskDialog({ date, events = [], onClose }) {
    // 当天的任务（events 来自 WorkbenchPage，已带 label/title/onClick）
    const dayEvents = date
        ? events.filter((ev) => dayjs(ev.date).format("YYYY-MM-DD") === date.format("YYYY-MM-DD"))
        : [];

    // 按 Esc 关闭
    useEffect(() => {
        if (!date) return undefined;
        const onKey = (e) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [date, onClose]);

    if (!date) return null;

    return (
        <>
            {/* 透明遮罩：点击任意处关闭 */}
            <div className="fixed inset-0 z-40 bg-black/20" onClick={onClose} />
            <div className="fixed z-50 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-80 bg-white rounded-lg border border-gray-100 shadow-lg overflow-hidden">
                {/* 标题：日期 + 任务数 */}
                <div className="px-4 pt-3 pb-2 flex items-center justify-between border-b border-gray-50">
                    <span className="text-sm font-semibold text-gray-800">
                        {date.year()} 年 {date.month() + 1} 月 {date.date()} 日
                    </span>
                    <span className="text-xs text-gray-400">{dayEvents.length} 项任务</span>
                </div>

                {/* 任务列表：文字行，高度自适应、超出滚动；点击跳对应页面 */}
                <div className="max-h-[50vh] overflow-y-auto py-1">
                    {dayEvents.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-gray-300">当天没有任务</div>
                    ) : (
                        dayEvents.map((ev, i) => (
                            <div
                                key={i}
                                onClick={() => {
                                    ev.onClick && ev.onClick(ev); // 跳转到任务对应页面
                                    onClose();
                                }}
                                title={ev.title || ev.label}
                                className="px-4 py-2 text-sm leading-5 text-gray-600 hover:bg-blue-50/50 hover:text-primary cursor-pointer transition-colors break-words"
                            >
                                {ev.label}
                            </div>
                        ))
                    )}
                </div>

                {/* 底栏：关闭 */}
                <div className="px-4 py-2 border-t border-gray-50 flex justify-end">
                    <button
                        onClick={onClose}
                        className="text-xs text-gray-500 px-2.5 py-1 rounded hover:text-primary hover:bg-gray-50 transition-colors"
                    >
                        关闭
                    </button>
                </div>
            </div>
        </>
    );
}
