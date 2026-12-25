// src/pages/profile/RolePermissionSetting.jsx - 角色权限矩阵（仅超级管理员）
// 按 permissions catalog（模块.资源.操作，共 61 项）展示：
//   行 = 权限功能（左侧固定三列：权限名称 / 权限编码 / 说明），列 = 5 个角色（水平滚动）；单行紧凑（行高约 32px）。
//   分组标题行「人员管理 · 9 项」横向贯通整张表，滚动时固定在左侧；默认折叠，点分组名展开该大类（搜索时自动全部展开）。
// 交互：勾选写草稿；右上角「保存更改」按有改动的角色逐个 PUT /api/role-permissions/:role（后端 normalize 后落库）；
//       支持按名称/编码/说明/分组搜索；点击编码复制；改动含当前登录账号自身角色时保存后刷新登录态权限（菜单/按钮即时生效）。
import { Fragment, useEffect, useMemo, useState } from "react";
import { Save, Check, Search, Copy, ChevronDown, ChevronRight } from "lucide-react";
import { rolePermissionApi } from "../../api";
import usePermission from "../../permissions/usePermission";
import useUserStore from "../../store/userStore";
import { ROLE_LABELS, PERMISSIONS } from "../../permissions/permission.constants";

// 左侧三个冻结列（功能侧）的固定宽度：横向滚动时靠它们计算 sticky 偏移，改宽度要同步这里和样式
const COL = { name: 168, key: 236, desc: 200 };
const ROLE_COL_MIN_W = 144; // 窄屏横向滚动时角色列的下限；宽屏下 table-fixed + w-full 自动平分剩余宽度
const TABLE_MIN_W = COL.name + COL.key + COL.desc + ROLE_COL_MIN_W * 5;

export default function RolePermissionSetting() {
    const [roles, setRoles] = useState([]); // [{ role, label, permissions }]
    const [catalog, setCatalog] = useState([]); // 权限目录 [{ key, label, group, desc }]
    const [draft, setDraft] = useState({}); // { [role]: string[] } 未保存的编辑态
    const [saving, setSaving] = useState(false);
    const [keyword, setKeyword] = useState("");
    const [expanded, setExpanded] = useState({}); // { [group]: true } 展开的大类；默认全部折叠（搜索时临时全部展开，避免漏掉命中项）
    const [msg, setMsg] = useState(""); // { type: 'ok' | 'err', text } 持久反馈
    const { role: currentRole } = usePermission();
    const refreshAuth = useUserStore((s) => s.refreshAuth);

    useEffect(() => {
        rolePermissionApi
            .list()
            .then((data) => {
                const list = data.list || [];
                setRoles(list);
                // 说明文字前端目录兜底（后端目录未带 desc 时也能展示）
                const descMap = Object.fromEntries(PERMISSIONS.map((p) => [p.key, p.desc]));
                setCatalog(
                    (data.permissions || PERMISSIONS).map((p) => ({
                        ...p,
                        desc: p.desc || descMap[p.key] || "",
                    }))
                );
                setDraft(Object.fromEntries(list.map((r) => [r.role, [...(r.permissions || [])]])));
            })
            .catch((e) => setMsg({ type: "err", text: "加载角色权限失败：" + e.message }));
    }, []);

    // 功能行按 group 分组（保持目录顺序）
    const groups = useMemo(() => {
        const map = new Map();
        for (const p of catalog) {
            if (!map.has(p.group)) map.set(p.group, []);
            map.get(p.group).push(p);
        }
        return Array.from(map.entries());
    }, [catalog]);

    // 搜索过滤：按权限名称 / 编码 / 说明 / 分组名匹配，整组无命中则隐藏该组
    const filteredGroups = useMemo(() => {
        const k = keyword.trim().toLowerCase();
        if (!k) return groups;
        return groups
            .map(([group, perms]) => [
                group,
                perms.filter(
                    (p) =>
                        p.label.toLowerCase().includes(k) ||
                        p.key.toLowerCase().includes(k) ||
                        p.desc.toLowerCase().includes(k) ||
                        group.toLowerCase().includes(k)
                ),
            ])
            .filter(([, perms]) => perms.length > 0);
    }, [groups, keyword]);

    // 有未保存改动的角色（按集合比较，忽略顺序）
    const dirtyRoles = useMemo(
        () =>
            roles
                .filter((r) => {
                    const saved = [...(r.permissions || [])].sort();
                    const cur = [...(draft[r.role] || [])].sort();
                    return JSON.stringify(saved) !== JSON.stringify(cur);
                })
                .map((r) => r.role),
        [roles, draft]
    );
    const dirty = dirtyRoles.length > 0;

    const toggleGroup = (group) => setExpanded((c) => ({ ...c, [group]: !c[group] }));

    const toggle = (role, key) => {
        setMsg("");
        setDraft((d) => {
            const cur = d[role] || [];
            const next = cur.includes(key) ? cur.filter((x) => x !== key) : [...cur, key];
            return { ...d, [role]: next };
        });
    };

    // 点击权限编码复制到剪贴板
    const copyKey = async (key) => {
        try {
            await navigator.clipboard.writeText(key);
            setMsg({ type: "ok", text: `已复制权限编码：${key}` });
        } catch {
            setMsg({ type: "err", text: "复制失败，请手动选择复制" });
        }
    };

    const handleSave = async () => {
        if (!dirty || saving) return;
        setSaving(true);
        setMsg("");
        try {
            const savedList = [];
            for (const role of dirtyRoles) {
                const saved = await rolePermissionApi.update(role, draft[role] || []);
                savedList.push(saved);
            }
            setRoles((list) =>
                list.map((r) => {
                    const hit = savedList.find((s) => s.role === r.role);
                    return hit ? { ...r, permissions: hit.permissions } : r;
                })
            );
            setDraft((d) => {
                const next = { ...d };
                for (const s of savedList) next[s.role] = [...(s.permissions || [])];
                return next;
            });
            setMsg({ type: "ok", text: `已保存 ${savedList.length} 个角色的权限` });
            // 改到了当前登录账号自己的角色 → 刷新登录态权限（菜单/按钮即时生效）
            if (savedList.some((s) => s.role === currentRole)) await refreshAuth();
        } catch (e) {
            setMsg({ type: "err", text: "保存失败：" + e.message });
        } finally {
            setSaving(false);
        }
    };

    // 冻结单元格的公共样式：不透明背景，避免横向滚动时透出下层内容；无边框，靠分组底色和 hover 区分
    const stickyBase = "sticky z-10 bg-white group-hover:bg-[#f5f9ff] px-3 py-1.5";

    return (
        <div className="h-full min-h-0 flex flex-col">
            {/* 工具栏 */}
            <div className="px-4 py-2.5 border-b border-gray-100 flex items-center gap-3 shrink-0">
                <div className="text-sm font-semibold text-gray-700 shrink-0">角色权限矩阵</div>
                <span className="text-xs text-gray-400 truncate hidden md:inline">
                    行是功能权限、列是角色；共 {catalog.length} 项权限，点击编码可复制。勾选修改草稿后点右侧保存
                </span>
                <div className="ml-auto flex items-center gap-3 shrink-0">
                    {msg && (
                        <span
                            className={
                                "text-xs max-w-[280px] truncate " +
                                (msg.type === "err" ? "text-red-500" : "text-emerald-600")
                            }
                            title={msg.text}
                        >
                            {msg.text}
                        </span>
                    )}
                    <div className="flex items-center gap-1.5 px-2 py-1 rounded-md border border-gray-200 bg-white">
                        <Search size={13} className="text-gray-300" />
                        <input
                            value={keyword}
                            onChange={(e) => setKeyword(e.target.value)}
                            placeholder="搜索功能 / 编码 / 说明"
                            className="w-36 text-xs outline-none placeholder:text-gray-300"
                        />
                    </div>
                    <button
                        onClick={handleSave}
                        disabled={saving || !dirty}
                        className={
                            "inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md border transition-colors disabled:cursor-not-allowed " +
                            (dirty && !saving
                                ? "bg-primary/10 text-primary border-primary/20 hover:bg-primary/20"
                                : "bg-white text-gray-400 border-gray-200")
                        }
                    >
                        {dirty && !saving ? <Save size={14} /> : <Check size={14} />}
                        {saving ? "保存中…" : dirty ? `保存更改（${dirtyRoles.length}）` : "已保存"}
                    </button>
                </div>
            </div>

            {/* 权限矩阵：左侧三列（名称/编码/说明）冻结，右侧角色列水平滚动 */}
            <div className="flex-1 min-h-0 overflow-auto bg-white">
                <table
                    className="w-full table-fixed text-sm"
                    style={{ minWidth: TABLE_MIN_W }}
                >
                    <colgroup>
                        <col style={{ width: COL.name }} />
                        <col style={{ width: COL.key }} />
                        <col style={{ width: COL.desc }} />
                        {/* 角色列不写死宽度：table-fixed 下平分剩余空间，窗口够宽时撑满整行 */}
                        {roles.map((r) => (
                            <col key={r.role} />
                        ))}
                    </colgroup>
                    <thead>
                        <tr>
                            <th
                                className="sticky left-0 top-0 z-30 bg-white px-3 py-2 text-left text-xs font-normal text-gray-400 whitespace-nowrap"
                                style={{ width: COL.name }}
                            >
                                权限名称
                            </th>
                            <th
                                className="sticky top-0 z-30 bg-white px-3 py-2 text-left text-xs font-normal text-gray-400 whitespace-nowrap"
                                style={{ left: COL.name, width: COL.key }}
                            >
                                权限编码
                            </th>
                            <th
                                className="sticky top-0 z-30 bg-white px-3 py-2 text-left text-xs font-normal text-gray-400 whitespace-nowrap"
                                style={{ left: COL.name + COL.key, width: COL.desc }}
                            >
                                说明
                            </th>
                            {roles.map((r) => (
                                <th
                                    key={r.role}
                                    className="sticky top-0 z-20 bg-white px-2 py-2 text-center font-normal whitespace-nowrap"
                                >
                                    <span className="text-xs text-gray-700">
                                        {r.label || ROLE_LABELS[r.role] || r.role}
                                    </span>
                                    <span className="ml-1 text-[11px] text-gray-400">
                                        已选 {(draft[r.role] || []).length} 项
                                    </span>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {filteredGroups.map(([group, perms]) => {
                            const folded = !keyword.trim() && !expanded[group];
                            return (
                            <Fragment key={group}>
                                {/* 分组分隔行：横向贯通整张表，内容固定在左侧；点击大类名折叠/展开该组权限行 */}
                                <tr>
                                    <td
                                        colSpan={3 + roles.length}
                                        className="sticky left-0 z-10 bg-gray-50 px-3 py-1 text-xs leading-5 text-gray-400"
                                    >
                                        <button
                                            type="button"
                                            onClick={() => toggleGroup(group)}
                                            title={folded ? "展开" : "折叠"}
                                            className="inline-flex items-center gap-1 text-xs leading-5 text-gray-400 hover:text-gray-700 cursor-pointer"
                                        >
                                            {folded ? (
                                                <ChevronRight size={12} className="shrink-0" />
                                            ) : (
                                                <ChevronDown size={12} className="shrink-0" />
                                            )}
                                            <span>{group}</span>
                                            <span className="text-gray-300">· {perms.length} 项</span>
                                        </button>
                                    </td>
                                </tr>
                                {!folded && perms.map((p) => (
                                    <tr key={p.key} className="group">
                                        <td
                                            className={stickyBase + " left-0"}
                                            style={{ width: COL.name }}
                                        >
                                            <div
                                                className="text-[13px] leading-5 text-gray-700 truncate"
                                                title={p.label}
                                            >
                                                {p.label}
                                            </div>
                                        </td>
                                        <td
                                            className={stickyBase}
                                            style={{ left: COL.name, width: COL.key }}
                                        >
                                            <button
                                                type="button"
                                                onClick={() => copyKey(p.key)}
                                                title={`点击复制权限编码：${p.key}`}
                                                className="flex items-center gap-1 w-full max-w-full text-left text-[11px] leading-5 font-mono text-gray-500 hover:text-primary cursor-pointer"
                                            >
                                                <span className="truncate">{p.key}</span>
                                                <Copy
                                                    size={10}
                                                    className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                                                />
                                            </button>
                                        </td>
                                        <td
                                            className={stickyBase}
                                            style={{ left: COL.name + COL.key, width: COL.desc }}
                                        >
                                            <div
                                                className="text-xs leading-5 text-gray-400 truncate"
                                                title={p.desc}
                                            >
                                                {p.desc}
                                            </div>
                                        </td>
                                        {roles.map((r) => {
                                            const checked = (draft[r.role] || []).includes(p.key);
                                            return (
                                                <td
                                                    key={r.role}
                                                    className="text-center p-0 group-hover:bg-[#f5f9ff]"
                                                >
                                                    <label className="flex items-center justify-center py-1.5 cursor-pointer">
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            disabled={saving}
                                                            onChange={() => toggle(r.role, p.key)}
                                                            title={`${r.label || r.role}：${p.label}`}
                                                            className="w-4 h-4 accent-blue-600 cursor-pointer disabled:cursor-not-allowed"
                                                        />
                                                    </label>
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            </Fragment>
                            );
                        })}
                        {catalog.length > 0 && filteredGroups.length === 0 && (
                            <tr>
                                <td
                                    colSpan={3 + roles.length}
                                    className="px-4 py-8 text-center text-xs text-gray-300"
                                >
                                    无匹配权限
                                </td>
                            </tr>
                        )}
                        {catalog.length === 0 && (
                            <tr>
                                <td
                                    colSpan={3 + roles.length}
                                    className="px-4 py-8 text-center text-xs text-gray-300"
                                >
                                    加载中…
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
