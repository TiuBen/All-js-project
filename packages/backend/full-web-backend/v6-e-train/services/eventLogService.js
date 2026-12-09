// v6-e-train/services/eventLogService.js - 事件日志业务（「XX用户 登陆了」这类系统事件记录）
// 登录/退出/登录失败等事件统一写入 event-log 表（PG e_train 库），
// user_name 存姓名快照：用户删除后（user_id 被 SET NULL）日志仍可正常展示
// 字段名与 PG 列名（snake_case）原样进出
const pool = require("../config/pg");

// ---------- 新增（Create）----------
// 写一条事件；失败不影响主流程（调用方用 .catch(() => {}) 吞掉）
async function logEvent({ userId = null, userName, action, content, ip = null, detail = null }) {
    if (!userName || !action || !content) throw new Error("事件记录缺少必要字段");
    const { rows } = await pool.query(
        `INSERT INTO "event-log" ("user_id", "user_name", "action", "content", "ip", "detail")
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *`,
        [userId, userName, action, content, ip, detail]
    );
    return rows[0];
}

// ---------- 查询列表（Read）----------
// 分页 + 过滤（action 精确、keyword 对 content/user_name 模糊），按时间倒序；返回 { list, total }
async function listEvents({ page = 1, pageSize = 20, action, keyword } = {}) {
    const where = [];
    const params = [];
    if (action) {
        params.push(action);
        where.push(`"action" = $${params.length}`);
    }
    if (keyword) {
        params.push(`%${keyword}%`, `%${keyword}%`);
        const [a, b] = [params.length - 1, params.length];
        where.push(`("content" ILIKE $${a} OR "user_name" ILIKE $${b})`);
    }
    const whereSql = where.length ? " WHERE " + where.join(" AND ") : "";

    // 总数
    const { rows: countRows } = await pool.query(
        `SELECT COUNT(*)::int AS total FROM "event-log"${whereSql}`,
        params
    );
    const total = countRows[0].total;

    // 分页数据
    const limit = Math.min(Math.max(parseInt(pageSize, 10) || 20, 1), 100);
    const offset = (Math.max(parseInt(page, 10) || 1, 1) - 1) * limit;
    params.push(limit, offset);
    const { rows } = await pool.query(
        `SELECT * FROM "event-log"${whereSql}
        ORDER BY "created_at" DESC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
    );
    return { list: rows, total };
}

module.exports = { logEvent, listEvents };
