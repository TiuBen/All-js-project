// v6-e-train/services/simulatorDbService.js - 模拟机练习内容库业务逻辑（PG e_train）
// simulator-db：挂在目录节点（simulator-category）下的练习内容记录，按条存储并记录创建人
// 与 simulator-category 的关联：category_id 外键（目录删除时级联删除练习内容）

const pool = require("../config/pg");
const { getCategory } = require("./simulatorCategoryService");

// ---------- 查询（Read）----------
// 按目录查练习内容记录（新→旧排序）；不传 category_id 时查全部
async function listDb(categoryId) {
    if (categoryId) {
        const { rows } = await pool.query(
            'SELECT * FROM "simulator-db" WHERE "category_id" = $1 ORDER BY "created_at" DESC',
            [categoryId]
        );
        return rows;
    }
    const { rows } = await pool.query('SELECT * FROM "simulator-db" ORDER BY "created_at" DESC');
    return rows;
}

// 按 id 查单条
async function getDb(id) {
    const { rows } = await pool.query('SELECT * FROM "simulator-db" WHERE "id" = $1', [id]);
    return rows[0] || null;
}

// ---------- 新增（Create）----------
// category_id 必须是已存在的目录；data 必须是对象；creater_id 必须是已存在的用户
async function createDb({ category_id, data, creater_id }) {
    if (!category_id) throw new Error("缺少目录 id");
    if (data === undefined || data === null || typeof data !== "object" || Array.isArray(data)) {
        throw new Error("data 必须是对象");
    }
    if (!creater_id) throw new Error("无法确定创建人，请先登录");

    const category = await getCategory(category_id);
    if (!category) throw new Error("目录不存在");

    const { rows: users } = await pool.query('SELECT 1 FROM "user" WHERE "id" = $1', [creater_id]);
    if (!users.length) throw new Error("创建人用户不存在");

    const { rows } = await pool.query(
        'INSERT INTO "simulator-db" ("category_id", "data", "creater_id") VALUES ($1, $2, $3) RETURNING *',
        [category_id, data, creater_id]
    );
    return rows[0];
}

// ---------- 更新（Update）----------
// 只更新 data（目录关联与创建人不可变）
async function updateDb(id, data) {
    if (data === undefined || data === null || typeof data !== "object" || Array.isArray(data)) {
        throw new Error("data 必须是对象");
    }
    const { rows } = await pool.query(
        'UPDATE "simulator-db" SET "data" = $1, "updated_at" = CURRENT_TIMESTAMP WHERE "id" = $2 RETURNING *',
        [data, id]
    );
    return rows[0] || null;
}

// ---------- 删除（Delete）----------
async function removeDb(id) {
    const { rowCount } = await pool.query('DELETE FROM "simulator-db" WHERE "id" = $1', [id]);
    return rowCount > 0;
}

module.exports = { listDb, getDb, createDb, updateDb, removeDb };
