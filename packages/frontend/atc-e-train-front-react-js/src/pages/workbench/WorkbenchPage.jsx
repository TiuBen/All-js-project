// src/pages/workbench/WorkbenchPage.jsx - 工作台：Outlook 式日历布局
// 顶部 Toolbar（新任务 + 天/周/月视图切换），左侧堆叠两个 mini-calendar，
// 右侧 full-calendar 按 view 展示月/周/日视图；待办/已办任务作为事件 chip 展示，
// 点击 chip 进入任务详情，右键格子弹出「新建任务」快捷菜单
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import { Plus, CalendarDays, BookOpen } from "lucide-react";
import Calendar from "../../components/Calendar";
import NewTaskDialog from "./Dialog/NewTaskDialog";
import ContextMenu from "./ContextMenu";
import Toolbar from "./Toolbar";
import useTaskStore from "../../store/taskStore";

export default function Workbench() {
    const nav = useNavigate();
    const { todos, done, loadWorkbench } = useTaskStore();
    const [viewMonth, setViewMonth] = useState(dayjs().startOf("month")); // full 日历查看的月份
    const [selected, setSelected] = useState(dayjs());
    const [view, setView] = useState("month"); // 日历视图：'day' | 'week' | 'month'
    const [dialogOpen, setDialogOpen] = useState(false);
    const [presetDate, setPresetDate] = useState(null); // 新建任务的预填日期（右键日历传入）
    const [menu, setMenu] = useState(null); // 右键菜单：{ x, y, date }

    useEffect(() => {
        loadWorkbench().catch((e) => alert(e.message));
    }, []);

    // 任务 → 日历事件：优先用 start_time，没有就用 created_at
    const events = useMemo(
        () =>
            todos.concat(done).map((t) => ({
                date: t.start_time || t.created_at,
                label: t.title,
                taskId: t.id,
                onClick: () => nav(`/tasks/${t.id}`),
            })),
        [todos, done]
    );

    // mini 日历堆叠：查看月的上一月 + 查看月（对齐 Outlook 左栏）
    const miniMonths = [viewMonth.subtract(1, "month"), viewMonth];

    return (
        <div className="flex flex-col gap-2 flex-1 border h-full min-h-0">
            {/* ---------- 顶部工具条：新任务 + 天/周/月视图切换 ---------- */}
            <div className="card px-3 py-2 shrink-0">
                <Toolbar
                    view={view}
                    onViewChange={setView}
                    onNewTask={() => {
                        setPresetDate(null); // 工具条入口不预填日期（默认今天）
                        setDialogOpen(true);
                    }}
                />
            </div>

            <div className="flex gap-2 flex-1 min-h-0">
            {/* ---------- 左栏：mini 日历堆叠 ---------- */}
            <aside className="w-52 shrink-0 flex flex-col gap-2">
                {miniMonths.map((m) => (
                    <div key={m.format("YYYY-MM")} className="card p-2">
                        <Calendar
                            mode="mini"
                            month={m}
                            onMonthChange={setViewMonth}
                            selected={selected}
                            onSelect={(d) => {
                                setSelected(d);
                                setViewMonth(d.startOf("month"));
                            }}
                            showGrid={false}
                        />
                    </div>
                ))}

                {/* 快捷入口（新建任务已改为日历右键） */}
                <div className="mt-2 space-y-2">
                    <button
                        onClick={() => nav("/simulator-form")}
                        className="w-full h-9 px-3 rounded-md bg-danger text-white text-sm flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity"
                    >
                        <CalendarDays size={15} />
                        模拟机培训/考核
                    </button>
                    <button
                        onClick={() => nav("/theory-form")}
                        className="w-full h-9 px-3 rounded-md bg-success text-white text-sm flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity"
                    >
                        <BookOpen size={15} />
                        理论培训
                    </button>
                </div>
            </aside>

            {/* ---------- 右侧：full 日历（月/周/日三视图） ---------- */}
            <section className="flex-1 min-w-0 flex flex-col card ">
                <Calendar
                    mode="full"
                    view={view}
                    month={viewMonth}
                    onMonthChange={setViewMonth}
                    selected={selected}
                    onSelect={setSelected}
                    onCellContextMenu={(d, e) => {
                        // 右键某天：屏蔽浏览器默认菜单，弹出「新建任务」快捷入口
                        e.preventDefault();
                        setSelected(d);
                        setMenu({ x: e.clientX, y: e.clientY, date: d });
                    }}
                    events={events}
                    showGrid={true}
                    className="flex-1"
                />
            </section>
            </div>

            {/* 日历右键菜单：按右键日期快捷新建任务 */}
            <ContextMenu
                pos={menu}
                onClose={() => setMenu(null)}
                items={[
                    {
                        label: "新建任务",
                        icon: <Plus size={14} />,
                        onClick: (d) => {
                            setPresetDate(d); // 预填右键那天的时间
                            setDialogOpen(true);
                        },
                    },
                ]}
            />

            {/* 新建任务弹窗（原生 dialog） */}
            <NewTaskDialog
                open={dialogOpen}
                initialDate={presetDate}
                onClose={() => setDialogOpen(false)}
            />
        </div>
    );
}
