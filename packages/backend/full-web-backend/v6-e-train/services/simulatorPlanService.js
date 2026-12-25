// v6-e-train/services/simulatorPlanService.js - 培训计划业务逻辑（PG e_train）
// simulator-plan：teachers / students 直接存 id 数组（数据库无法约束有效性，本层强校验）
// 计划创建后按 students 逐人生成 simulator-record：
//   - 先按学员生成（一名学员一条记录）
//   - available_teachers 复制计划 teachers 但排除学员本人（教员可参训，
//     若原样复制，参训的教员会出现在自己的可选教员池里）；计划后续修改不回写记录
//   - 教员池只剩一个人（计划只有一个教员，或唯一教员就是学员本人）→ 不用学员再选，
//     直接回填 instructor_id 并把状态推进到 IN_PROGRESS（视同教员已选定、培训开始）
//   - instructor_id 初始为空，选定实际教员后回填
//   - exercise_snapshot 保存创建时的练习内容快照
const pool = require("../config/pg");
const dayjs = require("dayjs");

// 日期校验：格式必须是 YYYY-MM-DD，且只能操作今天及以后（历史日期禁止增删改）
function assertWritableDate(date) {
    const text = String(date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error("日期格式应为 YYYY-MM-DD");
    const d = dayjs(text);
    if (!d.isValid() || d.format("YYYY-MM-DD") !== text) throw new Error("日期无效");
    if (d.isBefore(dayjs().startOf("day"), "day")) {
        throw new Error("只能操作今天及以后的培训计划");
    }
    return text;
}

// ---------- 校验 ----------
// 教员名单：id 存在、is_instructor=true、账号启用、无重复
async function assertTeachers(teachers) {
    if (!Array.isArray(teachers) || teachers.length === 0) throw new Error("请至少选择一名教员");
    const uniq = [...new Set(teachers.map(Number))];
    if (uniq.some((id) => !Number.isInteger(id) || id <= 0)) throw new Error("教员 id 非法");
    const { rows } = await pool.query(
        `SELECT "id" FROM "user" WHERE "id" = ANY($1) AND "is_instructor" = true AND ("is_active" = true OR "is_active" IS NULL)`,
        [uniq]
    );
    if (rows.length !== uniq.length) throw new Error("教员名单中有无效/非教员/停用账号");
    return uniq;
}

// 学员名单：id 存在、账号启用、无重复（教员也可参训，不排除 is_instructor）
async function assertStudents(students) {
    if (!Array.isArray(students) || students.length === 0) throw new Error("请至少选择一名参训人员");
    const uniq = [...new Set(students.map(Number))];
    if (uniq.some((id) => !Number.isInteger(id) || id <= 0)) throw new Error("学员 id 非法");
    const { rows } = await pool.query(
        `SELECT "id" FROM "user" WHERE "id" = ANY($1) AND ("is_active" = true OR "is_active" IS NULL)`,
        [uniq]
    );
    if (rows.length !== uniq.length) throw new Error("学员名单中有无效或停用账号");
    return uniq;
}

// ---------- 新增（Create）----------
// 一天可安排多份练习 → 每份练习一条计划（同一批 teachers/students）
// { date: 'YYYY-MM-DD', exercises: [exerciseId], teachers: [userId], students: [userId], creater_id }
async function createPlans({ date, exercises, teachers, students, creater_id }) {
    assertWritableDate(date); // 只能新建今天及以后的计划
    if (!Array.isArray(exercises) || exercises.length === 0) throw new Error("请至少选择一份练习");
    const exIds = [...new Set(exercises.map(Number))];
    if (exIds.some((id) => !Number.isInteger(id) || id <= 0)) throw new Error("练习 id 非法");

    const teacherIds = await assertTeachers(teachers);
    const studentIds = await assertStudents(students);

    // 练习必须是 EXERCISE 节点（快照取其 data，无内容时存空对象）
    const { rows: exRows } = await pool.query(
        `SELECT "id", "name", "data" FROM "simulator-exercise"
        WHERE "id" = ANY($1) AND "node_type" = 'EXERCISE'`,
        [exIds]
    );
    if (exRows.length !== exIds.length) throw new Error("存在无效的练习（不存在或不是练习节点）");
    const exById = {};
    exRows.forEach((r) => (exById[r.id] = r));

    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const created = [];
        for (const exId of exIds) {
            const ex = exById[exId];
            // 计划名 = 练习名 + 日期（日历/列表可读）
            const { rows: planRows } = await client.query(
                `INSERT INTO "simulator-plan" ("name", "start_date", "exercise_id", "teachers", "students", "creater_id")
                VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
                [`${ex.name} ${date}`, date, exId, teacherIds, studentIds, creater_id]
            );
            const plan = planRows[0];

            // 按学员逐人生成实际培训记录：教员池 = 计划 teachers 快照排除学员本人；
            // 池里只剩一个人时自动指定为实际教员（免选），状态直接 IN_PROGRESS
            for (const traineeId of studentIds) {
                const poolForTrainee = teacherIds.filter((id) => id !== traineeId);
                const autoInstructor = poolForTrainee.length === 1 ? poolForTrainee[0] : null;
                await client.query(
                    `INSERT INTO "simulator-record"
                        ("plan_id", "trainee_id", "available_teachers", "exercise_id", "exercise_snapshot",
                         "instructor_id", "status", "started_at")
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                    [
                        plan.id,
                        traineeId,
                        poolForTrainee,
                        exId,
                        ex.data || {},
                        autoInstructor,
                        autoInstructor ? "IN_PROGRESS" : "PENDING",
                        autoInstructor ? new Date() : null,
                    ]
                );
            }
            created.push(plan);
        }
        await client.query("COMMIT");
        return created;
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    } finally {
        client.release();
    }
}

// ---------- 查询（Read）----------
// 可选 start/end 过滤（'YYYY-MM-DD'）；返回计划 + 练习名 + 创建人 + 教员/学员姓名解析
async function listPlans({ start, end } = {}) {
    const conds = [];
    const params = [];
    if (start) { params.push(start); conds.push(`p."start_date" >= $${params.length}`); }
    if (end) { params.push(end); conds.push(`p."start_date" <= $${params.length}`); }
    const where = conds.length ? "WHERE " + conds.join(" AND ") : "";
    const { rows } = await pool.query(
        `SELECT p."id", p."name", p."start_date", p."end_date", p."status",
                p."exercise_id", e."name" AS "exercise_name",
                p."teachers", p."students",
                p."creater_id", u."name" AS "creater_name",
                p."created_at"
        FROM "simulator-plan" p
        JOIN "simulator-exercise" e ON e."id" = p."exercise_id"
        JOIN "user" u ON u."id" = p."creater_id"
        ${where}
        ORDER BY p."start_date", p."id"`,
        params
    );
    if (!rows.length) return rows;

    // id → 姓名解析（一次查全量用户，量小）
    const { rows: users } = await pool.query(`SELECT "id", "name", "is_instructor" FROM "user"`);
    const nameById = {};
    users.forEach((u) => (nameById[u.id] = u.name));
    rows.forEach((r) => {
        r.teacherNames = (r.teachers || []).map((id) => nameById[id] || `#${id}`);
        r.studentNames = (r.students || []).map((id) => nameById[id] || `#${id}`);
        // DATE 列本地格式化（toISOString 会按 UTC 减 8 小时导致日期差一天）
        const d = r.start_date;
        r.start_date = d
            ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
            : null;
    });
    return rows;
}

// ---------- 删除（Delete）----------
// 按日期清空当天计划（含按学员生成的记录）——重排某天时先清后建
async function removePlansByDate(date) {
    assertWritableDate(date); // 只能清空今天及以后的计划
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await client.query(
            `DELETE FROM "simulator-record" WHERE "plan_id" IN (SELECT "id" FROM "simulator-plan" WHERE "start_date" = $1)`,
            [date]
        );
        const { rowCount } = await client.query(`DELETE FROM "simulator-plan" WHERE "start_date" = $1`, [date]);
        await client.query("COMMIT");
        return rowCount;
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    } finally {
        client.release();
    }
}

// 按计划删除（先删记录再删计划，simulator-record.plan_id RESTRICT）
// onlyCreaterId 不为空 = 调用者只有「删除本人创建的计划」权限，必须校验计划创建人
async function removePlan(id, onlyCreaterId = null) {
    // 只有今天及以后的计划才允许删除（历史计划只读）
    const { rows: planRows } = await pool.query(
        `SELECT "start_date", "creater_id" FROM "simulator-plan" WHERE "id" = $1`,
        [id]
    );
    if (!planRows.length) return false;
    if (onlyCreaterId != null && planRows[0].creater_id !== onlyCreaterId) {
        throw new Error("只能删除本人创建的培训计划");
    }
    const d = planRows[0].start_date;
    const dateText = d
        ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
        : "";
    assertWritableDate(dateText);
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await client.query(`DELETE FROM "simulator-record" WHERE "plan_id" = $1`, [id]);
        const { rowCount } = await client.query(`DELETE FROM "simulator-plan" WHERE "id" = $1`, [id]);
        await client.query("COMMIT");
        return rowCount > 0;
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    } finally {
        client.release();
    }
}

module.exports = { createPlans, listPlans, removePlansByDate, removePlan };
