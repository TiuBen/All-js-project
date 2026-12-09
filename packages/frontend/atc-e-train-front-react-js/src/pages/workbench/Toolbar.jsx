// src/pages/workbench/Toolbar.jsx - 工作台顶部工具条（模仿 Outlook 日历工具栏）
// 左：新任务入口；右：天 / 周 / 月 视图切换（图标用 lucide 示意：单列 / 多列 / 网格）
// 当前视图按钮带灰色描边高亮，对齐 Outlook 的选中样式
import { Plus, RectangleVertical, Columns3, Grid3x3 } from "lucide-react";

const VIEWS = [
    { key: "day", label: "天", Icon: RectangleVertical },
    { key: "week", label: "周", Icon: Columns3 },
    { key: "month", label: "月", Icon: Grid3x3 },
];

export default function Toolbar({ view, onViewChange, onNewTask }) {
    return (
        <div className="flex items-center gap-3 shrink-0">
            {/* 新任务：打开新建任务弹窗（不预填日期，默认今天） */}
            <button
                onClick={onNewTask}
                className="h-8 px-3 rounded bg-primary text-white text-sm flex items-center gap-1.5 hover:opacity-90 transition-opacity"
            >
                <Plus size={14} />
                新任务
            </button>

            {/* 天 / 周 / 月 视图切换 */}
            <div className="flex items-center gap-0.5">
                {VIEWS.map((v) => (
                    <button
                        key={v.key}
                        onClick={() => onViewChange(v.key)}
                        className={
                            "h-8 px-2.5 rounded text-sm flex items-center gap-1.5 transition-colors " +
                            (view === v.key
                                ? "border border-gray-300 bg-gray-50 text-gray-800 font-medium"
                                : "border border-transparent text-gray-500 hover:bg-gray-50 hover:text-gray-700")
                        }
                        title={v.label + "视图"}
                    >
                        <v.Icon size={15} />
                        {v.label}
                    </button>
                ))}
            </div>
        </div>
    );
}
