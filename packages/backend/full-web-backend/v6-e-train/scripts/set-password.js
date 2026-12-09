// scripts/set-password.js - 给用户设置登录账号与密码（Argon2id）
// howto.md 不提供公开注册：账号密码由管理员初始化，本脚本就是初始化入口
//
// 用法：node scripts/set-password.js <姓名或用户UUID> <登录账号> <登录密码>
//   登录账号写入 username（后续也可改写 employee_no 用工号登录）
// 示例：node scripts/set-password.js 张三 zhangsan Passw0rd!
const { Client } = require('pg');
const { hash } = require('@node-rs/argon2');

const connectionString =
  process.env.E_TRAIN_DATABASE_URL ||
  'postgresql://postgres:admin@127.0.0.1:5432/e_train';

async function main() {
  const [, , target, username, password] = process.argv;
  if (!target || !username || !password) {
    console.log('用法：node scripts/set-password.js <姓名或用户UUID> <登录账号> <登录密码>');
    process.exit(1);
  }

  const client = new Client({ connectionString });
  await client.connect();

  // 支持按姓名（精确）或 UUID 找用户
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target);
  const { rows } = await client.query(
    isUuid ? 'SELECT id, name FROM "user" WHERE id = $1' : 'SELECT id, name FROM "user" WHERE name = $1',
    [target]
  );
  if (!rows.length) {
    console.error(`❌ 找不到用户：${target}`);
    await client.end();
    process.exit(1);
  }
  const user = rows[0];

  // Argon2id 哈希（@node-rs/argon2 默认即 argon2id）
  const passwordHash = await hash(password);

  // 登录账号唯一性校验（被别人占用时提示，不覆盖）
  const { rows: taken } = await client.query(
    'SELECT id, name FROM "user" WHERE "username" = $1 AND id <> $2',
    [username, user.id]
  );
  if (taken.length) {
    console.error(`❌ 登录账号 ${username} 已被 ${taken[0].name} 占用`);
    await client.end();
    process.exit(1);
  }

  await client.query(
    'UPDATE "user" SET "username" = $1, "password_hash" = $2, "is_active" = true, "updated_at" = CURRENT_TIMESTAMP WHERE id = $3',
    [username, passwordHash, user.id]
  );
  console.log(`✅ 已设置：${user.name}（${user.id}）登录账号 = ${username}`);
  await client.end();
}

main().catch((e) => {
  console.error('❌ 设置失败：', e.message);
  process.exit(1);
});
