// src/pages/profile/PermissionTabs.jsx - 权限管理页签容器（仅超级管理员）
// 页签由嵌套路由驱动：/permissions/role(角色权限矩阵) /permissions/user(用户角色分配)
// 切换页签即改 URL，刷新/分享后仍停留在对应页签；无权限由上层 ProtectedRoute role="ADMIN" 拦截。
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ShieldCheck, Users } from "lucide-react";
import Tabs from "../../components/Tabs";

const TABS = [
    { key: "role", label: "角色权限", icon: ShieldCheck },
    { key: "user", label: "用户角色", icon: Users },
];

export default function PermissionTabs() {
    const nav = useNavigate();
    const { pathname } = useLocation();

    // 从 URL 反推当前页签（带子路径也算，如 /permissions/role/xxx → role）
    const active =
        TABS.find((t) => pathname === `/permissions/${t.key}` || pathname.startsWith(`/permissions/${t.key}/`))?.key ||
        TABS[0].key;

    return (
        <div className="h-full min-h-0 card p-0 overflow-hidden flex flex-col">
            <Tabs tabs={TABS} activeKey={active} onChange={(key) => nav(`/permissions/${key}`)} className="h-full">
                <Outlet />
            </Tabs>
        </div>
    );
}
