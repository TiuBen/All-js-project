// src/layouts/AdminLayout.jsx - 后台风格布局：左侧边栏 + 顶栏（用户头像） + 内容区
// 侧边栏高亮当前路由；头像下拉用零依赖实现（展开时渲染一层透明 overlay，点击任意处关闭）
// （旧消息提醒铃铛/任务角标已随 tasks/messages 模块下线移除）
import { NavLink, Outlet, Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import {
    LayoutDashboard,
    CalendarDays,
    BookOpen,
    FolderOpen,
    User,
    LogOut,
    UserRound,
    ChevronDown,
    Check,
    ShieldCheck,
} from "lucide-react";
import useUserStore from "../store/userStore";
import usePermission from "../permissions/usePermission";
import { ROLE_LABELS } from "../permissions/permission.constants";
import { DEMO_ACCOUNTS } from "../config/demoAccounts";

// 侧栏菜单：permission = 需要的权限标识（数组表示任一命中即可，无权限不显示）；adminOnly = 仅超级管理员可见
const MENU = [
    { to: "/workbench", label: "工作台", Icon: LayoutDashboard },
    {
        to: "/simulator",
        label: "模拟机培训",
        Icon: CalendarDays,
        permission: [
            "simulator.question.view",
            "simulator.plan.view_all",
            "simulator.plan.view_own",
            "simulator.student_record.view_own",
            "simulator.instructor_record.view_assigned",
        ],
    },
    {
        to: "/theory",
        label: "理论培训",
        Icon: BookOpen,
        permission: ["theory.question.view", "theory.paper.view"],
    },
    { to: "/library", label: "培训资料库", Icon: FolderOpen, permission: "library.view" },
    { to: "/profile", label: "个人信息", Icon: User },
    { to: "/permissions", label: "权限管理", Icon: ShieldCheck, adminOnly: true },
];

export default function AdminLayout() {
    const { hasPermission, hasAnyPermission, isAdmin } = usePermission();
    // 按当前账号权限过滤菜单（后端 API 同样校验，这里只是不展示无权限入口）
    const visibleMenu = MENU.filter((m) => {
        const okPerm =
            !m.permission ||
            (Array.isArray(m.permission) ? hasAnyPermission(m.permission) : hasPermission(m.permission));
        return okPerm && (!m.adminOnly || isAdmin);
    });
    return (
        <div className="flex h-screen overflow-hidden">
            {/* 左侧边栏 */}
            <aside className="w-56 shrink-0 bg-white border-r border-gray-100 flex flex-col">
                <div className="h-14 flex items-center px-5 border-b border-gray-100">
                    <span className="font-bold text-primary text-base">培训/考核工作台</span>
                </div>
                <nav className="flex-1 py-3">
                    {visibleMenu.map((m) => (
                        <NavLink
                            key={m.to}
                            to={m.to}
                            className={({ isActive }) =>
                                "flex items-center gap-3 mx-3 px-3 py-2.5 rounded-md text-sm transition-colors " +
                                (isActive
                                    ? "bg-primary/10 text-primary font-semibold"
                                    : "text-gray-600 hover:bg-gray-50")
                            }
                        >
                            <m.Icon size={16} />
                            <span className="flex-1">{m.label}</span>
                        </NavLink>
                    ))}
                </nav>
                <div className="px-5 py-3 text-xs text-gray-400 border-t border-gray-100">v6 · e-train 培训系统</div>
            </aside>

            {/* 右侧：顶栏 + 内容 */}
            <div className="flex-1 flex flex-col min-w-0">
                <header className="h-14 bg-white border-b border-gray-100 flex items-center justify-between px-6 sticky top-0 z-10">
                    <span className="text-sm text-gray-400">
                        模拟机培训 / 考核管理系统（网页版 · 对齐微信小程序功能）
                    </span>
                    <div className="flex items-center gap-4">
                        <UserMenu />
                    </div>
                </header>
                <main className="flex-1 min-h-0 overflow-y-auto w-full mx-auto p-2">
                    <Outlet />
                </main>
            </div>
        </div>
    );
}

// ---------- 用户菜单：右上角头像 + 演示账号快捷切换 + 个人信息 / 退出登录 ----------
// 演示账号选中即登录：先退出当前 Session，再用目标账号密码登录，成功后整页跳到工作台
// （整页刷新是为了清掉上一账号在各页面里缓存在内存中的数据）
function UserMenu() {
    const navigate = useNavigate();
    const currentUser = useUserStore((s) => s.currentUser);
    const logout = useUserStore((s) => s.logout);
    const switchAccount = useUserStore((s) => s.switchAccount);
    const [open, setOpen] = useState(false);
    const [switching, setSwitching] = useState(false);
    const [error, setError] = useState("");

    if (!currentUser) return null;
    // 头像图片约定存 profile.avatar；没有图片时退化为全称胶囊
    const avatarUrl = currentUser.profile?.avatar;
    // 当前账号是否命中演示账号（手工登录的其它账号可能匹配不到）
    const currentDemo = DEMO_ACCOUNTS.find(
        (a) => a.loginId === (currentUser.username || currentUser.employee_no)
    );
    // 角色标签以后端 user.role 为准（权限管理页调整角色后即时生效）
    const roleLabel = ROLE_LABELS[currentUser.role] || currentDemo?.role || "";

    async function handleLogout() {
        setOpen(false);
        await logout(); // 清 Session/Cookie + currentUser → App 自动回到登录页
        navigate("/login", { replace: true });
    }

    async function handleSwitch(acc) {
        if (switching) return;
        if (currentDemo?.loginId === acc.loginId) {
            setOpen(false);
            return;
        }
        setSwitching(true);
        setError("");
        try {
            await switchAccount(acc.loginId, acc.password);
            // 整页刷新到工作台：保证新账号看到的是重新拉取的数据
            window.location.assign("/workbench");
        } catch (err) {
            setError(err.message || "切换失败，请重试");
            setSwitching(false);
        }
    }

    return (
        <div className="relative">
            <button
                onClick={() => {
                    setOpen(!open);
                    setError("");
                }}
                disabled={switching}
                title={roleLabel ? `${currentUser.name} · ${roleLabel}` : currentUser.name}
                className={
                    "h-8 rounded-full bg-primary/10 text-primary text-sm font-semibold flex items-center gap-1 hover:bg-primary/20 transition-colors disabled:opacity-60 " +
                    (avatarUrl ? "pl-1 pr-2" : "px-3")
                }
            >
                {avatarUrl ? (
                    <img src={avatarUrl} alt={currentUser.name} className="w-6 h-6 rounded-full object-cover" />
                ) : (
                    currentUser.name || "未登录"
                )}
                {/* 姓名后紧贴角色标签：切换账号时一眼看清当前登录人的权限身份 */}
                {roleLabel && (
                    <span className="px-1.5 py-0.5 rounded bg-primary/10 text-[11px] font-normal text-primary/80 leading-none">
                        {roleLabel}
                    </span>
                )}
                <ChevronDown
                    size={14}
                    className={"transition-transform " + (open ? "rotate-180" : "")}
                />
            </button>
            {open && (
                <>
                    <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
                    <div className="absolute right-0 top-full mt-2 w-60 bg-white rounded-lg border border-gray-100 shadow-lg z-30 overflow-hidden">
                        {/* 当前用户信息头（紧凑：只显示姓名 + 角色，不再显示登录账号） */}
                        <div className="px-4 py-2 border-b border-gray-50">
                            <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-gray-700">{currentUser.name}</span>
                                {roleLabel && (
                                    <span className="text-[11px] px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                                        {roleLabel}
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* 演示账号：点击直接登录 */}
                        <ul className="pt-1 pb-0.5">
                            {DEMO_ACCOUNTS.map((acc) => {
                                const isCurrent = currentDemo?.loginId === acc.loginId;
                                return (
                                    <li key={acc.loginId}>
                                        <button
                                            onClick={() => handleSwitch(acc)}
                                            disabled={switching}
                                            className={
                                                "w-full flex items-center justify-between px-4 py-1.5 text-sm transition-colors disabled:opacity-50 " +
                                                (isCurrent
                                                    ? "bg-primary/5 text-primary"
                                                    : "text-gray-600 hover:bg-gray-50")
                                            }
                                        >
                                            <span className="flex items-center gap-2 min-w-0">
                                                <span className="truncate">{acc.name}</span>
                                                <span className="shrink-0 text-[11px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">
                                                    {acc.role}
                                                </span>
                                            </span>
                                            {isCurrent && <Check size={14} className="shrink-0" />}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                        {switching && (
                            <div className="px-4 pb-1 text-xs text-gray-400">正在切换账号…</div>
                        )}
                        {error && (
                            <div className="px-4 py-1.5 text-xs text-red-500 bg-red-50">{error}</div>
                        )}

                        {/* 其它菜单 */}
                        <ul className="py-0.5 border-t border-gray-50">
                            <li>
                                <Link
                                    to="/profile"
                                    onClick={() => setOpen(false)}
                                    className="flex items-center gap-2 px-4 py-1.5 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
                                >
                                    <UserRound size={14} className="text-gray-400" />
                                    个人信息
                                </Link>
                            </li>
                            <li>
                                <button
                                    onClick={handleLogout}
                                    className="w-full flex items-center gap-2 px-4 py-1.5 text-sm text-gray-600 hover:bg-gray-50 hover:text-danger transition-colors"
                                >
                                    <LogOut size={14} className="text-gray-400" />
                                    退出登录
                                </button>
                            </li>
                        </ul>
                    </div>
                </>
            )}
        </div>
    );
}

