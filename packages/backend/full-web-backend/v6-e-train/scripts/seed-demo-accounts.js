// scripts/seed-demo-accounts.js - 初始化右上角「演示账号」登录凭证（幂等，可重复执行）
//
// 右上角下拉切换的 5 个演示账号统一密码 Test@123，登录账号写进 username：
//   超级管理员(admin) / 刘琦·培训主管(liuqi) / 刘国莲·教员(liuguolian)
//   / 沈宁·普通员工(shenning) / 蓝宇航·学员(lanyuhang)
// 「超级管理员」库里没有对应员工，不存在时新建一条普通用户（非教员）；
// 其余按姓名精确匹配已有用户，只补/重置登录凭证，不改其它资料。
//
// 用法：node scripts/seed-demo-accounts.js
// 连接串默认 postgres:admin@127.0.0.1:5432/e_train，可用 E_TRAIN_DATABASE_URL 覆盖
const { Client } = require('pg');
const { hash } = require('@node-rs/argon2');

const connectionString =
  process.env.E_TRAIN_DATABASE_URL ||
  'postgresql://postgres:admin@127.0.0.1:5432/e_train';

// 与前端 src/config/demoAccounts.js 保持一致（role 同步设置，避免 admin 因默认 EMPLOYEE 看不到「权限管理」）
const PASSWORD = 'Test@123';
const ACCOUNTS = [
  { name: '超级管理员', username: 'admin', createIfMissing: true, role: 'ADMIN' },
  { name: '刘琦', username: 'liuqi', role: 'TRAINING_MANAGER' },
  { name: '刘国莲', username: 'liuguolian', role: 'TEACHER' },
  { name: '沈宁', username: 'shenning', role: 'EMPLOYEE' },
  { name: '蓝宇航', username: 'lanyuhang', role: 'TRAINEE' },
];

async function main() {
  const client = new Client({ connectionString });
  await client.connect();

  const passwordHash = await hash(PASSWORD);

  for (const acc of ACCOUNTS) {
    // 按姓名找用户；「超级管理员」额外兼容已建好的 admin 账号（防重复创建）
    const { rows } = await client.query(
      acc.createIfMissing
        ? 'SELECT id, name FROM "user" WHERE name = $1 OR username = $2 LIMIT 1'
        : 'SELECT id, name FROM "user" WHERE name = $1 LIMIT 1',
      acc.createIfMissing ? [acc.name, acc.username] : [acc.name]
    );
    let user = rows[0];

    if (!user && acc.createIfMissing) {
      const { rows: inserted } = await client.query(
        `INSERT INTO "user" ("name", "username", "password_hash", "is_instructor", "is_active")
         VALUES ($1, $2, $3, false, true) RETURNING id, name`,
        [acc.name, acc.username, passwordHash]
      );
      user = inserted[0];
    }
    if (!user) {
      console.error(`❌ 找不到用户：${acc.name}（无法设置演示账号 ${acc.username}）`);
      await client.end();
      process.exit(1);
    }

    // username 唯一性校验：被别的用户占用就报错，不抢占
    const { rows: taken } = await client.query(
      'SELECT id, name FROM "user" WHERE "username" = $1 AND id <> $2',
      [acc.username, user.id]
    );
    if (taken.length) {
      console.error(`❌ 登录账号 ${acc.username} 已被 ${taken[0].name} 占用`);
      await client.end();
      process.exit(1);
    }

    await client.query(
      `UPDATE "user"
       SET "username" = $1, "password_hash" = $2, "role" = $3, "is_active" = true, "updated_at" = CURRENT_TIMESTAMP
       WHERE id = $4`,
      [acc.username, passwordHash, acc.role, user.id]
    );
    console.log(`✅ ${acc.name}（id=${user.id}）登录账号 = ${acc.username} / ${PASSWORD}，角色 = ${acc.role}`);
  }

  await client.end();
  console.log('演示账号初始化完成');
}

main().catch((e) => {
  console.error('❌ 初始化演示账号失败：', e.message);
  process.exit(1);
});
