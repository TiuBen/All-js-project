// scripts/seed-role-permissions.js - 用当前权限目录（utils/permissions.js）的默认授权重置 role-permission 表
// 权限目录升级（旧编码 → 新编码，如 simulator.view → simulator.question.view）后执行一次：
// 5 个角色全部写回 DEFAULT_ROLE_PERMISSIONS（覆盖式 upsert），已有用户角色分配不受影响。
// 用法：node scripts/seed-role-permissions.js
const { Client } = require("pg");
const { ROLE_OPTIONS, DEFAULT_ROLE_PERMISSIONS, PERMISSIONS } = require("../utils/permissions");

const connectionString =
    process.env.E_TRAIN_DATABASE_URL || "postgresql://postgres:admin@127.0.0.1:5432/e_train";

async function main() {
    const client = new Client({ connectionString });
    await client.connect();

    for (const r of ROLE_OPTIONS) {
        const perms = DEFAULT_ROLE_PERMISSIONS[r.value] || [];
        await client.query(
            `INSERT INTO "role-permission" ("role", "permissions", "updated_at")
             VALUES ($1, $2::jsonb, CURRENT_TIMESTAMP)
             ON CONFLICT ("role") DO UPDATE
             SET "permissions" = EXCLUDED."permissions", "updated_at" = CURRENT_TIMESTAMP`,
            [r.value, JSON.stringify(perms)]
        );
        console.log(`[seed] ${r.value}（${r.label}）→ ${perms.length} 项权限`);
    }
    console.log(`权限目录共 ${PERMISSIONS.length} 项，已重置 5 个角色的默认授权`);

    await client.end();
}

main().catch((e) => {
    console.error("❌ 写入失败：", e.message);
    process.exit(1);
});
