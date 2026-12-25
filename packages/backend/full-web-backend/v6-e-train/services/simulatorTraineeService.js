// v6-e-train/services/simulatorTraineeService.js - 受训（学员）视角业务逻辑（PG e_train）
// treeview：练习库树（simulator-exercise）+ 当前登录用户的 simulator-record 按 exercise_id 关联，
//   每个练习节点携带 record（最新一条，选教员流程用）与 records（全部参训次数，倒序，
//   同一练习参训多次时前端树尾显示次数、评价区多 Tab 展示）；无 record = 未参与培训（前端灰色）
// chooseInstructor：record 状态为 PENDING（还没开始）时，学员从 available_teachers 教员池中
//   选定实际教员，回填 instructor_id 并把状态推进到 IN_PROGRESS（培训开始）
const pool = require("../config/pg");

// ---------- 查询（Read）：受训树 ----------
async function treeview(userId) {
    // 练习库全量节点（年份 → 月份 → 练习）
    const { rows: nodes } = await pool.query(
        `SELECT "id", "name", "node_type", "parent_id", "sort_order"
        FROM "simulator-exercise" ORDER BY "sort_order", "name"`
    );
    // 当前用户的受训记录（同一练习可有多条 = 参训多次，按 exercise_id 聚合、时间倒序）
    const { rows: recs } = await pool.query(
        `SELECT r."id", r."exercise_id", r."status", r."instructor_id",
                r."available_teachers", r."instructor_evaluation", r."trainee_evaluation",
                r."plan_id", p."start_date" AS "plan_date"
        FROM "simulator-record" r
        JOIN "simulator-plan" p ON p."id" = r."plan_id"
        WHERE r."trainee_id" = $1
        ORDER BY r."exercise_id", r."id" DESC`,
        [userId]
    );
    // id → 姓名（教员池 / 实际教员解析）
    const { rows: users } = await pool.query(`SELECT "id", "name" FROM "user"`);
    const nameById = {};
    users.forEach((u) => (nameById[u.id] = u.name));

    // 单条记录 → 前端摘要（DATE 列本地格式化，toISOString 会差一天）
    const toRec = (r) => ({
        id: r.id,
        status: r.status, // SimulatorRecordStatus：PENDING / IN_PROGRESS / COMPLETED / CANCELLED
        instructorId: r.instructor_id,
        instructorName: r.instructor_id ? nameById[r.instructor_id] || null : null,
        availableTeachers: (r.available_teachers || []).map((id) => ({ id, name: nameById[id] || `#${id}` })),
        planId: r.plan_id,
        planDate: r.plan_date
            ? `${r.plan_date.getFullYear()}-${String(r.plan_date.getMonth() + 1).padStart(2, "0")}-${String(r.plan_date.getDate()).padStart(2, "0")}`
            : null,
        instructorEvaluation: r.instructor_evaluation || null,
        traineeEvaluation: r.trainee_evaluation || null,
    });

    // exercise_id → record 摘要：record = 最新一条（选教员等流程用），records = 全部次数（倒序）
    const recByEx = {};
    recs.forEach((r) => {
        const rec = toRec(r);
        if (!recByEx[r.exercise_id]) recByEx[r.exercise_id] = { ...rec, records: [] };
        recByEx[r.exercise_id].records.push(rec);
    });

    // 组树（与 simulatorCategoryService.listTree 同构）
    const byId = {};
    nodes.forEach((r) => {
        byId[r.id] = {
            id: r.id,
            name: r.name,
            node_type: r.node_type,
            children: [],
            ...(r.node_type === "EXERCISE"
                ? {
                      record: recByEx[r.id] || null, // 最新一条
                      records: recByEx[r.id]?.records || [], // 全部参训次数（倒序）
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

// ---------- 修改（Update）：选定实际教员 ----------
// 只有还没开始的记录（PENDING）才能选/换教员；教员必须在 available_teachers 池内
async function chooseInstructor(userId, recordId, instructorId) {
    const { rows } = await pool.query(`SELECT * FROM "simulator-record" WHERE "id" = $1`, [recordId]);
    const rec = rows[0];
    if (!rec) throw new Error("培训记录不存在");
    if (rec.trainee_id !== userId) throw new Error("只能操作自己的培训记录");
    if (rec.status !== "PENDING") throw new Error("该培训已开始或已完成，不能再选择教员");

    const poolIds = (rec.available_teachers || []).map(Number);
    if (!poolIds.includes(Number(instructorId))) throw new Error("所选教员不在该记录的可选教员池中");
    const { rows: u } = await pool.query(
        `SELECT "id" FROM "user" WHERE "id" = $1 AND "is_instructor" = true AND ("is_active" = true OR "is_active" IS NULL)`,
        [Number(instructorId)]
    );
    if (!u.length) throw new Error("所选教员无效或账号已停用");

    const { rows: updated } = await pool.query(
        `UPDATE "simulator-record" SET "instructor_id" = $2, "status" = 'IN_PROGRESS', "updated_at" = CURRENT_TIMESTAMP
        WHERE "id" = $1 RETURNING "id", "exercise_id", "instructor_id", "status"`,
        [recordId, Number(instructorId)]
    );
    return updated[0];
}

module.exports = { treeview, chooseInstructor };
