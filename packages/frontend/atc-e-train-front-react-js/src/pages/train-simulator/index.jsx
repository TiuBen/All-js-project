// src/pages/train-simulator/index.jsx - 模拟机培训布局：仅页签容器
// 页签由嵌套路由驱动：/simulator/database(模拟机题库) /simulator/plan(模拟机培训计划)
// /simulator/instructor(带培记录) /simulator/trainee(受训记录)
// 每个页签页面内部自带左侧 FileExplorer（见各子页面），布局不共用树
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Database, CalendarDays, UserCheck, GraduationCap } from "lucide-react";
import Tabs from "../../components/Tabs";
import usePermission from "../../permissions/usePermission";

// permission = 该页签所需权限标识（数组表示任一命中即可；无权限的页签不展示）
const TABS = [
    { key: "database", label: "题库", icon: Database, permission: "simulator.question.view" },
    {
        key: "plan",
        label: "培训计划",
        icon: CalendarDays,
        permission: ["simulator.plan.view_all", "simulator.plan.view_own"],
    },
    {
        key: "instructor",
        label: "带培",
        icon: UserCheck,
        permission: ["simulator.instructor_record.view_assigned", "simulator.instructor_record.view_all"],
    },
    { key: "trainee", label: "受训", icon: GraduationCap, permission: "simulator.student_record.view_own" },
];

export default function TrainSimulator() {
    const nav = useNavigate();
    const { pathname } = useLocation();
    const { hasPermission, hasAnyPermission } = usePermission();
    const tabs = TABS.filter((t) =>
        Array.isArray(t.permission) ? hasAnyPermission(t.permission) : hasPermission(t.permission)
    );

    // 从 URL 反推当前页签（完整路径或带子路径都算，如 /simulator/database/36 → database）
    const active =
        tabs.find((t) => pathname === `/simulator/${t.key}` || pathname.startsWith(`/simulator/${t.key}/`))?.key ||
        tabs[0]?.key;

    return (
        <div className="h-full min-h-0 card p-0 overflow-hidden flex flex-col">
            <Tabs tabs={tabs} activeKey={active} onChange={(key) => nav(`/simulator/${key}`)} className="h-full">
                <Outlet />
            </Tabs>
        </div>
    );
}
