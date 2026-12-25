// src/pages/workbench/WorkbenchPage.jsx - 工作台：Outlook 式日历布局
// 页面外包 Calendar.Provider 注入独立 calendarStore：页面与两个 Calendar 共用月份/选中/视图；
// 顶部 Toolbar（天/周/月视图切换），左侧堆叠两个 mini-calendar，右侧 full-calendar 按 store.view 展示月/周/日视图；
// 月视图的日期格子内容通过 Calendar.CellContent 插槽自定义为 simulator-plan 计划卡片，
// 点击卡片打开该日期的 TaskDialog（与点日期数字同一弹窗）；旧任务系统（tasks/messages/dict）已下线
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useStore } from "zustand";
import Calendar from "../../components/Calendar";
import { createCalendarStore } from "../../components/Calendar/calendarStore";
import Toolbar from "./Toolbar";
import TaskList from "./TaskList";
import TaskDialog from "./TaskDialog";
import useSimulatorPlanStore from "../../store/simulatorPlanStore";

export default function Workbench() {
    const nav = useNavigate();
    // 页面级日历 store：用 useStore 直接订阅字段，再经 Calendar.Provider 注入给内部 Calendar
    const [calendarStore] = useState(() => createCalendarStore());
    const view = useStore(calendarStore, (s) => s.view);
    const viewMonth = useStore(calendarStore, (s) => s.viewMonth);
    const setView = useStore(calendarStore, (s) => s.setView);
    const setViewMonth = useStore(calendarStore, (s) => s.setViewMonth);

    // 培训计划（仅 simulator-plan，经 store 获取并与培训计划页共用；不含 simulator-record）
    const plans = useSimulatorPlanStore((s) => s.plans);
    const loadPlans = useSimulatorPlanStore((s) => s.loadPlans);
    const [taskDialogDate, setTaskDialogDate] = useState(null); // 点日期数字弹当日任务弹窗

    // 按查看月份拉计划：前后各扩一个月（覆盖 mini 日历的上一月与月视图跨月格子）
    useEffect(() => {
        const start = viewMonth.subtract(1, "month").startOf("month").format("YYYY-MM-DD");
        const end = viewMonth.add(1, "month").endOf("month").format("YYYY-MM-DD");
        loadPlans({ start, end }).catch((e) => console.error("加载培训计划失败:", e.message)); // 静默，不再 alert
    }, [viewMonth, loadPlans]);

    // 计划 → 当日任务弹窗用的事件列表
    // label 文案：AAA教员 BBB练习 CCC学员（悬停 title 仍显示日期与完整明细）
    const events = useMemo(
        () =>
            plans.map((p) => {
                const teachers = (p.teacherNames || []).join("、");
                const students = (p.studentNames || []).join("、");
                return {
                    date: p.start_date,
                    label: `${teachers}教员 ${p.exercise_name}练习 ${students}学员`,
                    title: `${p.start_date} · 练习：${p.exercise_name} · 教员：${teachers} · 学员：${students}`,
                    onClick: () => nav("/simulator/plan"),
                };
            }),
        [plans, nav]
    );

    // mini 日历堆叠：查看月的上一月 + 查看月（对齐 Outlook 左栏）
    const miniMonths = [viewMonth.subtract(1, "month"), viewMonth];

    return (
        <Calendar.Provider store={calendarStore}>
            <div className="flex flex-col gap-2 flex-1 border h-full min-h-0">
                {/* ---------- 顶部工具条：天/周/月视图切换 ---------- */}
                <div className="card px-3 py-2 shrink-0">
                    <Toolbar view={view} onViewChange={setView} />
                </div>

                <div className="flex gap-2 flex-1 min-h-0">
                    {/* ---------- 左栏：mini 日历堆叠 + 我的任务 ---------- */}
                    <aside className="w-52 shrink-0 flex flex-col gap-2 overflow-y-auto">
                        {miniMonths.map((m) => (
                            <div key={m.format("YYYY-MM")} className="card p-2">
                                {/* 上一月 mini 需要单独指定月份；选中日期与点选回写共用 store */}
                                <Calendar
                                    mode="mini"
                                    month={m}
                                    onMonthChange={setViewMonth}
                                    onSelect={(d) => setViewMonth(d.startOf("month"))}
                                    showGrid={false}
                                />
                            </div>
                        ))}
                        <TaskList />
                    </aside>

                    {/* ---------- 右侧：full 日历（月/周/日三视图；月份/选中/视图直接从 store 读） ---------- */}
                    <section className="flex-1 min-w-0 min-h-0 flex flex-col card overflow-hidden">
                        <Calendar
                            mode="full"
                            onDateTitleClick={setTaskDialogDate} // 点日期数字 → 当日任务弹窗
                            events={events}
                            showGrid={true}
                            className="flex-1"
                        >
                            {/* 覆盖默认 chip：按单元格日期过滤 simulator-plan，逐条展示练习卡片 */}
                            <Calendar.CellContent>
                                {(ctx, cell) => {
                                    const dateKey = cell.date.format("YYYY-MM-DD");
                                    const dayPlans = plans.filter((p) => p.start_date === dateKey);
                                    return (
                                        <div className="calendar__cell-content mt-1 flex-1 min-h-0 overflow-y-auto space-y-1 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-gray-200 [&::-webkit-scrollbar-thumb]:rounded-full">
                                            {dayPlans.map((plan) => (
                                                <div
                                                    key={plan.id}
                                                    onClick={(e) => {
                                                        e.stopPropagation(); // 点到计划卡片不触发布局格子的选中/新建
                                                        setTaskDialogDate(cell.date); // 打开该日期的 TaskDialog
                                                    }}
                                                    title={`${plan.start_date} · 练习：${plan.exercise_name} `}
                                                    className="rounded-sm px-1.5 py-1 bg-blue-50 border-l-2 border-blue-400 text-blue-700 hover:bg-blue-100 cursor-pointer transition-colors"
                                                >
                                                    <div className="truncate text-[11px] leading-4 font-medium">
                                                        {plan.exercise_name}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    );
                                }}
                            </Calendar.CellContent>
                        </Calendar>
                    </section>
                </div>

                {/* 当日任务弹窗：点日期数字或格子里的计划卡片弹出，列出当天全部任务，点击跳对应页面 */}
                <TaskDialog date={taskDialogDate} events={events} onClose={() => setTaskDialogDate(null)} />
            </div>
        </Calendar.Provider>
    );
}
