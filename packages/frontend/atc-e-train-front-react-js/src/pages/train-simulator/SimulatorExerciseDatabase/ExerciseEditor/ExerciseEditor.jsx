// src/pages/train-simulator/SimulatorExerciseDatabase/ExerciseEditor/ExerciseEditor.jsx
// 塔台模拟机练习说明编辑器（按 exercise_editor.json 的数据结构定义渲染）
//
// 数据结构（exercise_editor.json，改 JSON 后需按新结构同步重写本组件）：
//   title            文档标题（居中）
//   fields[]         字段定义数组：
//     type: 'text' | 'number' | 'select' | 'textarea' | 'numberedSection' | 'checkboxColumns'
//     layout: { row, labelCols, valueCols }   → 短字段按行分组、在 6 列网格里占格
//     fullWidth: true                          → 独占整行
//     checkboxColumns: columns[] 每列 { key, label, options? }（有 options 为多选框组，
//       无 options（type:'text'）为文本填写格），value 为 { colKey: [选中项] | 字符串 }
//     indexStyle: { top: '、', child: 'paren' | 'parenClose' } → numberedSection 的编号样式
//       paren = （1）（2）；parenClose = 1) 2)；top 编号固定「N、」
//     value: text/number/select/textarea 为标量；numberedSection 为 [{ text, children: [...] }]
//
// 视觉：现代表单风格 —— label 上置小字灰色，输入框圆角细边框、聚焦蓝色；
//       numberedSection 用小方徽标显示编号，子条目缩进。不依赖任何表单库。
import { useEffect, useState } from "react";
import definition from "./exercise_editor.json";
import { simulatorDbApi } from "../../../../api";

// 编号样式：numberedSection 顶层「N、」，子级按 indexStyle.child 生成
function childIndex(style, n) {
    if (style === "parenClose") return `${n})`;
    return `(${n})`;
}

// 输入控件基础样式：圆角细边框，聚焦蓝色描边 + 淡蓝底（不发光、不抢眼）
const inputCls =
    "w-full bg-white border border-gray-200 rounded-md px-2.5 py-1.5 text-sm text-gray-800 " +
    "outline-none transition-colors focus:border-blue-400 focus:bg-blue-50/50 placeholder:text-gray-300";
// label 上置小字
const labelCls = "text-xs text-gray-400 mb-1";

// 按字段类型生成空值（新建节点没有 simulator-db 记录时表单全空，只有标题显示节点名）
const emptyValues = (def) => {
    const init = {};
    def.fields.forEach((f) => {
        if (f.type === "numberedSection") init[f.key] = [];
        else if (f.type === "checkboxColumns") init[f.key] = {};
        else init[f.key] = "";
    });
    return init;
};

// 旧 numberedSection 结构 [{text, children:[...]}] → textarea 多行文本：
// 顶层「1、条目」，子条目缩进「（1）」；子条目文本自带编号（如「1) 频率复诵错误」）时原样保留
const numberedToText = (items) => {
    const lines = [];
    (items || []).forEach((item, i) => {
        lines.push(`${i + 1}、${item.text}`);
        let n = 0;
        (item.children || []).forEach((c) => {
            if (/^\d/.test(String(c).trim())) lines.push(`  ${c}`); // 自带编号不重复加
            else lines.push(`  （${++n}）${c}`);
        });
    });
    return lines.join("\n");
};

export default function ExerciseEditor({ categoryId, nodeName, definition: def = definition }) {
    // 表单值：无记录 → 全空；有记录 → 按 simulator-db 的 data 覆盖
    const [values, setValues] = useState(() => emptyValues(def));
    const [recordId, setRecordId] = useState(null); // 该目录当前对应 simulator-db 记录 id（无则保存时新建）
    const [loading, setLoading] = useState(true); // 拉取接口数据中
    const [saving, setSaving] = useState(false);

    // 拉取该目录已保存的练习内容（simulator-db 按目录关联，取最新一条）
    // 注意：axios 拦截器（api/client.js）已把 {success, data} 解包，这里拿到的是记录数组本身
    useEffect(() => {
        let alive = true; // 防止 categoryId 切换后旧请求回来覆盖新表单
        setLoading(true);
        simulatorDbApi
            .list(categoryId)
            .then((rows) => {
                if (!alive) return;
                const base = emptyValues(def);
                const record = rows && rows.length ? rows[0] : null; // 最新一条
                if (record?.data) {
                    Object.keys(record.data).forEach((k) => {
                        if (!(k in base)) return; // 只收 JSON 定义里有的字段，脏数据忽略
                        let v = record.data[k];
                        if (Array.isArray(v)) v = numberedToText(v); // 旧编号结构 → textarea 文本
                        base[k] = v;
                    });
                    setRecordId(record.id);
                } else {
                    setRecordId(null); // 目录下没有记录 → 全空表单，保存时新建
                }
                setValues(base);
            })
            .catch(() => {}) // 拉取失败按空白表单展示，不打断页面
            .finally(() => alive && setLoading(false));
        return () => {
            alive = false;
        };
    }, [categoryId]);

    const setValue = (key, value) => setValues((v) => ({ ...v, [key]: value }));

    // ---- 标量字段控件（text / number / select / textarea）----
    const scalarInput = (f, multiline) => {
        if (f.type === "select") {
            return (
                <select
                    className={inputCls + " cursor-pointer"}
                    value={values[f.key] ?? ""}
                    onChange={(e) => setValue(f.key, e.target.value)}
                >
                    {f.options.map((o) => (
                        <option key={o} value={o}>
                            {o}
                        </option>
                    ))}
                </select>
            );
        }
        if (multiline) {
            // 长文本字段给足行数：考察要点/机长要求内容多，给 10 行；正文 2 行；其余 1 行
            const rows =
                f.key === "trainingGoals" || f.key === "captainRequirements" ? 10 : f.key === "trainingContent" ? 2 : 1;
            return (
                <textarea
                    rows={rows}
                    className={inputCls + " resize-y leading-relaxed"}
                    style={{ fieldSizing: "content" }} // CSS field-sizing: content，随内容自动增高（rows 兜底）
                    value={values[f.key] ?? ""}
                    onChange={(e) => setValue(f.key, e.target.value)}
                />
            );
        }
        return (
            <input
                type={f.type === "number" ? "number" : "text"}
                className={inputCls}
                value={values[f.key] ?? ""}
                onChange={(e) => setValue(f.key, f.type === "number" ? Number(e.target.value) : e.target.value)}
            />
        );
    };

    // ---- numberedSection：编号徽标 + 无边框输入，子条目缩进 ----
    const updateItem = (key, idx, patch) => {
        const arr = values[key].map((item, i) => (i === idx ? { ...item, ...patch } : item));
        setValue(key, arr);
    };
    const updateChild = (key, idx, cIdx, text) => {
        const children = values[key][idx].children.map((c, i) => (i === cIdx ? text : c));
        updateItem(key, idx, { children });
    };

    // 编号徽标：顶层小方徽标（浅灰底），子级纯文字编号（更轻）
    const badge = (text, top) =>
        top ? (
            <span className="shrink-0 mt-1 w-6 h-6 flex items-center justify-center rounded-md bg-gray-100 text-xs font-medium text-gray-500">
                {text}
            </span>
        ) : (
            <span className="shrink-0 mt-2 w-6 text-right text-xs text-gray-400 leading-6">{text}</span>
        );

    const borderlessInput = (value, onChange) => (
        <input
            className="w-full bg-transparent text-sm text-gray-800 leading-6 outline-none rounded-sm px-1 -ml-1 hover:bg-gray-50 focus:bg-blue-50/50 transition-colors"
            value={value}
            onChange={onChange}
        />
    );

    const numberedSection = (f) => {
        const items = values[f.key] || [];
        return (
            <div className="space-y-1">
                {items.map((item, idx) => (
                    <div key={idx} className="flex items-start gap-1.5">
                        {badge(String(idx + 1), true)}
                        <div className="flex-1 min-w-0">
                            {borderlessInput(item.text, (e) => updateItem(f.key, idx, { text: e.target.value }))}
                            {/* 子条目：编号 + 缩进输入 */}
                            <div className="space-y-0.5 mt-0.5">
                                {(item.children || []).map((c, cIdx) => (
                                    <div key={cIdx} className="flex items-start gap-1.5 pl-2">
                                        {badge(childIndex(f.indexStyle.child, cIdx + 1), false)}
                                        <div className="flex-1 min-w-0">
                                            {borderlessInput(c, (e) => updateChild(f.key, idx, cIdx, e.target.value))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        );
    };

    // ---- checkboxColumns：多列勾选组（每列 label + 竖排 checkbox；type:'text' 列为填写格）----
    // values[f.key] 形如 { trainingType: ['岗前培训'], weatherBrief: 'CAVOK', ... }
    const setColumn = (f, colKey, value) => setValue(f.key, { ...(values[f.key] || {}), [colKey]: value });

    const toggleColumnOption = (f, col, opt) => {
        const cur = (values[f.key] || {})[col.key] || [];
        setColumn(f, col.key, cur.includes(opt) ? cur.filter((x) => x !== opt) : [...cur, opt]);
    };

    const checkboxColumns = (f) => (
        <div
            className="grid gap-x-8 gap-y-3"
            style={{ gridTemplateColumns: `repeat(${f.columns.length}, minmax(0,1fr))` }}
        >
            {f.columns.map((col) => (
                <div key={col.key}>
                    <div className={labelCls}>{col.label}</div>
                    {col.options ? (
                        <div className="space-y-1.5 pt-0.5">
                            {col.options.map((opt) => (
                                <label
                                    key={opt}
                                    className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer hover:text-gray-900"
                                >
                                    <input
                                        type="checkbox"
                                        className="w-3.5 h-3.5 accent-blue-600 cursor-pointer"
                                        checked={((values[f.key] || {})[col.key] || []).includes(opt)}
                                        onChange={() => toggleColumnOption(f, col, opt)}
                                    />
                                    {opt}
                                </label>
                            ))}
                        </div>
                    ) : (
                        <input
                            type="text"
                            className={inputCls}
                            value={(values[f.key] || {})[col.key] ?? ""}
                            onChange={(e) => setColumn(f, col.key, e.target.value)}
                        />
                    )}
                </div>
            ))}
        </div>
    );

    // ---- 单个字段格：label 上置 + 控件 ----
    const fieldCell = (f) => (
        <div key={f.key}>
            <div className={labelCls}>{f.label}</div>
            {f.type === "numberedSection"
                ? numberedSection(f)
                : f.type === "checkboxColumns"
                ? checkboxColumns(f)
                : scalarInput(f, true)}
        </div>
    );

    // ---- 保存 / 删除（simulator-db：有记录 PUT 更新，无记录 POST 新建，创建人后端从登录态取）----
    const handleSave = async () => {
        setSaving(true);
        try {
            if (recordId) {
                await simulatorDbApi.update(recordId, values);
            } else {
                // 拦截器已解包，返回值就是新记录本身（含 id）
                const record = await simulatorDbApi.create({ category_id: categoryId, data: values });
                setRecordId(record.id); // 新建成功记住记录 id，下次保存走更新
            }
            alert("保存成功");
        } catch (err) {
            alert("保存失败：" + (err.message || "未知错误")); // 拦截器 reject 的是 Error(message)
        } finally {
            setSaving(false);
        }
    };
    const handleDelete = async () => {
        if (!window.confirm("确定删除该练习说明的内容吗？")) return;
        try {
            if (recordId) await simulatorDbApi.remove(recordId);
            setValues(emptyValues(def)); // 删除成功还原为空白表单
            setRecordId(null);
        } catch (err) {
            alert("删除失败：" + (err.message || "未知错误"));
        }
    };

    // 短字段按 layout.row 分组成行（6 列网格保持 JSON 里的跨列布局）；fullWidth 按原顺序排后面
    const rows = {};
    const fullFields = [];
    def.fields.forEach((f) => {
        if (f.fullWidth) fullFields.push(f);
        else (rows[f.layout.row] = rows[f.layout.row] || []).push(f);
    });
    const rowKeys = Object.keys(rows).sort((a, b) => a - b);

    return (
        // 全宽布局：宽屏下信息一屏铺开，不做居中限宽
        <div className="h-full min-h-0 flex flex-col bg-white">
            {/* 标题区：标题居中，右侧 保存/删除 按钮 */}
            <div className="relative shrink-0 flex items-center justify-center px-4 py-2.5 border-b border-gray-100">
                <h2 className="text-base font-semibold text-gray-800">{nodeName || def.title}</h2>
                <div className="absolute right-4 flex items-center gap-2">
                    <button
                        onClick={handleSave}
                        disabled={loading || saving} // 拉取中/保存中防重复点击
                        className="px-3.5 py-1.5 text-sm rounded-md bg-gray-800 text-white hover:bg-gray-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {saving ? "保存中…" : "保存"}
                    </button>
                    <button
                        onClick={handleDelete}
                        disabled={loading}
                        className="px-3.5 py-1.5 text-sm rounded-md border border-red-200 text-red-500 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        删除
                    </button>
                </div>
            </div>

            {/* 表单体：全宽 + 紧凑纵向密度，宽屏下尽量一屏放下 */}
            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3.5">
                {loading ? (
                    // 拉取接口数据中：轻量占位，不闪空白表单
                    <div className="h-full flex items-center justify-center text-sm text-gray-400">
                        正在加载练习说明…
                    </div>
                ) : (
                    <>
                        {rowKeys.map((rk) => (
                            <div key={rk} className="grid grid-cols-6 gap-3">
                                {rows[rk].map((f) => (
                                    <div
                                        key={f.key}
                                        style={{ gridColumn: `span ${f.layout?.labelCols + f.layout?.valueCols ?? 1}` }}
                                    >
                                        {fieldCell(f)}
                                    </div>
                                ))}
                            </div>
                        ))}

                        {fullFields.map((f) => (
                            <div key={f.key}>{fieldCell(f)}</div>
                        ))}
                    </>
                )}
            </div>
        </div>
    );
}
