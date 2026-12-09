// src/layouts/AdminLayout.jsx - 后台风格布局：左侧边栏 + 顶栏（消息铃铛 + 用户头像） + 内容区
// 顶栏角标数量来自 taskStore.stats，侧边栏高亮当前路由；
// 头像/铃铛下拉用零依赖实现（展开时渲染一层透明 overlay，点击任意处关闭）
import { NavLink, Outlet, Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import {
    LayoutDashboard,
    CalendarDays,
    BookOpen,
    FolderOpen,
    User,
    Bell,
    LogOut,
    UserRound,
} from "lucide-react";
import useTaskStore from "../store/taskStore";
import useUserStore from "../store/userStore";
import { messageApi } from "../api";

const MENU = [
    { to: "/workbench", label: "工作台", Icon: LayoutDashboard },
    { to: "/simulator", label: "模拟机培训", Icon: CalendarDays, dotKey: "todo" },
    { to: "/theory", label: "理论培训", Icon: BookOpen },
    { to: "/library", label: "培训资料库", Icon: FolderOpen },
    { to: "/profile", label: "个人信息", Icon: User },
];

export default function AdminLayout() {
    const stats = useTaskStore((s) => s.stats);

    return (
        <div className="flex h-screen overflow-hidden">
            {/* 左侧边栏 */}
            <aside className="w-56 shrink-0 bg-white border-r border-gray-100 flex flex-col">
                <div className="h-14 flex items-center px-5 border-b border-gray-100">
                    <span className="font-bold text-primary text-base">培训/考核工作台</span>
                </div>
                <nav className="flex-1 py-3">
                    {MENU.map((m) => (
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
                            {m.dotKey && stats[m.dotKey] > 0 && (
                                <span className="min-w-5 h-5 px-1.5 rounded-full bg-danger text-white text-xs leading-5 text-center">
                                    {stats[m.dotKey]}
                                </span>
                            )}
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
                        <MessageBell />
                    </div>
                </header>
                <main className="flex-1 min-h-0 overflow-y-auto w-full mx-auto p-2">
                    <Outlet />
                </main>
            </div>
        </div>
    );
}

// ---------- 消息提醒：铃铛 + 角标 + 下拉最近消息 ----------
function MessageBell() {
    const stats = useTaskStore((s) => s.stats);
    const [open, setOpen] = useState(false);
    const [messages, setMessages] = useState([]);

    useEffect(() => {
        messageApi
            .listMessages()
            .then(setMessages)
            .catch(() => {}); // 拉不到消息不影响主界面
    }, []);

    return (
        <div className="relative">
            <button
                onClick={() => setOpen(!open)}
                className="relative p-1.5 rounded-md text-gray-500 hover:text-primary hover:bg-gray-50 transition-colors"
                title="消息提醒"
            >
                <Bell size={18} />
                {stats.message > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-danger text-white text-[10px] leading-4 text-center">
                        {stats.message}
                    </span>
                )}
            </button>
            {open && (
                <>
                    {/* 透明遮罩：点击任意处关闭下拉 */}
                    <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
                    <div className="absolute right-0 top-full mt-2 w-72 bg-white rounded-lg border border-gray-100 shadow-lg z-30 overflow-hidden">
                        <div className="px-4 py-2.5 text-xs text-gray-400 border-b border-gray-50">
                            消息提醒
                        </div>
                        {messages.length === 0 ? (
                            <div className="px-4 py-6 text-center text-xs text-gray-300">暂无消息</div>
                        ) : (
                            <ul className="max-h-64 overflow-y-auto">
                                {messages.slice(0, 8).map((m) => (
                                    <li
                                        key={m.id}
                                        className="px-4 py-2.5 text-sm text-gray-600 hover:bg-gray-50 transition-colors border-b border-gray-50 last:border-0"
                                    >
                                        <div className="truncate">{m.title}</div>
                                        <div className="text-[11px] text-gray-300 mt-0.5">{m.created_at}</div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}

// ---------- 用户头像：有头像图片用圆形图片，没有则显示全称胶囊 + 下拉（个人信息 / 退出登录） ----------
function UserMenu() {
    const navigate = useNavigate();
    const currentUser = useUserStore((s) => s.currentUser);
    const logout = useUserStore((s) => s.logout);
    const [open, setOpen] = useState(false);

    if (!currentUser) return null;
    // 头像图片约定存 profile.avatar；没有图片时退化为全称胶囊
    const avatarUrl = currentUser.profile?.avatar;

    async function handleLogout() {
        setOpen(false);
        await logout(); // 清 Session/Cookie + currentUser → App 自动回到登录页
        navigate("/login", { replace: true });
    }

    return (
        <div className="relative">
            <button
                onClick={() => setOpen(!open)}
                title={currentUser.name}
                className={
                    avatarUrl
                        ? "w-8 h-8 rounded-full overflow-hidden flex items-center justify-center hover:opacity-80 transition-opacity"
                        : "h-8 px-3 rounded-full bg-primary/10 text-primary text-sm font-semibold flex items-center hover:bg-primary/20 transition-colors"
                }
            >
                {avatarUrl ? (
                    <img src={avatarUrl} alt={currentUser.name} className="w-full h-full object-cover" />
                ) : (
                    currentUser.name || "未登录"
                )}
            </button>
            {open && (
                <>
                    <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
                    <div className="absolute right-0 top-full mt-2 w-44 bg-white rounded-lg border border-gray-100 shadow-lg z-30 overflow-hidden">
                        {/* 用户信息头 */}
                        <div className="px-4 py-3 border-b border-gray-50">
                            <div className="text-sm font-medium text-gray-700">{currentUser.name}</div>
                            <div className="text-xs text-gray-400 mt-0.5">
                                {currentUser.username || currentUser.employee_no || "未设置登录账号"}
                            </div>
                        </div>
                        <ul className="py-1">
                            <li>
                                <Link
                                    to="/profile"
                                    onClick={() => setOpen(false)}
                                    className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
                                >
                                    <UserRound size={14} className="text-gray-400" />
                                    个人信息
                                </Link>
                            </li>
                            <li>
                                <button
                                    onClick={handleLogout}
                                    className="w-full flex items-center gap-2 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 hover:text-danger transition-colors"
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

