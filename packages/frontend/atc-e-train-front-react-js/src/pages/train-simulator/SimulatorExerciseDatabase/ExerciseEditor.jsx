// src/pages/train-simulator/SimulatorExerciseDatabase/ExerciseEditor/ExerciseEditor.jsx
// 塔台模拟机练习说明编辑器（直接写死字段，不再由 JSON 描述驱动）
// 数据：保存到 simulator-exercise 节点自身的 data 字段（JSONB）
//   exerciseNo 可编辑；保存时同步写回 simulator-exercise.name（树节点名在保存后才联动更新）
// 布局：
//   短字段（练习编号/总架次/练习难度/.../选项组）→ flex row wrap 固定宽度，列数随页面宽度变化
//   长文本（天气条件/培训内容/培训目的及考察要点/机长要求）→ flex 垂直满宽，高度随内容增高
import { useState } from "react";
import { Save, Trash2 } from "lucide-react";
import { simulatorDbApi } from "../../../api";
import useSimulatorCategoryStore from "../../../store/simulatorCategoryStore";

// 输入控件基础样式：圆角细边框，聚焦蓝色描边 + 淡蓝底
const inputCls =
    "w-full bg-white border border-gray-200 rounded-md px-2.5 py-1 text-sm text-gray-800 " +
    "outline-none transition-colors focus:border-blue-400 focus:bg-blue-50/50 placeholder:text-gray-300";
const selectCls = inputCls + " cursor-pointer";
const textareaCls = inputCls + " resize-y leading-relaxed";
const textareaStyle = { fieldSizing: "content", width: "100%" };
const labelCls = "text-xs text-gray-400 mb-0.5";

// 选项常量
const DIFFICULTIES = ["简单", "中等", "困难"];
const PURPOSES = ["训练", "复训", "考核", "检查", "资质排查"];
const SECTOR_MODES = ["塔台", "进近", "塔进合一"];
const RUN_MODES = ["单跑道", "双跑道隔离", "双跑道相关"];
const TRAINING_TYPES = ["资格培训", "岗前培训", "见习培训", "复习培训", "技能检查", "其他"];
const SORTIES_RATES = ["80%通行能力", "100%通行能力", "130%通行能力", "其他"];
const COMPLEXITIES = ["简单", "偶尔复杂", "比较复杂", "非常复杂", "特情"];

// 空表单：exerciseNo 默认 = 节点名（simulator-exercise.name）
const emptyValues = (nodeName) => ({
    exerciseNo: nodeName || "",
    totalSorties: "",
    difficulty: "",
    purpose: "",
    sectorMode: "",
    runway: "",
    runMode: "",
    duration: "",
    optionsGrid: { trainingType: "", otherActivities: [], sortiesRate: "", complexity: "" },
    weather: "",
    trainingContent: "",
    trainingGoals: "",
    captainRequirements: "",
});

// 节点 data → 表单值：只取认识的字段，exerciseNo 强制取节点名（树节点重命名后自动跟随）
const buildValues = (raw, nodeName) => {
    const base = emptyValues(nodeName);
    if (raw && typeof raw === "object") {
        ["totalSorties", "difficulty", "purpose", "sectorMode", "runway", "runMode", "duration",
            "weather", "trainingContent", "trainingGoals", "captainRequirements"].forEach((k) => {
            if (raw[k] !== undefined && raw[k] !== null) base[k] = raw[k];
        });
        if (raw.optionsGrid && typeof raw.optionsGrid === "object") {
            base.optionsGrid = { ...base.optionsGrid, ...raw.optionsGrid };
        }
    }
    // 练习编号永远 = simulator-exercise.name（未传节点名时才兜底用 data 里旧值）
    base.exerciseNo = nodeName || raw?.exerciseNo || "";
    return base;
};

// readOnly：无 simulator.question.update 权限时只读展示（控件禁用、隐藏保存/删除）
export default function ExerciseEditor({ node, nodeName: nodeNameProp, readOnly = false }) {
    // 节点名：优先外部传入的 label/nodeName，兜底后端原始节点的 name
    const nodeName = nodeNameProp || node?.name || "";
    const [values, setValues] = useState(() => buildValues(node?.data, nodeName));
    const [saving, setSaving] = useState(false);
    // 初始快照：有改动时 dirty=true → 保存按钮主色高亮
    const [baseline, setBaseline] = useState(() => JSON.stringify(values));
    const dirty = JSON.stringify(values) !== baseline;

    const setValue = (key, value) => setValues((v) => ({ ...v, [key]: value }));
    const setGrid = (col, value) =>
        setValues((v) => ({ ...v, optionsGrid: { ...v.optionsGrid, [col]: value } }));
    const toggleOtherActivity = () => {
        const cur = values.optionsGrid.otherActivities || [];
        setGrid("otherActivities", cur.includes("其他") ? cur.filter((x) => x !== "其他") : [...cur, "其他"]);
    };

    // ---- 保存 / 清空（练习内容 = 节点 data；保存时练习编号同步为树节点名）----
    const handleSave = async () => {
        if (readOnly) return;
        const newNo = String(values.exerciseNo ?? "").trim();
        if (!newNo) {
            alert("练习编号不能为空");
            return;
        }
        setSaving(true);
        const payload = { ...values, exerciseNo: newNo };
        const snapshot = JSON.stringify(payload);
        try {
            await simulatorDbApi.update(node.id, payload);
            // 保存后刷新树，保证树上节点 data 与最新内容一致
            await useSimulatorCategoryStore.getState().loadCategories();
            setValues(payload);
            setBaseline(snapshot); // 已保存 → dirty 复位
            alert("保存成功");
        } catch (err) {
            alert("保存失败：" + (err.message || "未知错误"));
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (readOnly) return;
        if (!window.confirm("确定清空该练习说明的内容吗？")) return;
        try {
            await simulatorDbApi.remove(node.id); // 清空 data，节点保留
            const cleared = emptyValues(nodeName);
            setValues(cleared);
            setBaseline(JSON.stringify(cleared));
            await useSimulatorCategoryStore.getState().loadCategories();
        } catch (err) {
            alert("删除失败：" + (err.message || "未知错误"));
        }
    };

    const optionList = (options, value, onChange) => (
        <select className={selectCls} value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
            <option value="">请选择</option>
            {options.map((o) => (
                <option key={o} value={o}>
                    {o}
                </option>
            ))}
        </select>
    );

    return (
        // 全宽布局：宽屏下信息一屏铺开
        <div className="h-full min-h-0 flex flex-col bg-white">
            {/* 标题区：练习编号 + 练习说明；右侧 保存/删除 */}
            <div className="relative shrink-0 flex items-center justify-center px-4 py-2 border-b border-gray-100">
                <h2 className="text-base font-semibold text-gray-800">
                    {nodeName ? `${nodeName} 练习说明` : "塔台模拟机练习说明"}
                </h2>
                <div className="absolute right-4 flex items-center gap-2">
                    {readOnly && (
                        <span className="inline-flex items-center px-2 py-1 text-xs rounded-md bg-gray-50 text-gray-400 border border-gray-200">
                            只读查看
                        </span>
                    )}
                    {!readOnly && (
                    <>
                    <button
                        onClick={handleSave}
                        disabled={saving}
                        className={
                            "inline-flex items-center gap-1.5 px-3 py-1 text-sm rounded-md border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed " +
                            (dirty
                                ? "bg-primary/10 text-primary border-primary/20 font-medium hover:bg-primary/20"
                                : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50 hover:text-gray-700")
                        }
                    >
                        <Save size={14} />
                        {saving ? "保存中…" : "保存"}
                    </button>
                    <button
                        onClick={handleDelete}
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 px-3 py-1 text-sm rounded-md border border-red-200 text-red-500 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <Trash2 size={14} />
                        删除
                    </button>
                    </>
                    )}
                </div>
            </div>

            {/* 表单体 */}
            <fieldset
                disabled={readOnly}
                className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-2.5 border-0 m-0 min-w-0"
            >
                {/* 1. 短字段：flex row wrap，固定宽度，随容器宽度换行 */}
                <div className="flex flex-row flex-wrap items-start gap-x-3 gap-y-2">
                    {/* 练习编号：可编辑；保存后同步更新 simulator-exercise.name（左树名字随之更新） */}
                    <div className="flex flex-col" style={{ width: 220 }}>
                        <div className={labelCls}>练习编号</div>
                        <input
                            type="text"
                            className={inputCls}
                            value={values.exerciseNo}
                            onChange={(e) => setValue("exerciseNo", e.target.value)}
                        />
                    </div>

                    {/* 总架次 */}
                    <div className="flex flex-col" style={{ width: 100 }}>
                        <div className={labelCls}>总架次</div>
                        <input
                            type="number"
                            className={inputCls}
                            value={values.totalSorties}
                            onChange={(e) =>
                                setValue("totalSorties", e.target.value === "" ? "" : Number(e.target.value))
                            }
                        />
                    </div>

                    {/* 练习难度 */}
                    <div className="flex flex-col" style={{ width: 130 }}>
                        <div className={labelCls}>练习难度</div>
                        {optionList(DIFFICULTIES, values.difficulty, (v) => setValue("difficulty", v))}
                    </div>

                    {/* 练习用途 */}
                    <div className="flex flex-col" style={{ width: 130 }}>
                        <div className={labelCls}>练习用途</div>
                        {optionList(PURPOSES, values.purpose, (v) => setValue("purpose", v))}
                    </div>

                    {/* 扇区模式 */}
                    <div className="flex flex-col" style={{ width: 180 }}>
                        <div className={labelCls}>扇区模式</div>
                        {optionList(SECTOR_MODES, values.sectorMode, (v) => setValue("sectorMode", v))}
                    </div>

                    {/* 起降跑道 */}
                    <div className="flex flex-col" style={{ width: 180 }}>
                        <div className={labelCls}>起降跑道</div>
                        <input
                            type="text"
                            className={inputCls}
                            value={values.runway}
                            onChange={(e) => setValue("runway", e.target.value)}
                        />
                    </div>

                    {/* 运行模式 */}
                    <div className="flex flex-col" style={{ width: 160 }}>
                        <div className={labelCls}>运行模式</div>
                        {optionList(RUN_MODES, values.runMode, (v) => setValue("runMode", v))}
                    </div>

                    {/* 练习时长 */}
                    <div className="flex flex-col" style={{ width: 150 }}>
                        <div className={labelCls}>练习时长</div>
                        <input
                            type="text"
                            className={inputCls}
                            value={values.duration}
                            onChange={(e) => setValue("duration", e.target.value)}
                        />
                    </div>

                    {/* 选项组：类型 / 其他用户活动 / 架次 / 复杂程度（4 列等分） */}
                    <div className="flex flex-col min-w-0" style={{ width: 720 }}>
                        <div className="grid gap-x-6 gap-y-2" style={{ gridTemplateColumns: "repeat(4, minmax(0,1fr))" }}>
                            <div>
                                <div className={labelCls}>类型</div>
                                {optionList(TRAINING_TYPES, values.optionsGrid.trainingType, (v) =>
                                    setGrid("trainingType", v)
                                )}
                            </div>
                            <div>
                                <div className={labelCls}>其他用户活动</div>
                                <label className="flex items-center gap-1.5 text-[13px] leading-5 text-gray-700 cursor-pointer hover:text-gray-900 pt-1">
                                    <input
                                        type="checkbox"
                                        className="w-3.5 h-3.5 accent-blue-600 cursor-pointer"
                                        checked={(values.optionsGrid.otherActivities || []).includes("其他")}
                                        onChange={toggleOtherActivity}
                                    />
                                    其他
                                </label>
                            </div>
                            <div>
                                <div className={labelCls}>架次</div>
                                {optionList(SORTIES_RATES, values.optionsGrid.sortiesRate, (v) =>
                                    setGrid("sortiesRate", v)
                                )}
                            </div>
                            <div>
                                <div className={labelCls}>复杂程度</div>
                                {optionList(COMPLEXITIES, values.optionsGrid.complexity, (v) =>
                                    setGrid("complexity", v)
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* 2. 长文本：每个字段满宽、flex 垂直（label div + 控件 div） */}
                <div className="flex flex-col gap-y-2.5">
                    <div className="flex flex-col w-full">
                        <div className={labelCls}>天气条件</div>
                        <textarea
                            rows={1}
                            className={textareaCls}
                            style={textareaStyle}
                            value={values.weather}
                            onChange={(e) => setValue("weather", e.target.value)}
                        />
                    </div>
                    <div className="flex flex-col w-full">
                        <div className={labelCls}>培训内容</div>
                        <textarea
                            rows={2}
                            className={textareaCls}
                            style={textareaStyle}
                            value={values.trainingContent}
                            onChange={(e) => setValue("trainingContent", e.target.value)}
                        />
                    </div>
                    <div className="flex flex-col w-full">
                        <div className={labelCls}>培训目的及考察要点</div>
                        <textarea
                            rows={8}
                            className={textareaCls}
                            style={textareaStyle}
                            value={values.trainingGoals}
                            onChange={(e) => setValue("trainingGoals", e.target.value)}
                        />
                    </div>
                    <div className="flex flex-col w-full">
                        <div className={labelCls}>机长要求</div>
                        <textarea
                            rows={8}
                            className={textareaCls}
                            style={textareaStyle}
                            value={values.captainRequirements}
                            onChange={(e) => setValue("captainRequirements", e.target.value)}
                        />
                    </div>
                </div>
            </fieldset>
        </div>
    );
}
