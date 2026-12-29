// v6-e-train/services/simulatorCategoryService.js - 模拟机练习库树业务逻辑（PG e_train）
// simulator-exercise 一张表同时承担目录与练习内容：node_type = FOLDER 目录 / FILE 练习（叶子，带 data）
// 层级约定（后端强制）：
//   顶层 FOLDER = 年份目录 → 其子级 FOLDER = 月份 → 月份下只能挂 FILE 练习（如 FX-261201）
//   年份目录下只能新建月份目录（FOLDER）；月份目录下只能新建练习（FILE）；目录可新建同级
//   练习（FILE）是叶子：不允许在任何练习下新建子级；内容存自身 data 字段
//   所有节点均可重命名 / 上移下移（sort_order）/ 复制 / 删除（删除仅限无子级的节点）
//   换父（跨层级移动）：一律拒绝，parent_id 不接受修改

const pool = require("../config/pg");
const { assertTreeCrud } = require("../utils/treeCrudPolicy");

// ---------- 查询树（Read）----------
// 平铺查出后内存组树：按 sort_order 排序，children 嵌套返回（FILE 节点带 data）
async function listTree() {
    const { rows } = await pool.query(
        `SELECT "id", "name", "node_type", "parent_id", "data", "sort_order",
                "creater_id", "created_at", "updated_at"
        FROM "simulator-exercise" ORDER BY sort_order, name`
    );
    const byId = {};
    rows.forEach((r) => {
        // 练习节点 data.exerciseNo 永远等于节点 name
        const data =
            r.node_type === "FILE" && r.data && typeof r.data === "object" && !Array.isArray(r.data)
                ? { ...r.data, exerciseNo: r.name }
                : r.data;
        byId[r.id] = { ...r, data, children: [] };
    });
    const tree = [];
    for (const r of rows) {
        if (r.parent_id && byId[r.parent_id]) byId[r.parent_id].children.push(byId[r.id]);
        else tree.push(byId[r.id]); // parent 不存在或为顶层，兜底挂到根
    }
    return tree;
}

// 按 id 查单条
async function getNode(id) {
    const { rows } = await pool.query('SELECT * FROM "simulator-exercise" WHERE id = $1', [id]);
    return rows[0] || null;
}

// ---------- 新增（Create）----------
// node_type：FOLDER 目录 / FILE 练习（由前端按挂载位置决定：月份下新建 = FILE）
// 规则：练习必须挂在月份目录下；年份下只能挂月份目录；目录可新建同级（年份下新建月份）；练习是叶子不能再挂子级
// creater_id 必填（控制器从登录 Session 取）
async function createCategory(data, user) {
    if (!data.name || !String(data.name).trim()) throw new Error("名称不能为空");
    if (!data.creater_id) throw new Error("无法确定创建人，请先登录");

    const nodeType = data.node_type === "FILE" ? "FILE" : "FOLDER";

    // 角色策略检查（写库前）：创建无父级的顶级目录仅超级管理员；教员仅可创建练习
    assertTreeCrud(user, "create", { kind: nodeType, isTopLevel: !data.parent_id });

    // 顶层：只允许新建年份目录（FOLDER）
    if (!data.parent_id) {
        if (nodeType === "FILE") throw new Error("练习必须挂在月份目录下");
        const { rows: last } = await pool.query(
            'SELECT COALESCE(MAX("sort_order"), 0) AS max FROM "simulator-exercise" WHERE parent_id IS NULL'
        );
        const { rows } = await pool.query(
            `INSERT INTO "simulator-exercise" ("name", "node_type", "parent_id", "sort_order", "creater_id")
            VALUES ($1, 'FOLDER', NULL, $2, $3) RETURNING *`,
            [String(data.name).trim(), last[0].max + 1, data.creater_id]
        );
        return rows[0];
    }

    const parent = await getNode(data.parent_id);
    if (!parent) throw new Error("父目录不存在");
    if (parent.node_type !== "FOLDER") throw new Error("只能挂在目录（FOLDER）下，练习是叶子节点");
    if (parent.parent_id === null) {
        // 年份目录下只能新建月份目录（FOLDER），不允许直接挂练习
        if (nodeType !== "FOLDER") throw new Error("年份目录下只能新建月份目录");
    } else if (nodeType !== "FILE") {
        // 月份目录下只能新建练习（FILE）
        throw new Error("月份目录下只能新建练习");
    }

    const { rows: last } = await pool.query(
        'SELECT COALESCE(MAX("sort_order"), 0) AS max FROM "simulator-exercise" WHERE parent_id = $1',
        [parent.id]
    );
    const { rows } = await pool.query(
        `INSERT INTO "simulator-exercise" ("name", "node_type", "parent_id", "sort_order", "creater_id")
        VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [String(data.name).trim(), nodeType, parent.id, last[0].max + 1, data.creater_id]
    );
    return rows[0];
}

// ---------- 更新（Update）----------
// 只接受 name / sort_order（上移下移 = 改 sort_order）；换父一律拒绝
async function updateCategory(id, data, user) {
    const current = await getNode(id);
    if (!current) return null;

    // 角色策略检查（写库前）：重命名/上移下移（改 sort_order）统一按 update 校验
    assertTreeCrud(user, "update", {
        kind: current.node_type,
        isTopLevel: current.parent_id === null,
    });

    if ("parent_id" in data && (data.parent_id || null) !== current.parent_id) {
        throw new Error("不允许移动节点（换父已被禁止）");
    }

    const name = "name" in data ? data.name : current.name;
    if (!name || !String(name).trim()) throw new Error("名称不能为空");
    const sortOrder = "sort_order" in data ? Number(data.sort_order) : current.sort_order;
    if (!Number.isInteger(sortOrder)) throw new Error("sort_order 必须是整数");

    const trimmed = String(name).trim();
    const { rows } = await pool.query(
        `UPDATE "simulator-exercise"
        SET "name" = $1, "sort_order" = $2,
            "data" = CASE WHEN "node_type" = 'FILE' AND "data" IS NOT NULL
                THEN jsonb_set("data", '{exerciseNo}', to_jsonb($1::text), true)
                ELSE "data" END,
            "updated_at" = CURRENT_TIMESTAMP
        WHERE "id" = $3 RETURNING *`,
        [trimmed, sortOrder, id]
    );
    return rows[0] || null;
}

// ---------- 删除（Delete）----------
// 有子级时拒绝（防误删整棵子树）；叶子（含带内容的练习）可直接删
async function deleteCategory(id, user) {
    const current = await getNode(id);
    if (!current) return null;

    // 角色策略检查（写库前）：删除的节点类型/层级决定角色是否允许
    assertTreeCrud(user, "delete", {
        kind: current.node_type,
        isTopLevel: current.parent_id === null,
    });

    const { rows: children } = await pool.query(
        'SELECT 1 FROM "simulator-exercise" WHERE parent_id = $1 LIMIT 1',
        [id]
    );
    if (children.length) throw new Error("该节点下还有子级，请先删除子级");

    const { rowCount } = await pool.query('DELETE FROM "simulator-exercise" WHERE id = $1', [id]);
    return rowCount > 0;
}

// ---------- 复制（Copy）----------
// 递归复制整棵子树（node_type 与 data 原样带走），顶层副本名加「-副本」后缀，
// 插到原节点后面（同父下重排 sort_order 1..n）
async function copyCategory(id, user) {
    const orig = await getNode(id);
    if (!orig) return null;

    // 角色策略检查（写库前）：复制目录/练习按被复制节点类型与层级校验
    assertTreeCrud(user, "copy", {
        kind: orig.node_type,
        isTopLevel: orig.parent_id === null,
    });

    // 递归复制子树（内部保持原 sort_order，最后统一重排同级）
    async function copySubtree(node, parentId) {
        // 练习副本的 data.exerciseNo 同步为副本节点名
        const nodeData =
            node.node_type === "FILE" && node.data && typeof node.data === "object" && !Array.isArray(node.data)
                ? { ...node.data, exerciseNo: node.name }
                : node.data;
        const { rows } = await pool.query(
            `INSERT INTO "simulator-exercise" ("name", "node_type", "parent_id", "data", "sort_order", "creater_id")
            VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
            [node.name, node.node_type, parentId, nodeData, node.sort_order, orig.creater_id]
        );
        const copy = rows[0];
        const { rows: kids } = await pool.query(
            'SELECT * FROM "simulator-exercise" WHERE parent_id = $1 ORDER BY sort_order, created_at',
            [node.id]
        );
        for (const kid of kids) await copySubtree(kid, copy.id);
        return copy;
    }

    const copy = await copySubtree(orig, orig.parent_id);
    // 顶层副本改名
    const topName = `${orig.name}-副本`;
    await pool.query(
        `UPDATE "simulator-exercise"
        SET "name" = $1,
            "data" = CASE WHEN "node_type" = 'FILE' AND "data" IS NOT NULL
                THEN jsonb_set("data", '{exerciseNo}', to_jsonb($1::text), true)
                ELSE "data" END,
            "updated_at" = CURRENT_TIMESTAMP
        WHERE id = $2`,
        [topName, copy.id]
    );

    // 同父兄弟按 (sort_order, created_at) 排序后重排 1..n，副本插到原节点后面
    const { rows: siblings } = await pool.query(
        'SELECT id, sort_order FROM "simulator-exercise" WHERE parent_id = $1 ORDER BY sort_order, created_at',
        [orig.parent_id]
    );
    const order = siblings.filter((s) => s.id !== copy.id).map((s) => s.id);
    order.splice(order.indexOf(orig.id) + 1, 0, copy.id); // 副本紧跟原节点
    for (let i = 0; i < order.length; i++) {
        await pool.query(
            'UPDATE "simulator-exercise" SET "sort_order" = $1, "updated_at" = CURRENT_TIMESTAMP WHERE id = $2',
            [i + 1, order[i]]
        );
    }

    return getNode(copy.id);
}

module.exports = { listTree, createCategory, updateCategory, deleteCategory, copyCategory, getNode };
