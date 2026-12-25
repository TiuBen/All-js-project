// src/pages/train-simulator/SimulatorExamStudent/index.jsx - 受训记录（学员视角，/simulator/trainee）
// 左树 = SimulatorTraineeTreeView（GET /api/simulator-trainee/treeview：
//   练习库树 + 当前登录用户 simulator-record 按 exercise_id 关联，没做过的练习置灰）
// 右侧按选中节点状态分支：
//   无选中 / 选中月份目录      → 占位文案
//   练习无 record              → 「未参与培训」
//   record.status = PENDING    → 头部条（标题+未开始徽标）+ 右上选择教员下拉（availableTeachers）
//                                 确定后 POST /api/simulator-trainee/instructor 回填 instructor_id，树自动刷新
//   IN_PROGRESS / COMPLETED    → 考核项目概览（TeacherScoreCards）+ 培训评价与反馈（EvaluationWorkspace）
//                                 同一练习参训多次（records 多条）→ 评价区按次数多 Tab，概览随 Tab 联动
import { useState } from "react";
import { Eye } from "lucide-react";
import { simulatorTraineeApi } from "../../../api";
import SimulatorTraineeTreeView from "./SimulatorTraineeTreeView";
import StudentFeedback from "./StudentFeedback";
import TeacherScoreCards from "./TeacherScoreCards";

export default function SimulatorExamStudent() {
    const [selectedId, setSelectedId] = useState(null); // 选中节点 id
    const [selectedNode, setSelectedNode] = useState(null); // 选中节点原始数据（含 record / records）
    const [refreshToken, setRefreshToken] = useState(0); // 递增触发树重新拉取（选完教员等）
    const [instructorChoice, setInstructorChoice] = useState(""); // 教员下拉当前值（record id）
    const [submitting, setSubmitting] = useState(false);
    const [attemptIdx, setAttemptIdx] = useState(0); // 评价区当前 Tab（第几次参训，最新在前）

    const record = selectedNode?.record || null; // 最新一条（选教员流程只看它）
    const records = selectedNode?.records || (record ? [record] : []); // 全部参训次数（倒序）
    const isExercise = selectedNode?.node_type === "EXERCISE";
    const activeRecord = records[Math.min(attemptIdx, records.length - 1)] || null; // 当前 Tab 的记录

    const handleSelect = (node) => {
        setSelectedId(node.id);
        setSelectedNode(node);
        setInstructorChoice(""); // 换节点重置下拉
        setAttemptIdx(0); // 换节点回到最新一次
    };

    const handleConfirmInstructor = async () => {
        if (!instructorChoice || !activeRecord) return;

        setSubmitting(true);
        try {
            await simulatorTraineeApi.chooseInstructor(activeRecord.id, Number(instructorChoice));
            setRefreshToken((t) => t + 1);
        } catch (err) {
            alert("选择教员失败：" + (err.message || "未知错误"));
        } finally {
            setSubmitting(false);
        }
    };

    // TeacherScoreCards / EvaluationWorkspace 消费的展示数据（由当前 Tab 的真实 record 映射）
    const viewRecord = activeRecord
        ? {
              id: activeRecord.id, // record id（切 Tab 时重置自评草稿用）
              date: activeRecord.planDate || "",
              exercise: selectedNode.name,
              status: activeRecord.status, // PENDING / IN_PROGRESS / COMPLETED，徽标与自评可用性都看它
              scores: activeRecord.instructorEvaluation?.scores || {},
              instructor: activeRecord.instructorName || "待定",
              feedback: activeRecord.traineeEvaluation?.content || null,
              recordText: activeRecord.instructorEvaluation?.recordText || null,
              evaluatedAt: activeRecord.instructorEvaluation?.evaluatedAt || null,
          }
        : null;

    // Tab 项：第 N 次 + 计划日期（MM-DD）
    const attemptTabs = records.map((r, i) => ({
        id: r.id,
        label: `第 ${i + 1} 次`,
        date: r.planDate ? r.planDate.slice(5) : "",
    }));

    return (
        <div className="flex gap-2 h-full min-h-0">
            <aside className="w-64 shrink-0 card p-0 flex flex-col overflow-hidden">
                <SimulatorTraineeTreeView
                    selectedId={selectedId}
                    onSelect={handleSelect}
                    refreshToken={refreshToken}
                    className="flex-1"
                />
            </aside>

            {!isExercise ? (
                // 未选中或选中月份目录
                <section className="flex-1 min-w-0 card flex items-center justify-center">
                    <span className="text-base font-medium text-gray-300">
                        在左侧选择一次培训，查看教员评分并填写自我评价
                    </span>
                </section>
            ) : records.length === 0 ? (
                // 练习没有受训记录
                <section className="flex-1 min-w-0 card flex items-center justify-center">
                    <span className="text-base font-medium text-gray-300">未参与培训</span>
                </section>
            ) : (
                // 有记录：右侧整体为 Tabs
                <div className="flex-1 min-w-0 card p-0 flex flex-col min-h-0 overflow-hidden" key={selectedNode.id}>
                    {/* =================================================
            Tabs Header
            练习名称 + 每条 SimulatorRecord 对应一个 Tab
        ================================================= */}
                    <div className="shrink-0 px-5 h-8 border-b border-gray-100 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-5 min-w-0 h-full">
                            {/* 练习名称 */}
                            <h3 className="text-base font-semibold text-gray-800 shrink-0">{selectedNode.name}</h3>

                            {/* Tabs */}
                            <div className="flex items-center self-stretch gap-1">
                                {attemptTabs.map((t, i) => (
                                    <button
                                        key={t.id}
                                        onClick={() => {
                                            setAttemptIdx(i);
                                            setInstructorChoice("");
                                        }}
                                        className={
                                            "h-full px-4 border border-b-0 rounded-t-md text-xs whitespace-nowrap flex items-center gap-2 transition-colors " +
                                            (i === attemptIdx
                                                ? "bg-white border-gray-200 border-t-2 border-t-blue-500 text-gray-700 font-medium"
                                                : "bg-gray-50 border-transparent text-gray-400 hover:text-gray-600 hover:bg-gray-100")
                                        }
                                    >
                                        <span>{t.label}</span>
                                        {t.date && (
                                            <span className={i === attemptIdx ? "text-blue-500" : "text-gray-400"}>
                                                {t.date}
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </div>
                        </div>
                        {/* 当前 record 状态 */}
                        <span
                            className={
                                "shrink-0 mb-2.5 text-xs px-2 py-0.5 rounded-full " +
                                (activeRecord.status === "COMPLETED"
                                    ? "bg-emerald-50 text-emerald-500"
                                    : activeRecord.status === "PENDING"
                                    ? "bg-gray-100 text-gray-400"
                                    : "bg-amber-50 text-amber-500")
                            }
                        >
                            {activeRecord.status === "COMPLETED"
                                ? "培训已完成"
                                : activeRecord.status === "PENDING"
                                ? "未开始"
                                : "考核中"}
                        </span>
                    </div>

                    {/* =================================================
            Tab Content
            以下所有内容都属于当前 activeRecord
        ================================================= */}
                    <div className="flex-1 min-h-0 p-2 overflow-hidden">
                        {activeRecord.status === "PENDING" ? (
                            // 当前记录尚未开始
                            <div className="h-full min-h-0 flex flex-col gap-2">
                                <section className="card p-0 shrink-0">
                                    <div className="px-5 py-3 flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm font-medium text-gray-700">培训安排</span>
                                            <span className="text-xs text-gray-400">{activeRecord.planDate || ""}</span>
                                        </div>

                                        {/* 当前 record 独立选择教员 */}
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs text-gray-400">选择教员</span>

                                            <select
                                                value={instructorChoice}
                                                onChange={(e) => setInstructorChoice(e.target.value)}
                                                className="h-8 px-2 text-xs rounded-md border border-gray-200 bg-white text-gray-700 outline-none focus:border-blue-300"
                                            >
                                                <option value="">请选择教员</option>

                                                {(activeRecord.availableTeachers || []).map((t) => (
                                                    <option key={t.id} value={t.id}>
                                                        {t.name}
                                                    </option>
                                                ))}
                                            </select>

                                            <button
                                                onClick={handleConfirmInstructor}
                                                disabled={!instructorChoice || submitting}
                                                className={
                                                    "h-8 px-3 text-xs rounded-md transition-colors " +
                                                    (!instructorChoice || submitting
                                                        ? "bg-gray-100 text-gray-300 cursor-not-allowed"
                                                        : "bg-blue-600 text-white hover:bg-blue-700")
                                                }
                                            >
                                                {submitting ? "提交中…" : "确定"}
                                            </button>
                                        </div>
                                    </div>
                                </section>

                                <section className="card flex-1 min-h-0 flex items-center justify-center">
                                    <span className="text-base font-medium text-gray-300">选定教员后即可开始培训</span>
                                </section>
                            </div>
                        ) : (
                            // IN_PROGRESS / COMPLETED
                            // 当前 Tab 内完整展示考核概览和评价区域
                            <div className="h-full min-h-0 grid gap-2 grid-rows-[minmax(220px,0.8fr)_minmax(320px,1.2fr)]">
                                <TeacherScoreCards record={viewRecord} />

                                <EvaluationWorkspace record={viewRecord} />
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

// 培训评价与反馈（核心区域）：学员自我评价 ∥ 教员评价 并排对照
// recordText = 教员在评分表里写的培训/考核情况记录，学员侧只读展示
// attempts = 参训次数列表（同一练习多次时多 Tab 切换，展示对应次数的内容）
function EvaluationWorkspace({ record }) {
    // 评价状态：双方评价完成 → 教员已完成；学员写了 → 等待教员评价；
    // 培训未完成 → 暂不可填写（自评区置灰）；完成后 → 待学员填写
    const status = record.feedback
        ? record.recordText
            ? "教员已完成"
            : "等待教员评价"
        : record.status === "COMPLETED"
        ? "待学员填写"
        : "暂不可填写";

    return (
        <section className="card p-0 flex flex-col overflow-hidden min-h-0">
            {/* 区块头：标题 + 核心区域徽标 + 副标题 + 评价状态 */}
            <div className="shrink-0 px-5 pt-4 pb-2.5">
                <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-gray-800">培训评价与反馈</h3>
                    <span className="text-[11px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-500">核心区域</span>
                </div>
                <p className="text-xs text-gray-400 mt-0.5">
                    学员自我评价 · 教员评价 · 双向对照
                    <span className="ml-2 text-gray-300">|</span>
                    <span className="ml-2 text-amber-500">{status}</span>
                </p>
            </div>

            {/* 两列并排：学员自我评价 ∥ 教员评价（只读） */}
            <div className="flex-1 min-h-0 grid grid-cols-2 gap-3 px-4 pb-4 pt-1">
                {/* 培训未完成（进行中）时学员自评不可用，完成后开放填写；key 保证切 Tab 重置草稿 */}
                <StudentFeedback key={record.id} record={record} disabled={record.status !== "COMPLETED"} />
                {/* 教员评价：学员只读，不能修改 */}
                <div className="rounded-lg border border-gray-200 flex flex-col min-h-0 overflow-hidden">
                    <div className="shrink-0 px-3 pt-2.5 pb-1 flex items-center gap-1.5 text-sm font-medium text-gray-700">
                        <Eye size={14} className="text-gray-400" />
                        教员评价
                    </div>
                    <div className="flex-1 min-h-0 px-3 pb-2">
                        <p className="w-full h-full text-sm px-3 py-2 rounded-md bg-gray-50 text-gray-600 leading-6 overflow-y-auto whitespace-pre-wrap">
                            {record.recordText || "等待教员填写评价……"}
                        </p>
                    </div>
                    <div className="shrink-0 px-3 pb-2 text-[11px] text-gray-300">
                        评价教员：{record.instructor}
                        {record.recordText && record.evaluatedAt ? ` · ${record.evaluatedAt}` : ""}
                    </div>
                </div>
            </div>
        </section>
    );
}
