// src/pages/profile/index.jsx - 个人职业档案中心（对齐 profile/howto.md 设计）
// 头部：头像 + 姓名/编号 + 角色标签 + 核心统计（累计培训/考试/通过率/待完成）
// Tab：个人概览（需要关注 + 最近记录）/ 基本资料 / 培训档案（模拟机受训+带培）/ 考试成绩（理论）
// 数据全部来自 GET /api/users/profile（当前登录用户聚合），资质/工作履历暂无数据源未实现
import { useEffect, useState } from "react";
import { Phone, Mail, BadgeCheck, AlertCircle, CalendarDays, FileText } from "lucide-react";
import { userApi } from "../../api";
import { ROLE_LABELS } from "../../permissions/permission.constants";

// 状态 → 展示（文案 + 配色）
const STATUS_MAP = {
    PENDING: { label: "未开始", cls: "bg-gray-100 text-gray-500" },
    IN_PROGRESS: { label: "进行中", cls: "bg-amber-50 text-amber-600" },
    COMPLETED: { label: "已完成", cls: "bg-emerald-50 text-emerald-600" },
    CANCELLED: { label: "已取消", cls: "bg-gray-100 text-gray-400" },
    VOIDED: { label: "已作废", cls: "bg-gray-100 text-gray-400" },
};

function StatusBadge({ status }) {
    const s = STATUS_MAP[status] || { label: status, cls: "bg-gray-100 text-gray-500" };
    return <span className={`text-xs px-2 py-0.5 rounded-full ${s.cls}`}>{s.label}</span>;
}

export default function Profile() {
    const [profile, setProfile] = useState(null);
    const [error, setError] = useState("");
    const [tab, setTab] = useState("overview");

    useEffect(() => {
        userApi
            .profile()
            .then(setProfile)
            .catch((e) => setError(e.message));
    }, []);

    if (error) return <div className="p-6 text-sm text-red-500">加载失败：{error}</div>;
    if (!profile) return <div className="p-6 text-sm text-gray-400">加载中…</div>;

    const { user, simulatorAsTrainee, simulatorAsInstructor, theoryAsTrainee, theoryAsInstructor, attention } =
        profile;
    const simStats = simulatorAsTrainee.stats;
    const theoryStats = theoryAsTrainee.stats;
    const pendingTotal = attention.pendingSimulator + attention.pendingTheory;

    return (
        <div className="flex flex-col gap-2 flex-1 min-h-0 overflow-y-auto">
            {/* ---------- 头部卡：头像 + 身份 + 核心统计 ---------- */}
            <div className="card p-0 shrink-0">
                <div className="px-6 py-5 flex items-center gap-5 border-b border-gray-100">
                    {/* 头像：profile.avatar 优先，无则姓名首字 */}
                    {user.profile?.avatar ? (
                        <img
                            src={user.profile.avatar}
                            alt={user.name}
                            className="w-16 h-16 rounded-full object-cover"
                        />
                    ) : (
                        <div className="w-16 h-16 rounded-full bg-primary text-white flex items-center justify-center text-2xl font-bold">
                            {(user.name || "?").slice(0, 1)}
                        </div>
                    )}
                    <div className="min-w-0">
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <h1 className="text-xl font-bold text-gray-800">{user.name}</h1>
                            {/* 系统角色（RBAC 角色，决定权限集合） */}
                            <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                                {ROLE_LABELS[user.role] || user.role || "普通员工"}
                            </span>
                            {user.is_instructor && (
                                <span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-600">
                                    教员资格
                                </span>
                            )}
                            <span
                                className={
                                    "text-xs px-2 py-0.5 rounded-full " +
                                    (user.is_active ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-500")
                                }
                            >
                                {user.is_active ? "在职" : "已停用"}
                            </span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-4 text-xs text-gray-400 flex-wrap">
                            <span>员工编号：{user.employee_no || "未分配"}</span>
                            <span className="flex items-center gap-1">
                                <Phone size={12} /> {user.phone || "未设置"}
                            </span>
                            <span className="flex items-center gap-1">
                                <Mail size={12} /> {user.email || "未设置"}
                            </span>
                        </div>
                    </div>
                    {/* 核心统计 */}
                    <div className="ml-auto flex gap-8 text-center shrink-0">
                        <Stat value={simStats.total} label="累计培训" />
                        <Stat value={theoryStats.total} label="理论考试" />
                        <Stat value={theoryStats.passRate == null ? "—" : `${theoryStats.passRate}%`} label="通过率" />
                        <Stat value={pendingTotal} label="待完成" danger={pendingTotal > 0} />
                    </div>
                </div>

                {/* ---------- Tab 条（与考核页同一套样式） ---------- */}
                <div className="px-6 flex items-end gap-1 border-b border-gray-100">
                    {[
                        { key: "overview", label: "个人概览" },
                        { key: "info", label: "基本资料" },
                        { key: "training", label: "培训档案" },
                        { key: "exam", label: "考试成绩" },
                    ].map((t) => (
                        <button
                            key={t.key}
                            onClick={() => setTab(t.key)}
                            className={
                                "h-9 px-4 text-sm rounded-t-md border border-b-0 flex items-center transition-colors " +
                                (tab === t.key
                                    ? "bg-white border-gray-200 border-t-2 border-t-blue-500 text-gray-800 font-medium"
                                    : "bg-transparent border-transparent text-gray-400 hover:text-gray-600")
                            }
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* ---------- Tab Content ---------- */}
            <div className="flex-1 min-h-0">
                {tab === "overview" && (
                    <OverviewTab
                        attention={attention}
                        simStats={simStats}
                        theoryStats={theoryStats}
                        simRecords={simulatorAsTrainee.records}
                        theoryExams={theoryAsTrainee.exams}
                    />
                )}
                {tab === "info" && <InfoTab user={user} />}
                {tab === "training" && (
                    <TrainingTab asTrainee={simulatorAsTrainee} asInstructor={simulatorAsInstructor} />
                )}
                {tab === "exam" && (
                    <ExamTab asTrainee={theoryAsTrainee} asInstructor={theoryAsInstructor} />
                )}
            </div>
        </div>
    );
}

function Stat({ value, label, danger }) {
    return (
        <div>
            <div className={"text-xl font-bold " + (danger ? "text-red-500" : "text-primary")}>{value}</div>
            <div className="text-xs text-gray-400 mt-1">{label}</div>
        </div>
    );
}

// ---------- 个人概览：需要关注 + 最近培训/考试 ----------
function OverviewTab({ attention, simStats, theoryStats, simRecords, theoryExams }) {
    const alerts = [];
    if (attention.pendingSimulator > 0)
        alerts.push(`还有 ${attention.pendingSimulator} 项模拟机培训未完成（未开始/进行中）。`);
    if (attention.pendingTheory > 0) alerts.push(`还有 ${attention.pendingTheory} 场理论考试未完成。`);
    if (attention.pendingSimulator + attention.pendingTheory === 0)
        alerts.push("暂无待完成的培训/考试任务。");

    return (
        <div className="grid gap-3 md:grid-cols-2">
            {/* 需要关注 */}
            <div className="card p-4 md:col-span-2">
                <div className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-2">
                    <AlertCircle size={14} className="text-amber-500" />
                    需要关注
                </div>
                <ul className="space-y-1.5">
                    {alerts.map((a, i) => (
                        <li key={i} className="text-sm text-gray-600 flex items-start gap-1.5">
                            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                            {a}
                        </li>
                    ))}
                </ul>
            </div>

            {/* 最近模拟机培训 */}
            <div className="card p-4">
                <div className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-2">
                    <CalendarDays size={14} className="text-primary" />
                    近期培训记录
                    <span className="text-xs text-gray-300 font-normal">
                        （共 {simStats.total} 次 · 完成 {simStats.completed}）
                    </span>
                </div>
                {simRecords.length === 0 ? (
                    <Empty text="暂无培训记录" />
                ) : (
                    <ul className="space-y-2">
                        {simRecords.slice(0, 5).map((r) => (
                            <li key={r.id} className="flex items-center gap-2 text-sm">
                                <span className="text-gray-700 flex-1 min-w-0 truncate">{r.exercise_name}</span>
                                <span className="text-xs text-gray-400 shrink-0">{r.plan_date || "—"}</span>
                                <StatusBadge status={r.status} />
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {/* 最近理论考试 */}
            <div className="card p-4">
                <div className="flex items-center gap-1.5 text-sm font-medium text-gray-700 mb-2">
                    <FileText size={14} className="text-primary" />
                    近期考试成绩
                    <span className="text-xs text-gray-300 font-normal">
                        （共 {theoryStats.total} 场
                        {theoryStats.avgScore != null ? ` · 均分 ${theoryStats.avgScore}` : ""}）
                    </span>
                </div>
                {theoryExams.length === 0 ? (
                    <Empty text="暂无考试记录" />
                ) : (
                    <ul className="space-y-2">
                        {theoryExams.slice(0, 5).map((e) => (
                            <li key={e.id} className="flex items-center gap-2 text-sm">
                                <span className="text-gray-700 flex-1 min-w-0 truncate">
                                    {e.exercise_name || "理论考试"}
                                </span>
                                <span className="text-xs text-gray-400 shrink-0">
                                    {e.completed_at ? new Date(e.completed_at).toLocaleDateString("zh-CN") : "—"}
                                </span>
                                {e.score != null ? (
                                    <span
                                        className={
                                            "text-sm font-semibold tabular-nums " +
                                            (Number(e.score) >= 60 ? "text-emerald-600" : "text-red-500")
                                        }
                                    >
                                        {Number(e.score)}
                                    </span>
                                ) : (
                                    <StatusBadge status={e.status} />
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}

// ---------- 基本资料：个人可编辑信息与账号信息分组展示 ----------
function InfoTab({ user }) {
    const rows = [
        ["姓名", user.name],
        ["性别", user.gender || "未设置"],
        ["联系电话", user.phone || "未设置"],
        ["邮箱", user.email || "未设置"],
        ["员工编号", user.employee_no || "未分配"],
        ["登录账号", user.username || "未设置"],
        ["教员资格", user.is_instructor ? "是" : "否"],
        ["人员状态", user.is_active ? "正常在职" : "已停用"],
        ["建档时间", user.created_at || "—"],
    ];
    return (
        <div className="card p-5 max-w-2xl">
            <div className="grid grid-cols-[96px_1fr] gap-x-6 gap-y-3.5">
                {rows.map(([k, v]) => (
                    <div key={k} className="contents">
                        <div className="text-sm text-gray-400 leading-6">{k}</div>
                        <div className="text-sm text-gray-800 leading-6">{v}</div>
                    </div>
                ))}
            </div>
            <p className="mt-4 pt-3 border-t border-gray-100 text-xs text-gray-300 flex items-center gap-1">
                <BadgeCheck size={13} />
                资料由管理员维护，如需修改请联系系统管理员。
            </p>
        </div>
    );
}

// ---------- 培训档案：模拟机受训记录 + 带培记录（教员） ----------
function TrainingTab({ asTrainee, asInstructor }) {
    return (
        <div className="space-y-3">
            <div className="card p-4">
                <div className="text-sm font-medium text-gray-700 mb-3">
                    我的受训记录
                    <span className="text-xs text-gray-300 font-normal ml-2">
                        共 {asTrainee.stats.total} 次 · 已完成 {asTrainee.stats.completed} · 进行中{" "}
                        {asTrainee.stats.inProgress} · 未开始 {asTrainee.stats.pending}
                    </span>
                </div>
                <RecordTable
                    rows={asTrainee.records}
                    cols={["练习", "计划日期", "教员", "完成时间", "状态"]}
                    cell={(r) => [
                        r.exercise_name,
                        r.plan_date || "—",
                        r.instructor_name || "待定",
                        r.completed_at ? new Date(r.completed_at).toLocaleDateString("zh-CN") : "—",
                        <StatusBadge key="s" status={r.status} />,
                    ]}
                />
            </div>
            <div className="card p-4">
                <div className="text-sm font-medium text-gray-700 mb-3">
                    我的带培记录
                    <span className="text-xs text-gray-300 font-normal ml-2">共 {asInstructor.total} 条</span>
                </div>
                <RecordTable
                    rows={asInstructor.records}
                    cols={["练习", "计划日期", "学员", "完成时间", "状态"]}
                    cell={(r) => [
                        r.exercise_name,
                        r.plan_date || "—",
                        r.trainee_name || "—",
                        r.completed_at ? new Date(r.completed_at).toLocaleDateString("zh-CN") : "—",
                        <StatusBadge key="s" status={r.status} />,
                    ]}
                />
            </div>
        </div>
    );
}

// ---------- 考试成绩：理论考试受训 + 监考 ----------
function ExamTab({ asTrainee, asInstructor }) {
    const { stats, exams } = asTrainee;
    return (
        <div className="space-y-3">
            <div className="card p-4">
                <div className="flex items-center justify-between mb-3">
                    <div className="text-sm font-medium text-gray-700">我的考试成绩</div>
                    <div className="flex gap-6 text-center text-xs text-gray-400">
                        <div>
                            <div className="text-lg font-bold text-gray-700">{stats.total}</div>总场次
                        </div>
                        <div>
                            <div className="text-lg font-bold text-gray-700">{stats.completed}</div>已完成
                        </div>
                        <div>
                            <div className="text-lg font-bold text-primary">
                                {stats.avgScore == null ? "—" : stats.avgScore}
                            </div>
                            平均分
                        </div>
                        <div>
                            <div className="text-lg font-bold text-primary">
                                {stats.passRate == null ? "—" : `${stats.passRate}%`}
                            </div>
                            通过率
                        </div>
                    </div>
                </div>
                <RecordTable
                    rows={exams}
                    cols={["试卷", "考试时间", "得分", "状态"]}
                    cell={(e) => [
                        e.exercise_name || "理论考试",
                        e.completed_at
                            ? new Date(e.completed_at).toLocaleDateString("zh-CN")
                            : e.started_at
                              ? new Date(e.started_at).toLocaleDateString("zh-CN")
                              : "—",
                        e.score != null ? (
                            <span
                                key="v"
                                className={
                                    "font-semibold tabular-nums " +
                                    (Number(e.score) >= 60 ? "text-emerald-600" : "text-red-500")
                                }
                            >
                                {Number(e.score)}
                            </span>
                        ) : (
                            "—"
                        ),
                        <StatusBadge key="s" status={e.status} />,
                    ]}
                />
            </div>
            <div className="card p-4">
                <div className="text-sm font-medium text-gray-700 mb-3">
                    我监考的考试
                    <span className="text-xs text-gray-300 font-normal ml-2">共 {asInstructor.total} 场</span>
                </div>
                <RecordTable
                    rows={asInstructor.exams}
                    cols={["试卷", "学员", "得分", "状态"]}
                    cell={(e) => [
                        e.exercise_name || "理论考试",
                        e.trainee_name || "—",
                        e.score != null ? Number(e.score) : "—",
                        <StatusBadge key="s" status={e.status} />,
                    ]}
                />
            </div>
        </div>
    );
}

// 通用记录表：rows 数据 + cols 表头 + cell(r) 每行单元格
function RecordTable({ rows, cols, cell }) {
    if (!rows || rows.length === 0) return <Empty text="暂无记录" />;
    return (
        <table className="w-full text-sm">
            <thead>
                <tr className="text-left text-xs text-gray-400 border-b border-gray-100">
                    {cols.map((c) => (
                        <th key={c} className="py-2 pr-4 font-normal">
                            {c}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {rows.map((r) => (
                    <tr key={r.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/60">
                        {cell(r).map((c, i) => (
                            <td key={i} className="py-2.5 pr-4 text-gray-700">
                                {c}
                            </td>
                        ))}
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

function Empty({ text }) {
    return <div className="py-6 text-center text-xs text-gray-300">{text}</div>;
}
