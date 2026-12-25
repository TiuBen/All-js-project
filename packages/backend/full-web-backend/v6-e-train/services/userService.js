// v6-e-train/services/userService.js - 用户业务逻辑（PostgreSQL e_train 库）
// 字段名与 PG 列名（snake_case）原样进出；只做 user 单表 CRUD，不处理关联数据

const pool = require("../config/pg");
const { ROLES, isValidRole } = require("../utils/permissions");

// ---------- 查询（Read）----------
// 按关键词（姓名/电话/邮箱模糊匹配）+ 教员资格过滤查列表
async function listUsers({ keyword, is_instructor } = {}) {
    let sql = 'SELECT * FROM "user"';
    const where = [];
    const params = [];
    if (keyword) {
        params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
        const [a, b, c] = [params.length - 2, params.length - 1, params.length];
        where.push(`(name ILIKE $${a} OR phone ILIKE $${b} OR email ILIKE $${c})`);
    }
    if (is_instructor === true || is_instructor === "true") {
        where.push("is_instructor = true");
    } else if (is_instructor === false || is_instructor === "false") {
        where.push("is_instructor = false");
    }
    if (where.length) sql += " WHERE " + where.join(" AND ");
    sql += " ORDER BY created_at DESC";

    const { rows } = await pool.query(sql, params);
    return rows;
}

// 按 id 查单条
async function getUser(id) {
    const { rows } = await pool.query('SELECT * FROM "user" WHERE id = $1', [id]);
    return rows[0] || null;
}

// ---------- 新增（Create）----------
// 姓名必填；profile 支持对象（pg 自动序列化为 JSONB）
async function createUser(data) {
    if (!data.name) throw new Error("姓名不能为空");
    const role = data.role || ROLES.EMPLOYEE;
    if (!isValidRole(role)) throw new Error("角色不存在");
    const { rows } = await pool.query(
        `INSERT INTO "user" (name, gender, phone, email, profile, is_instructor, role)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *`,
        [
            data.name,
            data.gender || null,
            data.phone || null,
            data.email || null,
            data.profile || null,
            data.is_instructor === true || data.is_instructor === "true",
            role,
        ]
    );
    return rows[0];
}

// ---------- 更新（Update）----------
// 动态拼 SET：只更新传了的字段，updated_at 同步刷新
async function updateUser(id, data) {
    if ("role" in data && !isValidRole(data.role)) throw new Error("角色不存在");
    const cols = { name: "name", gender: "gender", phone: "phone", email: "email", profile: "profile", is_instructor: "is_instructor", role: "role" };
    const fields = [];
    const params = [];
    for (const [key, col] of Object.entries(cols)) {
        if (key in data) {
            params.push(data[key]);
            fields.push(`${col} = $${params.length}`);
        }
    }
    if (!fields.length) return getUser(id); // 没传任何字段，直接返回当前值
    fields.push(`updated_at = CURRENT_TIMESTAMP`);
    const { rows } = await pool.query(
        `UPDATE "user" SET ${fields.join(", ")} WHERE id = $${params.length + 1} RETURNING *`,
        [...params, id]
    );
    return rows[0] || null;
}

// ---------- 删除（Delete）----------
// 返回是否真的删了（id 不存在返回 false）
async function deleteUser(id) {
    const { rowCount } = await pool.query('DELETE FROM "user" WHERE id = $1', [id]);
    return rowCount > 0;
}

// ---------- 个人职业档案（Read）----------
// GET /api/users/profile：当前登录用户的档案中心聚合数据
// 培训/考试记录复用 simulator-record / theory-exam 业务表关联查询，不复制数据
// 结构：{ user, simulatorAsTrainee, simulatorAsInstructor, theoryAsTrainee, theoryAsInstructor, attention }
// DATE 列本地格式化（toISOString 会按 UTC 减 8 小时导致日期差一天）
function fmtDate(d) {
    return d
        ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
        : null;
}

async function getUserProfile(userId) {
    // 基本信息（不返回 password_hash 等敏感列）
    const { rows: uRows } = await pool.query(
        `SELECT "id", "name", "gender", "phone", "email", "profile", "is_instructor", "role",
                "username", "employee_no", "is_active", "created_at"
        FROM "user" WHERE "id" = $1`,
        [userId]
    );
    if (!uRows.length) return null;
    const user = uRows[0];
    user.created_at = fmtDate(user.created_at);

    // 模拟机培训（受训视角）：状态统计 + 最近记录（练习名/计划日期/教员/双方评价）
    const { rows: simRecs } = await pool.query(
        `SELECT r."id", r."status", r."started_at", r."completed_at",
                r."instructor_evaluation", r."trainee_evaluation",
                e."name" AS "exercise_name", p."start_date" AS "plan_date",
                u."name" AS "instructor_name"
        FROM "simulator-record" r
        JOIN "simulator-exercise" e ON e."id" = r."exercise_id"
        JOIN "simulator-plan" p ON p."id" = r."plan_id"
        LEFT JOIN "user" u ON u."id" = r."instructor_id"
        WHERE r."trainee_id" = $1
        ORDER BY r."id" DESC`,
        [userId]
    );
    const simStats = { total: simRecs.length, completed: 0, inProgress: 0, pending: 0, cancelled: 0 };
    simRecs.forEach((r) => {
        if (r.status === "COMPLETED") simStats.completed += 1;
        else if (r.status === "IN_PROGRESS") simStats.inProgress += 1;
        else if (r.status === "PENDING") simStats.pending += 1;
        else simStats.cancelled += 1;
        r.plan_date = fmtDate(r.plan_date);
    });

    // 模拟机带培（教员视角；非教员账号此列表为空）
    const { rows: taughtRecs } = await pool.query(
        `SELECT r."id", r."status", r."completed_at",
                r."instructor_evaluation", r."trainee_evaluation",
                e."name" AS "exercise_name", p."start_date" AS "plan_date",
                u."name" AS "trainee_name"
        FROM "simulator-record" r
        JOIN "simulator-exercise" e ON e."id" = r."exercise_id"
        JOIN "simulator-plan" p ON p."id" = r."plan_id"
        LEFT JOIN "user" u ON u."id" = r."trainee_id"
        WHERE r."instructor_id" = $1
        ORDER BY r."id" DESC`,
        [userId]
    );
    taughtRecs.forEach((r) => (r.plan_date = fmtDate(r.plan_date)));

    // 理论考试（受训视角）：统计 + 最近考试（试卷名取快照，原卷删除不影响历史展示）
    const { rows: theoryExams } = await pool.query(
        `SELECT "id", "status", "score", "started_at", "completed_at",
                "exercise_snapshot"->>'name' AS "exercise_name"
        FROM "theory-exam"
        WHERE "trainee_id" = $1
        ORDER BY "id" DESC`,
        [userId]
    );
    // 考试统计：完成数 / 平均分 / 通过率（>=60 分算通过，只统计已出分的考试）
    const scored = theoryExams.filter((e) => e.score != null);
    const passed = scored.filter((e) => Number(e.score) >= 60);
    const theoryStats = {
        total: theoryExams.length,
        completed: theoryExams.filter((e) => e.status === "COMPLETED").length,
        avgScore: scored.length
            ? Math.round((scored.reduce((s, e) => s + Number(e.score), 0) / scored.length) * 10) / 10
            : null,
        passRate: scored.length ? Math.round((passed.length / scored.length) * 100) : null,
    };

    // 理论监考（教员视角）
    const { rows: theoryInvigilated } = await pool.query(
        `SELECT e."id", e."status", e."score", e."completed_at",
               "exercise_snapshot"->>'name' AS "exercise_name", u."name" AS "trainee_name"
        FROM "theory-exam" e
        LEFT JOIN "user" u ON u."id" = e."trainee_id"
        WHERE e."instructor_id" = $1
        ORDER BY e."id" DESC`,
        [userId]
    );

    // 需要关注：未完成的培训/考试任务（PENDING 或进行中）
    const attention = {
        pendingSimulator: simStats.pending + simStats.inProgress,
        pendingTheory: theoryExams.filter((e) => e.status === "PENDING" || e.status === "IN_PROGRESS").length,
    };

    return {
        user,
        simulatorAsTrainee: { stats: simStats, records: simRecs.slice(0, 10) },
        simulatorAsInstructor: {
            total: taughtRecs.length,
            records: taughtRecs.slice(0, 10),
        },
        theoryAsTrainee: { stats: theoryStats, exams: theoryExams.slice(0, 10) },
        theoryAsInstructor: { total: theoryInvigilated.length, exams: theoryInvigilated.slice(0, 10) },
        attention,
    };
}

// ---------- 我的任务统计（Read，Prisma）----------
// 工作台 TaskList：当前用户四类任务的「未完成 / 总计」，全部按「计划」为统计粒度：
//   - 模拟机培训计划：我参与的计划（teachers / students 任一包含我）；
//       未完成 = 该计划存在未完成记录（非 CANCELLED 且 status != COMPLETED）
//   - 模拟机教员：teachers 包含我的计划（我的教员角色）；未完成判定同上
//   - 模拟机学员：students 包含我的计划（我的学员角色）；未完成判定同上
//   - 理论考试：本人作为考生的考试（不含 VOIDED 作废），未完成 = 状态未到 COMPLETED
// 这种「数组字段包含 + 关联记录聚合」用 Prisma 取数后在内存里聚合，
// 比手写 FILTER/COUNT SQL 直观得多；计划量级小（按人查），不存在性能问题
const prisma = require("../config/prisma");

async function getUserTaskStats(userId) {
    // 一次取出我参与的计划 + 各自的记录状态，内存聚合
    const plans = await prisma.simulatorPlan.findMany({
        where: { OR: [{ teachers: { has: userId } }, { students: { has: userId } }] },
        select: {
            id: true,
            teachers: true,
            students: true,
            records: { where: { status: { not: "CANCELLED" } }, select: { status: true } },
        },
    });
    // 计划未完成 = 存在未完成（未到 COMPLETED）的非取消记录
    const isUndone = (p) => p.records.some((r) => r.status !== "COMPLETED");
    const asInstructor = plans.filter((p) => p.teachers.includes(userId));
    const asTrainee = plans.filter((p) => p.students.includes(userId));

    const [theoryTotal, theoryUndone] = await Promise.all([
        prisma.theoryExam.count({ where: { traineeId: userId, status: { not: "VOIDED" } } }),
        prisma.theoryExam.count({
            where: { traineeId: userId, status: { in: ["PENDING", "IN_PROGRESS"] } },
        }),
    ]);

    return {
        simulatorPlans: {
            undone: plans.filter(isUndone).length,
            total: plans.length,
        },
        simulatorInstructor: {
            undone: asInstructor.filter(isUndone).length,
            total: asInstructor.length,
        },
        simulatorTrainee: {
            undone: asTrainee.filter(isUndone).length,
            total: asTrainee.length,
        },
        theoryExam: { undone: theoryUndone, total: theoryTotal },
    };
}

module.exports = { listUsers, getUser, createUser, updateUser, deleteUser, getUserProfile, getUserTaskStats };
