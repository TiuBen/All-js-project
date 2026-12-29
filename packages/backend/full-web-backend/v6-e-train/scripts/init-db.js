// scripts/init-db.js - e_train 数据库初始化（PG 直连，Prisma 之外的等价 DDL 实现）
//
// 与 prisma/schema.prisma（howto.md 模拟机 3 表方案 + 自增 Int 主键）逐字段对齐：
//   user / event-log / theory-category / theory-db / theory-exercise /
//   theory-exercise-question / theory-exam / theory-exam-answer /
//   simulator-exercise / simulator-plan / simulator-record /
//   simulator-trainee-evaluation / simulator-instructor-evaluation
//
// user 数据回灌：表为空时从 scripts/user-backup.json 导入（旧 UUID 库迁移时导出的
// 姓名/性别/教员资格/登录凭证快照），登录凭证（username/password_hash）原样保留
//
// 运行：node scripts/init-db.js
// 连接串默认 postgres:admin@127.0.0.1:5432/e_train，可用 E_TRAIN_DATABASE_URL 覆盖
const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

const connectionString =
  process.env.E_TRAIN_DATABASE_URL ||
  'postgresql://postgres:admin@127.0.0.1:5432/e_train';

const USER_BACKUP = path.join(__dirname, 'user-backup.json');
const { ROLE_OPTIONS, DEFAULT_ROLE_PERMISSIONS } = require('../utils/permissions');

// ---- DDL（与 schema.prisma 对齐；主键统一自增 Int，enum 与 Prisma 同名） ----
const DDL = `
-- user：教员与学员共用一张表（is_instructor 是教员资格标记，不是互斥角色）
CREATE TABLE IF NOT EXISTS "user" (
  "id"            SERIAL PRIMARY KEY,
  "name"          TEXT NOT NULL,                   -- 姓名
  "gender"        TEXT,                            -- 性别：男/女
  "phone"         TEXT UNIQUE,                     -- 电话
  "email"         TEXT UNIQUE,                     -- 邮箱
  "profile"       JSONB,                           -- 个人扩展信息（头像、简介等）
  "is_instructor" BOOLEAN NOT NULL DEFAULT false,  -- 是否具备教员资格
  "role"          TEXT NOT NULL DEFAULT 'EMPLOYEE', -- 系统角色（RBAC）：ADMIN/TRAINING_MANAGER/TEACHER/EMPLOYEE/TRAINEE
  "username"      TEXT,                            -- 登录账号（与员工编号二选一即可登录）
  "employee_no"   TEXT,                            -- 员工编号
  "password_hash" TEXT,                            -- Argon2id 密码哈希（空 = 未设置密码）
  "is_active"     BOOLEAN NOT NULL DEFAULT true,   -- 停用后禁止登录
  "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- event-log：系统事件日志（XX用户 登陆了 这类事件，前端时间线展示）
-- user_id 外键 ON DELETE SET NULL：用户删除后日志保留，靠 user_name 快照继续展示
CREATE TABLE IF NOT EXISTS "event-log" (
  "id"         SERIAL PRIMARY KEY,
  "user_id"    INT REFERENCES "user"("id") ON DELETE SET NULL,
  "user_name"  TEXT NOT NULL,                     -- 操作人姓名快照
  "action"     TEXT NOT NULL,                     -- 动作标识：login / logout / login_failed …
  "content"    TEXT NOT NULL,                     -- 展示文本：「张三 登陆了系统」
  "ip"         TEXT,
  "detail"     JSONB,                             -- 扩展信息（userAgent 等）
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "event-log_created_at_idx" ON "event-log"("created_at");
CREATE INDEX IF NOT EXISTS "event-log_user_id_created_at_idx" ON "event-log"("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "event-log_action_created_at_idx" ON "event-log"("action", "created_at");

-- theory-category：理论题库目录树（执照题库/地方题库 → 部分 → 大类，自引用邻接表）
CREATE TABLE IF NOT EXISTS "theory-category" (
  "id"         SERIAL PRIMARY KEY,
  "name"       TEXT NOT NULL,
  "parent_id"  INT REFERENCES "theory-category"("id") ON DELETE RESTRICT,
  "tree_type"  "CategoryTreeType" NOT NULL DEFAULT 'LOCAL', -- 顶层：执照题库=LICENSE / 地方题库=LOCAL
  "sort_order" INT NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "theory-category_parent_id_sort_order_idx" ON "theory-category"("parent_id", "sort_order");
CREATE INDEX IF NOT EXISTS "theory-category_tree_type_idx" ON "theory-category"("tree_type");

-- theory-db：理论题库原始题目（题库可持续更新，历史考试靠快照保真）
CREATE TABLE IF NOT EXISTS "theory-db" (
  "id"          SERIAL PRIMARY KEY,
  "content"     TEXT NOT NULL,                    -- 题干（单选/多选题干后拼选项行，判断题仅题干）
  "type"        "QuestionType" NOT NULL,          -- 单选/多选/填空/问答/判断
  "answer"      TEXT NOT NULL,                    -- 标准答案（多选存 "A,B,C"，判断存 T/F）
  "explain"     TEXT,                             -- 答案解析
  "exam_no"     TEXT,                             -- 原题库试题编号（V0-atctiku 导入去重用）
  "category_id" INT REFERENCES "theory-category"("id") ON DELETE RESTRICT, -- 所属目录（被题目引用禁止删除）
  "is_active"   BOOLEAN NOT NULL DEFAULT true,    -- 软删除，避免破坏已有试卷
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "theory-db_category_id_idx" ON "theory-db"("category_id");
CREATE INDEX IF NOT EXISTS "theory-db_exam_no_idx" ON "theory-db"("exam_no");
CREATE INDEX IF NOT EXISTS "theory-db_is_active_idx" ON "theory-db"("is_active");

-- theory-exercise：理论试卷（一套试卷 = 若干题目关联）
CREATE TABLE IF NOT EXISTS "theory-exercise" (
  "id"            SERIAL PRIMARY KEY,
  "name"          TEXT NOT NULL,
  "description"   TEXT,
  "created_by_id" INT NOT NULL REFERENCES "user"("id") ON DELETE RESTRICT,
  "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "theory-exercise_created_by_id_idx" ON "theory-exercise"("created_by_id");

-- theory-exercise-question：试卷-题目关联（每题独立顺序/分值，替代原 source 数组）
CREATE TABLE IF NOT EXISTS "theory-exercise-question" (
  "id"          SERIAL PRIMARY KEY,
  "exercise_id" INT NOT NULL REFERENCES "theory-exercise"("id") ON DELETE CASCADE,
  "question_id" INT NOT NULL REFERENCES "theory-db"("id") ON DELETE RESTRICT,
  "sort_order"  INT NOT NULL DEFAULT 0,           -- 同一试卷内按位置排序（同一题可出现多次）
  "score"       NUMERIC(8,2) NOT NULL DEFAULT 0,  -- 每道题独立分值
  UNIQUE ("exercise_id", "sort_order")
);
CREATE INDEX IF NOT EXISTS "theory-exercise-question_question_id_idx" ON "theory-exercise-question"("question_id");

-- theory-exam：理论考试实际记录（开始考试时保存整套试卷快照，题库更新不影响历史考试）
CREATE TABLE IF NOT EXISTS "theory-exam" (
  "id"                SERIAL PRIMARY KEY,
  "exercise_id"       INT REFERENCES "theory-exercise"("id") ON DELETE SET NULL, -- 原试卷引用（试卷删除置空，靠快照保留）
  "exercise_snapshot" JSONB NOT NULL,               -- 试卷级快照（名称/题目数量等；每题内容在 answer 表）
  "trainee_id"        INT NOT NULL REFERENCES "user"("id") ON DELETE RESTRICT,
  "instructor_id"     INT NOT NULL REFERENCES "user"("id") ON DELETE RESTRICT,
  "status"            "TheoryExamStatus" NOT NULL DEFAULT 'PENDING',
  "score"             NUMERIC(8,2),
  "started_at"        TIMESTAMP(3),
  "completed_at"      TIMESTAMP(3),
  "created_at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "theory-exam_trainee_id_created_at_idx" ON "theory-exam"("trainee_id", "created_at");
CREATE INDEX IF NOT EXISTS "theory-exam_instructor_id_created_at_idx" ON "theory-exam"("instructor_id", "created_at");
CREATE INDEX IF NOT EXISTS "theory-exam_exercise_id_idx" ON "theory-exam"("exercise_id");

-- theory-exam-answer：考试每题作答 + 题目快照（标准答案只能由后端写入，不能返回给答题中的学员）
CREATE TABLE IF NOT EXISTS "theory-exam-answer" (
  "id"                SERIAL PRIMARY KEY,
  "exam_id"           INT NOT NULL REFERENCES "theory-exam"("id") ON DELETE CASCADE,
  "question_id"       INT REFERENCES "theory-db"("id") ON DELETE SET NULL, -- 原题引用，仅追溯用
  "sort_order"        INT NOT NULL DEFAULT 0,
  "question_snapshot" JSONB NOT NULL,               -- 当时的题干/题型/选项/标准答案/解析
  "answer"            TEXT,                         -- 学员实际作答
  "score"             NUMERIC(8,2),                 -- 本题得分
  "max_score"         NUMERIC(8,2) NOT NULL DEFAULT 0, -- 本题当时的满分
  UNIQUE ("exam_id", "sort_order")
);
CREATE INDEX IF NOT EXISTS "theory-exam-answer_question_id_idx" ON "theory-exam-answer"("question_id");

-- simulator-exercise：模拟机练习库（目录与练习内容合并）
-- parent_id 为空 → 一级目录（FOLDER，data 空）；挂目录下 → 二级练习（FILE，data 完整 JSON）
-- 层级合法性（FOLDER 不能挂 FILE 下等）由后端校验
CREATE TABLE IF NOT EXISTS "simulator-exercise" (
  "id"         SERIAL PRIMARY KEY,
  "name"       TEXT NOT NULL,                     -- 节点名称（目录名或练习名，如 FX-261201）
  "node_type"  "SimulatorExerciseType" NOT NULL DEFAULT 'FOLDER', -- FOLDER 目录 / FILE 练习
  "parent_id"  INT REFERENCES "simulator-exercise"("id") ON DELETE RESTRICT,
  "data"       JSONB,                             -- 练习完整内容（FOLDER 为空）
  "sort_order" INT NOT NULL DEFAULT 0,
  "creater_id" INT NOT NULL REFERENCES "user"("id") ON DELETE RESTRICT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "simulator-exercise_parent_id_sort_order_idx" ON "simulator-exercise"("parent_id", "sort_order");
CREATE INDEX IF NOT EXISTS "simulator-exercise_node_type_idx" ON "simulator-exercise"("node_type");

-- simulator-plan：培训计划（一份计划 = 某天的一批练习 + 同一批教员/参训人员）
-- exercises 存练习 id 数组（每项必须是 FILE 节点）；teachers / students 直接存 id 数组
-- ——数据库无法约束其有效性，Express 创建计划时必须校验：
--   练习 id 存在且为 FILE 节点、教员 is_instructor=true、账号启用、无重复、
--   唯一教员不能同时作为参训人员（否则该学员的可用教员池为空，自己不能给自己当教员）
CREATE TABLE IF NOT EXISTS "simulator-plan" (
  "id"          SERIAL PRIMARY KEY,
  "name"        TEXT NOT NULL,
  "start_date"  DATE,
  "end_date"    DATE,
  "status"      "SimulatorPlanStatus" NOT NULL DEFAULT 'DRAFT',
  "description" TEXT,
  "exercises"   INT[] NOT NULL,                   -- 计划练习 id 数组（integer[]，每项指向 FILE 节点）
  "teachers"    INT[] NOT NULL,                   -- 计划教员 id 数组（integer[]）
  "students"    INT[] NOT NULL,                   -- 计划学员 id 数组（integer[]）
  "creater_id"  INT NOT NULL REFERENCES "user"("id") ON DELETE RESTRICT,
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "simulator-plan_exercises_idx" ON "simulator-plan" USING GIN ("exercises");
CREATE INDEX IF NOT EXISTS "simulator-plan_creater_id_idx" ON "simulator-plan"("creater_id");
CREATE INDEX IF NOT EXISTS "simulator-plan_status_start_date_idx" ON "simulator-plan"("status", "start_date");

-- simulator-record：实际培训记录（一条 = 一名学员对计划中一份练习的一次培训）
-- 计划创建时按 students × exercises 逐条生成：available_teachers 复制计划 teachers 但排除学员本人
-- （教员可参训，不能带教自己；唯一教员不能同时参训，创建计划时已拦截；
--   计划后续修改不回写）；instructor_id 初始为空、选定后回填，
-- 教员池只剩一个人（单教员计划）时直接回填并推进状态 IN_PROGRESS
-- （后端校验其在 available_teachers 中且 is_instructor=true、账号启用）；
-- exercise_snapshot 保存创建时的完整练习内容，练习库修改不影响历史
CREATE TABLE IF NOT EXISTS "simulator-record" (
  "id"                 SERIAL PRIMARY KEY,
  "plan_id"            INT NOT NULL REFERENCES "simulator-plan"("id") ON DELETE RESTRICT,
  "trainee_id"         INT NOT NULL REFERENCES "user"("id") ON DELETE RESTRICT,
  "available_teachers" INT[] NOT NULL,            -- 该学员可选教员 id 数组（integer[]）
  "instructor_id"      INT REFERENCES "user"("id") ON DELETE RESTRICT, -- 实际执行教员（初始为空）
  "exercise_id"        INT NOT NULL REFERENCES "simulator-exercise"("id") ON DELETE RESTRICT,
  "exercise_snapshot"  JSONB NOT NULL,
  "started_at"         TIMESTAMP(3),
  "completed_at"       TIMESTAMP(3),
  "status"             "SimulatorRecordStatus" NOT NULL DEFAULT 'PENDING',
  "result"             TEXT,                      -- 培训结果
  "remark"             TEXT,                      -- 执行备注
  "trainee_evaluation" JSONB,                     -- 学员自评（记录固定属性，不单独建表）
  "instructor_evaluation" JSONB,                  -- 教员评价（同上）
  "created_at"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "simulator-record_plan_id_idx" ON "simulator-record"("plan_id");
CREATE INDEX IF NOT EXISTS "simulator-record_trainee_id_idx" ON "simulator-record"("trainee_id");
CREATE INDEX IF NOT EXISTS "simulator-record_instructor_id_idx" ON "simulator-record"("instructor_id");
CREATE INDEX IF NOT EXISTS "simulator-record_status_idx" ON "simulator-record"("status");

-- role-permission：角色 → 权限标识数组（RBAC 轻量方案，User.role 关联本表 role）
-- permissions 为 JSON 数组（权限标识见 utils/permissions.js，如 ["simulator.view","simulator.manage"]）
CREATE TABLE IF NOT EXISTS "role-permission" (
  "id"          SERIAL PRIMARY KEY,
  "role"        TEXT NOT NULL UNIQUE,              -- ADMIN / TRAINING_MANAGER / TEACHER / EMPLOYEE / TRAINEE
  "permissions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "updated_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`;

async function main() {
  const client = new Client({ connectionString });
  await client.connect();
  console.log('[1] 已连接', client.database, '（PG', (await client.query('SHOW server_version')).rows[0].server_version + '）');

  // 枚举（放 DDL 外单独处理：旧库可能残留同名枚举，逐个幂等创建）
  const ENUMS = [
    ["QuestionType", "('SINGLE_CHOICE','MULTIPLE_CHOICE','FILL_BLANK','SHORT_ANSWER','TRUE_FALSE')"],
    ["CategoryTreeType", "('LICENSE','LOCAL')"],
    ["SimulatorExerciseType", "('FOLDER','FILE')"],
    ["SimulatorPlanStatus", "('DRAFT','ACTIVE','CLOSED')"],
    ["SimulatorRecordStatus", "('PENDING','IN_PROGRESS','COMPLETED','CANCELLED')"],
    ["TheoryExamStatus", "('PENDING','IN_PROGRESS','COMPLETED','VOIDED')"],
  ];
  for (const [name, values] of ENUMS) {
    await client.query(`DO $$ BEGIN
      CREATE TYPE "${name}" AS ENUM ${values};
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;`);
  }
  // 旧库迁移：枚举值 EXERCISE 已更名为 FILE（节点类型与 FileExplorer 的 folder/file 语义对齐）
  await client.query(`DO $$ BEGIN
    IF EXISTS (
      SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
      WHERE t.typname = 'SimulatorExerciseType' AND e.enumlabel = 'EXERCISE'
    ) THEN
      ALTER TYPE "SimulatorExerciseType" RENAME VALUE 'EXERCISE' TO 'FILE';
    END IF;
  END $$;`);
  console.log('[2] 枚举就绪（' + ENUMS.length + ' 个，已存在则跳过；EXERCISE→FILE 迁移已完成）');

  await client.query(DDL);
  console.log('[3] 建表完成（14 张业务表，已存在则跳过）');

  // ---- role-permission 默认授权（缺失的角色补写默认权限；已有配置不覆盖） ----
  for (const r of ROLE_OPTIONS) {
    const defaults = DEFAULT_ROLE_PERMISSIONS[r.value] || [];
    await client.query(
      `INSERT INTO "role-permission" ("role", "permissions")
       VALUES ($1, $2::jsonb)
       ON CONFLICT ("role") DO NOTHING`,
      [r.value, JSON.stringify(defaults)]
    );
  }
  console.log('[3.5] role-permission 默认授权就绪（' + ROLE_OPTIONS.length + ' 个角色）');

  // ---- user 数据回灌（表为空时从迁移快照导入；登录凭证原样保留） ----
  const { rows: existing } = await client.query('SELECT COUNT(*)::int AS n FROM "user"');
  if (existing[0].n > 0) {
    console.log(`[4] user 表已有 ${existing[0].n} 条数据，跳过导入（如需重导请先清空）`);
  } else if (fs.existsSync(USER_BACKUP)) {
    const users = JSON.parse(fs.readFileSync(USER_BACKUP, 'utf8'));
    for (const u of users) {
      await client.query(
        `INSERT INTO "user"
           ("name","gender","phone","email","profile","is_instructor",
            "username","employee_no","password_hash","is_active")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [u.name, u.gender, u.phone, u.email, u.profile ? JSON.stringify(u.profile) : null,
         u.is_instructor, u.username, u.employee_no, u.password_hash, u.is_active]
      );
    }
    console.log(`[4] user 导入完成：${users.length} 人（教员 ${users.filter((u) => u.is_instructor).length} 人，凭证随快照保留）`);
  } else {
    console.log('[4] 无 user-backup.json，跳过用户导入');
  }

  // ---- simulator-exercise 骨架（表为空时灌入：2025/2026 年 + 各 12 个月，全部 FOLDER）----
  const { rows: exCount } = await client.query('SELECT COUNT(*)::int AS n FROM "simulator-exercise"');
  if (exCount[0].n > 0) {
    console.log(`[4.5] simulator-exercise 已有 ${exCount[0].n} 条数据，跳过骨架灌入`);
  } else {
    const { rows: firstUser } = await client.query('SELECT id FROM "user" ORDER BY id LIMIT 1');
    const createrId = firstUser[0]?.id;
    if (!createrId) {
      console.log('[4.5] user 表为空，跳过骨架灌入');
    } else {
      for (const [year, ySort] of [[2025, 0], [2026, 1]]) {
        const { rows: yRows } = await client.query(
          `INSERT INTO "simulator-exercise" ("name", "node_type", "parent_id", "sort_order", "creater_id")
          VALUES ($1, 'FOLDER', NULL, $2, $3) RETURNING id`,
          [`${year} 年`, ySort, createrId]
        );
        const yearId = yRows[0].id;
        for (let m = 1; m <= 12; m++) {
          await client.query(
            `INSERT INTO "simulator-exercise" ("name", "node_type", "parent_id", "sort_order", "creater_id")
            VALUES ($1, 'FOLDER', $2, $3, $4)`,
            [`${m} 月`, yearId, m, createrId]
          );
        }
      }
      console.log('[4.5] simulator-exercise 骨架灌入完成：2025/2026 年 + 各 12 个月');
    }
  }

  // 汇总校验
  const { rows } = await client.query(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE is_instructor)::int AS instructors
     FROM "user"`
  );
  console.log(`[5] user 表现状：${rows[0].total} 人（教员 ${rows[0].instructors}）`);
  const { rows: tables } = await client.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`
  );
  console.log('[6] public 下的表：', tables.map((t) => t.table_name).join(', '));

  await client.end();
}

main().catch((e) => {
  console.error('❌ 初始化失败：', e.message);
  process.exit(1);
});
