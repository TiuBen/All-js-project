// src/pages/workbench/TaskList.jsx - 工作台左栏「我的任务」卡片
// 当前登录用户四类任务的「未完成 / 总计」，每类一个颜色（色点 + 数字条）：
//   模拟机培训计划=蓝（我参与的所有计划）/ 模拟机教员=琥珀（我任教员的计划）
//   模拟机学员=紫（我任学员的计划）/ 理论考试=绿（我参与的考试）
// 数据来自 GET /api/users/task（userService.getUserTaskStats，Prisma 聚合）
import { useEffect, useState } from "react";
import { userApi } from "../../api";

// 四类任务的颜色与文案（顺序即展示顺序）
const ITEMS = [
    { key: "simulatorPlans", label: "模拟机培训计划", dot: "bg-blue-500", text: "text-blue-600" },
    { key: "simulatorInstructor", label: "模拟机教员", dot: "bg-amber-500", text: "text-amber-600" },
    { key: "simulatorTrainee", label: "模拟机学员", dot: "bg-violet-500", text: "text-violet-600" },
    { key: "theoryExam", label: "理论考试", dot: "bg-emerald-500", text: "text-emerald-600" },
];

export default function TaskList() {
    const [stats, setStats] = useState(null);

    useEffect(() => {
        userApi.taskStats()
            .then(setStats)
            .catch((e) => console.error("加载任务统计失败:", e.message)); // 静默，不打断工作台
    }, []);

    return (
        <div className="card p-3">
            <div className="text-sm font-medium text-gray-700 mb-2">我的任务</div>

            {!stats ? (
                // 统计未返回时的占位骨架
                ITEMS.map((it) => (
                    <div key={it.key} className="h-6 mb-1.5 last:mb-0 rounded bg-gray-50 animate-pulse" />
                ))
            ) : (
                <ul className="space-y-1.5">
                    {ITEMS.map((it) => {
                        const { undone, total } = stats[it.key] || { undone: 0, total: 0 };
                        return (
                            <li key={it.key} className="flex items-center justify-between text-sm">
                                <span className="flex items-center gap-2 text-gray-600">
                                    <span className={"w-2 h-2 rounded-full shrink-0 " + it.dot} />
                                    {it.label}
                                </span>
                                <span className={"tabular-nums font-medium " + (undone > 0 ? it.text : "text-gray-300")}>
                                    {undone}/{total}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
