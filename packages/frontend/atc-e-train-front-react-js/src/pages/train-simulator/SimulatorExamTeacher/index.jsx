// src/pages/train-simulator/SimulatorExamTeacher/index.jsx - 带培记录（教员视角，/simulator/instructor）
// 结构与 SimulatorExamStudent/index.jsx 的 Tabs 完全对照：
// 左树 = SimulatorTeacherTreeView（GET /api/simulator-instructor/treeview：
//   练习库树 + instructor_id 为当前登录教员的 simulator-record 按 exercise_id 关联，
//   没有带培记录的练习置灰；多条记录（多名学员/多次）行尾显示条数）
// 右侧整体是一个 Tabs：
//   Tabs Header = 练习名称 + 每条 SimulatorRecord 一个 Tab（学员名 · 日期）+ 当前状态徽标
//   Tab Content = InstructorWorkspace（布局对照受训页）：
//     上卡 考核项目概览（得分可编辑）；下卡 培训评价与反馈（教员评价 ∥ 教员签名）
//     统一 800ms 防抖落库 instructor_evaluation，保存后刷新树
//   Tab 切换 → 整个内容面板展示对应那条记录
import { useState } from "react";
import SimulatorTeacherTreeView from "./SimulatorTeacherTreeView";
import InstructorWorkspace from "./InstructorWorkspace";

export default function SimulatorExamTeacher() {
    const [selectedId, setSelectedId] = useState(null); // 选中节点 id
    const [selectedNode, setSelectedNode] = useState(null); // 选中节点原始数据（含 record / records）
    const [refreshToken, setRefreshToken] = useState(0); // 递增触发树重新拉取（保存评分后）
    const [attemptIdx, setAttemptIdx] = useState(0); // 当前 Tab（哪条带培记录，最新在前）

    const record = selectedNode?.record || null; // 最新一条
    const records = selectedNode?.records || (record ? [record] : []); // 全部带培记录（倒序）
    const isExercise = selectedNode?.node_type === "EXERCISE";
    const activeRecord = records[Math.min(attemptIdx, records.length - 1)] || null; // 当前 Tab 的记录

    const handleSelect = (node) => {
        setSelectedId(node.id);
        setSelectedNode(node);
        setAttemptIdx(0); // 换节点回到最新一条
    };

    // ScoreTable 消费的展示数据（由当前 Tab 的真实 record 映射）
    const viewRecord = activeRecord
        ? {
              id: activeRecord.id,
              exercise: selectedNode.name,
              date: activeRecord.planDate || "",
              student: activeRecord.traineeName || "—",
              status: activeRecord.status,
              scores: activeRecord.instructorEvaluation?.scores || {},
              recordText: activeRecord.instructorEvaluation?.recordText || "",
              signatures: activeRecord.instructorEvaluation?.signatures || {},
          }
        : null;

    // Tab 项：学员名 + 计划日期（MM-DD）
    const attemptTabs = records.map((r) => ({
        id: r.id,
        label: r.traineeName || `学员 #${r.traineeId}`,
        date: r.planDate ? r.planDate.slice(5) : "",
    }));

    return (
        <div className="flex gap-2 h-full min-h-0">
            <aside className="w-64 shrink-0 card p-0 flex flex-col overflow-hidden">
                <SimulatorTeacherTreeView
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
                        在左侧选择一次培训，进行评分批改
                    </span>
                </section>
            ) : records.length === 0 ? (
                // 练习没有带培记录
                <section className="flex-1 min-w-0 card flex items-center justify-center">
                    <span className="text-base font-medium text-gray-300">该练习暂无分配给你的带培记录</span>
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
                                        onClick={() => setAttemptIdx(i)}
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
            以下所有内容都属于当前 activeRecord，布局对照受训页：
            上 = 考核项目概览（得分可编辑）；下 = 培训评价与反馈（教员评价 ∥ 教员签名）
        ================================================= */}
                    <div className="flex-1 min-h-0 p-2 overflow-hidden">
                        <div className="h-full min-h-0 grid gap-2 grid-rows-[minmax(220px,0.8fr)_minmax(320px,1.2fr)]">
                            <InstructorWorkspace
                                key={activeRecord.id}
                                record={viewRecord}
                                onSaved={() => setRefreshToken((t) => t + 1)} // 保存成功后刷新树（状态/评分回读）
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
