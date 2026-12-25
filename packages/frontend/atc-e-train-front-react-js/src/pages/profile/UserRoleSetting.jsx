// src/pages/profile/UserRoleSetting.jsx - 用户角色分配矩阵（仅超级管理员）
// 行 = 用户，列 = 5 个角色；首列固定（用户信息），其余列水平滚动，角色列用复选框单选（勾选即调 PUT /api/users/:id { role }）。
// 角色决定该用户能拿到的权限集合（权限矩阵见「角色权限」页签）；改的是当前登录账号自己时同步刷新登录态。
import { useEffect, useMemo, useState } from "react";
import { Users, Search } from "lucide-react";
import useUserStore from "../../store/userStore";
import { ROLE_OPTIONS, ROLE_LABELS } from "../../permissions/permission.constants";

export default function UserRoleSetting() {
    const { users, loadUsers, updateUser } = useUserStore();
    const currentUserId = useUserStore((s) => s.currentUser?.id);
    const [keyword, setKeyword] = useState("");
    const [savingUserId, setSavingUserId] = useState(null);
    const [msg, setMsg] = useState(""); // 持久显示的操作反馈（不自动消失）

    useEffect(() => {
        loadUsers().catch((e) => setMsg("加载用户失败：" + e.message));
    }, [loadUsers]);

    // 勾选某角色：角色是互斥单选，点已勾选的列不取消；保存走 updateUser（后端校验角色合法性并刷新登录态）
    const handleRole = async (u, nextRole) => {
        if (nextRole === u.role || savingUserId) return;
        // 把自己从超级管理员降级：会失去权限管理入口，先确认
        if (u.id === currentUserId && u.role === "ADMIN" && nextRole !== "ADMIN") {
            if (!window.confirm("正在把自己从超级管理员改为其它角色，将无法再进入权限管理页，确定继续吗？")) {
                return;
            }
        }
        setSavingUserId(u.id);
        setMsg("");
        try {
            await updateUser(u.id, { role: nextRole });
            setMsg(`已将 ${u.name} 的角色设为「${ROLE_LABELS[nextRole] || nextRole}」`);
        } catch (e) {
            setMsg("修改角色失败：" + e.message);
        } finally {
            setSavingUserId(null);
        }
    };

    const filteredUsers = useMemo(() => {
        const k = keyword.trim().toLowerCase();
        if (!k) return users;
        return users.filter(
            (u) =>
                (u.name || "").toLowerCase().includes(k) ||
                (u.username || "").toLowerCase().includes(k) ||
                (u.employee_no || "").toLowerCase().includes(k)
        );
    }, [users, keyword]);

    return (
        <div className="h-full min-h-0 flex flex-col">
            {/* 工具栏 */}
            <div className="px-4 py-2.5 border-b border-gray-100 flex items-center gap-3 shrink-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 shrink-0">
                    <Users size={15} className="text-primary" />
                    用户角色分配
                    <span className="ml-1 text-xs font-normal text-gray-300">共 {users.length} 人</span>
                </div>
                <span className="text-xs text-gray-400 truncate">
                    勾选某一角色即保存（角色互斥单选）；角色决定该用户拥有的权限集合
                </span>
                <div className="ml-auto flex items-center gap-3 shrink-0">
                    {msg && <span className="text-xs text-gray-500">{msg}</span>}
                    <div className="flex items-center gap-1.5 px-2 py-1 rounded-md border border-gray-200 bg-white">
                        <Search size={13} className="text-gray-300" />
                        <input
                            value={keyword}
                            onChange={(e) => setKeyword(e.target.value)}
                            placeholder="搜索姓名 / 账号 / 工号"
                            className="w-40 text-xs outline-none placeholder:text-gray-300"
                        />
                    </div>
                </div>
            </div>

            {/* 用户角色矩阵：首列固定，其余列水平滚动 */}
            <div className="flex-1 min-h-0 overflow-auto">
                <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
                    <thead>
                        <tr>
                            <th className="sticky left-0 top-0 z-30 bg-white w-[200px] min-w-[200px] border-b border-r border-gray-100 px-4 py-2 text-left text-xs font-normal text-gray-400">
                                姓名
                            </th>
                            <th className="sticky top-0 z-20 bg-white min-w-[130px] border-b border-gray-100 px-3 py-2 text-left text-xs font-normal text-gray-400">
                                登录账号
                            </th>
                            <th className="sticky top-0 z-20 bg-white min-w-[110px] border-b border-gray-100 px-3 py-2 text-left text-xs font-normal text-gray-400">
                                工号
                            </th>
                            <th className="sticky top-0 z-20 bg-white min-w-[90px] border-b border-gray-100 px-3 py-2 text-left text-xs font-normal text-gray-400">
                                教员资格
                            </th>
                            <th className="sticky top-0 z-20 bg-white min-w-[80px] border-b border-gray-100 px-3 py-2 text-left text-xs font-normal text-gray-400">
                                状态
                            </th>
                            {ROLE_OPTIONS.map((r) => (
                                <th
                                    key={r.value}
                                    className="sticky top-0 z-20 bg-white min-w-[110px] border-b border-gray-100 px-3 py-2 text-center text-xs font-normal text-gray-500"
                                >
                                    {r.label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {filteredUsers.length === 0 && (
                            <tr>
                                <td
                                    colSpan={5 + ROLE_OPTIONS.length}
                                    className="px-4 py-8 text-center text-xs text-gray-300"
                                >
                                    {users.length === 0 ? "加载中…" : "无匹配用户"}
                                </td>
                            </tr>
                        )}
                        {filteredUsers.map((u) => {
                            const saving = savingUserId === u.id;
                            const currentRole = u.role || "EMPLOYEE";
                            return (
                                <tr key={u.id} className="group hover:bg-blue-50/30">
                                    <td className="sticky left-0 z-10 bg-white group-hover:bg-blue-50/30 border-b border-r border-gray-100 px-4 py-2 transition-colors">
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-gray-800">{u.name}</span>
                                            {u.id === currentUserId && (
                                                <span className="text-[10px] px-1 py-0.5 rounded bg-primary/10 text-primary leading-none">
                                                    我
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-[11px] text-gray-400 leading-4">
                                            {ROLE_LABELS[currentRole] || currentRole}
                                        </div>
                                    </td>
                                    <td className="border-b border-gray-100 px-3 py-2 text-xs text-gray-500">
                                        {u.username || "—"}
                                    </td>
                                    <td className="border-b border-gray-100 px-3 py-2 text-xs text-gray-500">
                                        {u.employee_no || "—"}
                                    </td>
                                    <td className="border-b border-gray-100 px-3 py-2 text-xs text-gray-500">
                                        {u.is_instructor ? "教员" : "—"}
                                    </td>
                                    <td className="border-b border-gray-100 px-3 py-2 text-xs">
                                        <span className={u.is_active ? "text-emerald-600" : "text-red-500"}>
                                            {u.is_active ? "在职" : "停用"}
                                        </span>
                                    </td>
                                    {ROLE_OPTIONS.map((r) => {
                                        const checked = currentRole === r.value;
                                        return (
                                            <td key={r.value} className="border-b border-gray-100 text-center p-0">
                                                <label
                                                    className={
                                                        "flex items-center justify-center py-2 cursor-pointer" +
                                                        (saving ? " cursor-not-allowed" : "")
                                                    }
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        disabled={saving}
                                                        onChange={() => handleRole(u, r.value)}
                                                        title={`设为 ${r.label}`}
                                                        className="w-4 h-4 accent-blue-600 cursor-pointer disabled:cursor-not-allowed"
                                                    />
                                                </label>
                                            </td>
                                        );
                                    })}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
