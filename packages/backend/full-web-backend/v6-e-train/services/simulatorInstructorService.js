// v6-e-train/services/simulatorInstructorService.js - 带培（教员）视角业务逻辑（PG e_train）
// treeview：练习库树（simulator-exercise）+ 分配给当前登录教员的 simulator-record
//   （instructor_id = 本人）按 exercise_id 聚合，练习节点携带 record（最新一条）与
//   records（全部带培记录，倒序——含学员姓名/状态/评分，前端树尾显示个数、右侧 Tabs 展示）；
//   无 record 的练习 = 尚未带培（前端置灰）
// saveEvaluation：教员保存评分（scores/recordText/signatures → instructor_evaluation JSONB），
//   全部项已评分 → status 推进到 COMPLETED（学员侧自评解锁），否则 IN_PROGRESS
const pool = require("../config/pg");

// ---------- 查询（Read）：带培树 ----------
async function treeview(userId) {
    // 练习库全量节点（年份 → 月份 → 练习）
    const { rows: nodes } = await pool.query(
        `SELECT "id", "name", "node_type", "parent_id", "sort_order"
        FROM "simulator-exercise" ORDER BY "sort_order", "name"`
    );
    // 分配给当前教员的带培记录（同一练习可有多条 = 多名学员/多次带培，按 exercise_id 聚合倒序）
    const { rows: recs } = await pool.query(
        `SELECT r."id", r."exercise_id", r."status", r."trainee_id",
                r."instructor_evaluation", r."trainee_evaluation",
                r."plan_id", p."start_date" AS "plan_date", u."name" AS "trainee_name"
        FROM "simulator-record" r
        JOIN "simulator-plan" p ON p."id" = r."plan_id"
        JOIN "user" u ON u."id" = r."trainee_id"
        WHERE r."instructor_id" = $1
        ORDER BY r."exercise_id", r."id" DESC`,
        [userId]
    );

    // 单条记录 → 前端摘要（DATE 列本地格式化，toISOString 会差一天）
    const toRec = (r) => ({
        id: r.id,
        status: r.status, // SimulatorRecordStatus：PENDING / IN_PROGRESS / COMPLETED / CANCELLED
        traineeId: r.trainee_id,
        traineeName: r.trainee_name || `#${r.trainee_id}`,
        planId: r.plan_id,
        planDate: r.plan_date
            ? `${r.plan_date.getFullYear()}-${String(r.plan_date.getMonth() + 1).padStart(2, "0")}-${String(r.plan_date.getDate()).padStart(2, "0")}`
            : null,
        instructorEvaluation: r.instructor_evaluation || null,
        traineeEvaluation: r.trainee_evaluation || null,
    });

    // exercise_id → record 摘要：record = 最新一条，records = 全部带培记录（倒序）
    const recByEx = {};
    recs.forEach((r) => {
        const rec = toRec(r);
        if (!recByEx[r.exercise_id]) recByEx[r.exercise_id] = { ...rec, records: [] };
        recByEx[r.exercise_id].records.push(rec);
    });

    // 组树（与 simulatorTraineeService.treeview 同构）
    const byId = {};
    nodes.forEach((r) => {
        byId[r.id] = {
            id: r.id,
            name: r.name,
            node_type: r.node_type,
            children: [],
            ...(r.node_type === "EXERCISE"
                ? {
                      record: recByEx[r.id] || null, // 最新一条带培记录
                      records: recByEx[r.id]?.records || [], // 全部带培记录（倒序）
                  }
                : {}),
        };
    });
    const tree = [];
    for (const r of nodes) {
        if (r.parent_id && byId[r.parent_id]) byId[r.parent_id].children.push(byId[r.id]);
        else tree.push(byId[r.id]);
    }
    return tree;
}

// ---------- 修改（Update）：保存教员评分 ----------
// 只有分配给本人的记录可评分；status 不能是 CANCELLED；
// allScored（前端按 scoring.json 全部项已填分计算）→ COMPLETED，否则 IN_PROGRESS
async function saveEvaluation(userId, recordId, { scores, recordText, signatures, allScored }) {
    const { rows } = await pool.query(`SELECT * FROM "simulator-record" WHERE "id" = $1`, [recordId]);
    const rec = rows[0];
    if (!rec) throw new Error("培训记录不存在");
    if (rec.instructor_id !== userId) throw new Error("只能操作分配给自己的培训记录");
    if (rec.status === "CANCELLED") throw new Error("该培训已取消，不能评分");

    const evaluation = {
        scores: scores || {},
        recordText: recordText || "",
        signatures: signatures || {},
        evaluatedAt: new Date().toISOString(),
    };
    // 未开始的记录保存评分即视为开始；全部项已评分 → 完成（学员侧自评解锁）
    const nextStatus = allScored ? "COMPLETED" : "IN_PROGRESS";

    const { rows: updated } = await pool.query(
        `UPDATE "simulator-record" SET
            "instructor_evaluation" = $2,
            "status" = $3,
            "started_at" = COALESCE("started_at", CURRENT_TIMESTAMP),
            "completed_at" = CASE WHEN $3 = 'COMPLETED' THEN CURRENT_TIMESTAMP ELSE NULL END,
            "updated_at" = CURRENT_TIMESTAMP
        WHERE "id" = $1
        RETURNING "id", "status"`,
        [recordId, JSON.stringify(evaluation), nextStatus]
    );
    return updated[0];
}

module.exports = { treeview, saveEvaluation };
