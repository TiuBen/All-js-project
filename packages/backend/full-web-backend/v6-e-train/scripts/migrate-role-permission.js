// scripts/migrate-role-permission.js - 老库升级脚本（幂等）：加 User.role + role-permission 表 + 默认授权
// 已有数据不清空：
//   1. ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "role" TEXT NOT NULL DEFAULT 'EMPLOYEE'
//   2. CREATE TABLE IF NOT EXISTS "role-permission"
//   3. 写入 5 个角色的默认权限（已存在不覆盖）
//   4. 给演示账号补初始角色：admin→ADMIN、liuqi→TRAINING_MANAGER、liuguolian→TEACHER（按 username 匹配）
// 用法：node scripts/migrate-role-permission.js
const { Client } = require('pg');
const { ROLE_OPTIONS, DEFAULT_ROLE_PERMISSIONS } = require('../utils/permissions');

const connectionString =
  process.env.E_TRAIN_DATABASE_URL ||
  'postgresql://postgres:admin@127.0.0.1:5432/e_train';

async function main() {
  const client = new Client({ connectionString });
  await client.connect();

  await client.query(
    `ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "role" TEXT NOT NULL DEFAULT 'EMPLOYEE'`
  );
  await client.query(
    `CREATE TABLE IF NOT EXISTS "role-permission" (
      "id"          SERIAL PRIMARY KEY,
      "role"        TEXT NOT NULL UNIQUE,
      "permissions" JSONB NOT NULL DEFAULT '[]'::jsonb,
      "updated_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`
  );

  for (const r of ROLE_OPTIONS) {
    const defaults = DEFAULT_ROLE_PERMISSIONS[r.value] || [];
    await client.query(
      `INSERT INTO "role-permission" ("role", "permissions")
       VALUES ($1, $2::jsonb)
       ON CONFLICT ("role") DO NOTHING`,
      [r.value, JSON.stringify(defaults)]
    );
  }

  // 演示账号初始角色（只更新仍是默认 EMPLOYEE 的，避免覆盖管理员之后手工调整）
  const assignments = [
    ['ADMIN', 'admin'],
    ['TRAINING_MANAGER', 'liuqi'],
    ['TEACHER', 'liuguolian'],
    ['TRAINEE', 'lanyuhang'],
  ];
  for (const [role, username] of assignments) {
    const { rowCount } = await client.query(
      `UPDATE "user" SET "role" = $1, "updated_at" = CURRENT_TIMESTAMP
       WHERE "username" = $2 AND "role" = 'EMPLOYEE'`,
      [role, username]
    );
    if (rowCount) console.log(`角色分配：${username} → ${role}`);
  }

  const { rows } = await client.query(
    `SELECT "role", COUNT(*)::int AS n FROM "user" GROUP BY "role" ORDER BY "role"`
  );
  console.log('当前用户角色分布：', rows.map((r) => `${r.role}=${r.n}`).join(', '));
  const { rows: rp } = await client.query(
    `SELECT "role", jsonb_array_length("permissions") AS n FROM "role-permission" ORDER BY "role"`
  );
  console.log('role-permission：', rp.map((r) => `${r.role}(${r.n})`).join(', '));

  await client.end();
  console.log('迁移完成');
}

main().catch((e) => {
  console.error('❌ 迁移失败：', e.message);
  process.exit(1);
});
