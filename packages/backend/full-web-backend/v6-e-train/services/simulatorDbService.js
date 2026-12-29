// v6-e-train/services/simulatorDbService.js - 模拟机练习内容业务逻辑（PG e_train）
// 新模型：练习内容就是 simulator-exercise 里 node_type='FILE' 节点自身的 data 字段，
// 不再有独立的 simulator-db 表 —— 这里的 CRUD 都是对练习节点的 data 读写
// 「删除」= 清空内容（data 置 NULL，节点保留，表单还原空白）

const pool = require("../config/pg");
const { assertTreeCrud } = require("../utils/treeCrudPolicy");

// 行 → 旧响应形态（category_id = 节点的 parent_id，兼容前端字段命名）
// data.exerciseNo 永远等于节点 name（练习编号即树节点名，不信任 data 里存的旧值）
function toLegacyRow(r) {
    const { name, ...rest } = r;
    let data = rest.data;
    if (name && data && typeof data === "object" && !Array.isArray(data)) {
        data = { ...data, exerciseNo: name };
    }
    return { ...rest, data, category_id: rest.parent_id };
}

// ---------- 查询（Read）----------
// 传 category_id（练习节点 id）→ 返回该练习内容（数组包一条）；不传 → 全部练习节点（新→旧）
async function listDb(categoryId) {
    if (categoryId) {
        const { rows } = await pool.query(
            `SELECT "id", "name", "parent_id", "data", "creater_id", "created_at", "updated_at"
            FROM "simulator-exercise" WHERE "id" = $1 AND "node_type" = 'FILE'`,
            [categoryId]
        );
        return rows.map(toLegacyRow);
    }
    const { rows } = await pool.query(
        `SELECT "id", "name", "parent_id", "data", "creater_id", "created_at", "updated_at"
        FROM "simulator-exercise" WHERE "node_type" = 'FILE' ORDER BY "updated_at" DESC`
    );
    return rows.map(toLegacyRow);
}

// 按 id 查单条
async function getDb(id) {
    const { rows } = await pool.query(
        `SELECT "id", "name", "parent_id", "data", "creater_id", "created_at", "updated_at"
        FROM "simulator-exercise" WHERE "id" = $1 AND "node_type" = 'FILE'`,
        [id]
    );
    return rows[0] ? toLegacyRow(rows[0]) : null;
}

// ---------- 更新（Update）----------
// 更新练习节点内容（data 必须是对象，允许 null = 清空）
async function updateDb(id, data, user) {
    if (data !== null && (data === undefined || typeof data !== "object" || Array.isArray(data))) {
        throw new Error("data 必须是对象");
    }
    // 写库前角色策略校验：练习内容更新 = FILE update（管理员/培训主管/教员允许）
    assertTreeCrud(user, "update", { kind: "FILE" });
    const { rows: curRows } = await pool.query(
        `SELECT "name" FROM "simulator-exercise" WHERE "id" = $1 AND "node_type" = 'FILE'`,
        [id]
    );
    if (!curRows.length) return null;
    // 保存时练习编号同步为节点 name：data.exerciseNo 有值就用它改名，否则沿用节点原 name
    const rawNo = data && typeof data.exerciseNo === "string" ? data.exerciseNo.trim() : "";
    const nodeName = rawNo || curRows[0].name;
    const payload = data === null ? null : { ...data, exerciseNo: nodeName };
    const { rows } = await pool.query(
        `UPDATE "simulator-exercise" SET "name" = $1, "data" = $2, "updated_at" = CURRENT_TIMESTAMP
        WHERE "id" = $3 AND "node_type" = 'FILE' RETURNING "id", "name", "parent_id", "data", "creater_id", "updated_at"`,
        [nodeName, payload, id]
    );
    return rows[0] ? toLegacyRow(rows[0]) : null;
}

// ---------- 删除（Delete）----------
// 清空练习内容（data 置 NULL，节点保留）
async function removeDb(id, user) {
    // 写库前角色策略校验：清空练习内容 = FILE delete（管理员/培训主管/教员允许）
    assertTreeCrud(user, "delete", { kind: "FILE" });
    const { rowCount } = await pool.query(
        `UPDATE "simulator-exercise" SET "data" = NULL, "updated_at" = CURRENT_TIMESTAMP
        WHERE "id" = $1 AND "node_type" = 'FILE'`,
        [id]
    );
    return rowCount > 0;
}

module.exports = { listDb, getDb, updateDb, removeDb };
