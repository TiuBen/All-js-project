-- ============================================================
-- e-train test 库初始化脚本（按 e-train-schema.prisma 手写）
-- 目标库: test  (127.0.0.1:5432, admin/Test@123)
-- 对应 schema: packages/backend/full-web-backend/v6-e-train/prisma/e-train-schema.prisma
-- ============================================================

-- ============================================================
-- ENUM（4 个）
-- ============================================================
CREATE TYPE "QuestionType" AS ENUM (
  'SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'FILL_BLANK', 'SHORT_ANSWER', 'TRUE_FALSE'
);

CREATE TYPE "SimulatorExerciseType" AS ENUM ('FOLDER', 'FILE');

CREATE TYPE "SimulatorPlanStatus" AS ENUM ('DRAFT', 'ACTIVE', 'CLOSED');

CREATE TYPE "RecordStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- ============================================================
-- 1. user（教员 / 学员 / 系统用户共用一张表）
-- ============================================================
CREATE TABLE "user" (
  "id"             SERIAL       NOT NULL PRIMARY KEY,
  "name"           TEXT         NOT NULL,
  "gender"         TEXT,
  "phone"          TEXT,
  "email"          TEXT,
  "profile"        JSONB,
  "is_instructor"  BOOLEAN      NOT NULL DEFAULT false,
  "role"           TEXT         NOT NULL DEFAULT 'EMPLOYEE',
  "username"       TEXT,
  "employee_no"    TEXT,
  "password_hash"  TEXT,
  "is_active"      BOOLEAN      NOT NULL DEFAULT true,
  "created_at"     TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"     TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "user_phone_key"        ON "user"("phone");
CREATE UNIQUE INDEX "user_email_key"        ON "user"("email");
CREATE UNIQUE INDEX "user_username_key"     ON "user"("username");
CREATE UNIQUE INDEX "user_employee_no_key"  ON "user"("employee_no");

-- ============================================================
-- 2. theory-db（理论题库：目录 + 题目合并树）
--    parentId=null -> 顶级 FOLDER；二级 FOLDER；三级 FILE(题目)
--    FOLDER.data 必须 null；FILE.data 存完整题目 JSON
-- ============================================================
CREATE TABLE "theory-db" (
  "id"            SERIAL       NOT NULL PRIMARY KEY,
  "name"          TEXT         NOT NULL,
  "node_type"     "SimulatorExerciseType" NOT NULL DEFAULT 'FOLDER',
  "parent_id"     INTEGER,
  "data"          JSONB,
  "exam_no"       TEXT,
  "can_change"    BOOLEAN      NOT NULL DEFAULT true,
  "sort_order"    INTEGER      NOT NULL DEFAULT 0,
  "created_by_id" INTEGER      NOT NULL,
  "created_at"    TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"    TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "theory-db_parent_id_fkey"      FOREIGN KEY ("parent_id")     REFERENCES "theory-db"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "theory-db_created_by_id_fkey"  FOREIGN KEY ("created_by_id") REFERENCES "user"("id")      ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "theory-db_parent_id_sort_order_idx" ON "theory-db"("parent_id", "sort_order");
CREATE INDEX "theory-db_node_type_idx"            ON "theory-db"("node_type");
CREATE INDEX "theory-db_exam_no_idx"              ON "theory-db"("exam_no");

-- ============================================================
-- 3. theory-plan（试卷配置 + 考试安排二合一）
--    dbs: [{dbId, sortOrder, score}]; teachers/students: ID 数组
-- ============================================================
CREATE TABLE "theory-plan" (
  "id"          SERIAL       NOT NULL PRIMARY KEY,
  "name"        TEXT         NOT NULL,
  "description" TEXT,
  "start_date"  DATE,
  "end_date"    DATE,
  "status"      "SimulatorPlanStatus" NOT NULL DEFAULT 'DRAFT',
  "dbs"         JSONB        NOT NULL,
  "teachers"    INTEGER[]    NOT NULL DEFAULT '{}',
  "students"    INTEGER[]    NOT NULL DEFAULT '{}',
  "creater_id"  INTEGER      NOT NULL,
  "created_at"  TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"  TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "theory-plan_creater_id_fkey" FOREIGN KEY ("creater_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "theory-plan_creater_id_idx"          ON "theory-plan"("creater_id");
CREATE INDEX "theory-plan_status_start_date_idx"   ON "theory-plan"("status", "start_date");

-- ============================================================
-- 4. theory-record（一名学员的一次实际理论考试）
--    available_teachers: 教员池快照; db_snapshot: 题目快照;
--    answers: 学员作答 + 逐题得分（无单独答案表）
-- ============================================================
CREATE TABLE "theory-record" (
  "id"                 SERIAL       NOT NULL PRIMARY KEY,
  "plan_id"            INTEGER      NOT NULL,
  "trainee_id"         INTEGER      NOT NULL,
  "available_teachers" INTEGER[]    NOT NULL DEFAULT '{}',
  "instructor_id"      INTEGER,
  "db_snapshot"        JSONB        NOT NULL,
  "answers"            JSONB,
  "started_at"         TIMESTAMPTZ(3),
  "completed_at"       TIMESTAMPTZ(3),
  "status"             "RecordStatus" NOT NULL DEFAULT 'PENDING',
  "score"              DECIMAL(8,2),
  "remark"             TEXT,
  "created_at"         TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"         TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "theory-record_plan_id_fkey"        FOREIGN KEY ("plan_id")       REFERENCES "theory-plan"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "theory-record_trainee_id_fkey"     FOREIGN KEY ("trainee_id")    REFERENCES "user"("id")        ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "theory-record_instructor_id_fkey"  FOREIGN KEY ("instructor_id") REFERENCES "user"("id")        ON DELETE SET NULL   ON UPDATE CASCADE
);

CREATE INDEX "theory-record_plan_id_idx"               ON "theory-record"("plan_id");
CREATE INDEX "theory-record_trainee_id_created_at_idx" ON "theory-record"("trainee_id", "created_at");
CREATE INDEX "theory-record_instructor_id_created_at_idx" ON "theory-record"("instructor_id", "created_at");
CREATE INDEX "theory-record_status_idx"                ON "theory-record"("status");

-- ============================================================
-- 5. simulator-exercise（模拟机练习库：目录 + 练习合并树）
-- ============================================================
CREATE TABLE "simulator-exercise" (
  "id"          SERIAL       NOT NULL PRIMARY KEY,
  "name"        TEXT         NOT NULL,
  "node_type"   "SimulatorExerciseType" NOT NULL DEFAULT 'FOLDER',
  "parent_id"   INTEGER,
  "data"        JSONB,
  "sort_order"  INTEGER      NOT NULL DEFAULT 0,
  "creater_id"  INTEGER      NOT NULL,
  "created_at"  TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"  TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "simulator-exercise_parent_id_fkey" FOREIGN KEY ("parent_id")  REFERENCES "simulator-exercise"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "simulator-exercise_creater_id_fkey" FOREIGN KEY ("creater_id") REFERENCES "user"("id")            ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "simulator-exercise_parent_id_sort_order_idx" ON "simulator-exercise"("parent_id", "sort_order");
CREATE INDEX "simulator-exercise_node_type_idx"            ON "simulator-exercise"("node_type");

-- ============================================================
-- 6. simulator-plan（模拟机培训计划；exercises: FILE 节点 ID 数组）
-- ============================================================
CREATE TABLE "simulator-plan" (
  "id"          SERIAL       NOT NULL PRIMARY KEY,
  "name"        TEXT         NOT NULL,
  "start_date"  DATE,
  "end_date"    DATE,
  "status"      "SimulatorPlanStatus" NOT NULL DEFAULT 'DRAFT',
  "description" TEXT,
  "exercises"   INTEGER[]    NOT NULL DEFAULT '{}',
  "teachers"    INTEGER[]    NOT NULL DEFAULT '{}',
  "students"    INTEGER[]    NOT NULL DEFAULT '{}',
  "creater_id"  INTEGER      NOT NULL,
  "created_at"  TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"  TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "simulator-plan_creater_id_fkey" FOREIGN KEY ("creater_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "simulator-plan_creater_id_idx"        ON "simulator-plan"("creater_id");
CREATE INDEX "simulator-plan_status_start_date_idx" ON "simulator-plan"("status", "start_date");

-- ============================================================
-- 7. simulator-record（学员 x 练习 的一次实际培训记录）
-- ============================================================
CREATE TABLE "simulator-record" (
  "id"                    SERIAL       NOT NULL PRIMARY KEY,
  "plan_id"               INTEGER      NOT NULL,
  "trainee_id"            INTEGER      NOT NULL,
  "available_teachers"    INTEGER[]    NOT NULL DEFAULT '{}',
  "instructor_id"         INTEGER,
  "exercise_id"           INTEGER      NOT NULL,
  "exercise_snapshot"     JSONB        NOT NULL,
  "started_at"            TIMESTAMPTZ(3),
  "completed_at"          TIMESTAMPTZ(3),
  "status"                "RecordStatus" NOT NULL DEFAULT 'PENDING',
  "result"                TEXT,
  "remark"                TEXT,
  "trainee_evaluation"    JSONB,
  "instructor_evaluation" JSONB,
  "created_at"            TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"            TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "simulator-record_plan_id_fkey"       FOREIGN KEY ("plan_id")       REFERENCES "simulator-plan"("id")     ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "simulator-record_trainee_id_fkey"    FOREIGN KEY ("trainee_id")    REFERENCES "user"("id")               ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "simulator-record_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "user"("id")               ON DELETE SET NULL   ON UPDATE CASCADE,
  CONSTRAINT "simulator-record_exercise_id_fkey"   FOREIGN KEY ("exercise_id")   REFERENCES "simulator-exercise"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "simulator-record_plan_id_idx"       ON "simulator-record"("plan_id");
CREATE INDEX "simulator-record_trainee_id_idx"    ON "simulator-record"("trainee_id");
CREATE INDEX "simulator-record_instructor_id_idx" ON "simulator-record"("instructor_id");
CREATE INDEX "simulator-record_status_idx"        ON "simulator-record"("status");

-- ============================================================
-- 8. event-log（系统事件日志；操作人删除时置空 user_id）
-- ============================================================
CREATE TABLE "event-log" (
  "id"         SERIAL       NOT NULL PRIMARY KEY,
  "user_id"    INTEGER,
  "user_name"  TEXT         NOT NULL,
  "action"     TEXT         NOT NULL,
  "content"    TEXT         NOT NULL,
  "ip"         TEXT,
  "detail"     JSONB,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "event-log_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "event-log_created_at_idx"           ON "event-log"("created_at");
CREATE INDEX "event-log_user_id_created_at_idx"   ON "event-log"("user_id", "created_at");
CREATE INDEX "event-log_action_created_at_idx"    ON "event-log"("action", "created_at");

-- ============================================================
-- 9. role-permission（角色 -> 权限标识数组）
-- ============================================================
CREATE TABLE "role-permission" (
  "id"          SERIAL       NOT NULL PRIMARY KEY,
  "role"        TEXT         NOT NULL,
  "permissions" JSONB        NOT NULL DEFAULT '[]',
  "updated_at"  TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "role-permission_role_key" ON "role-permission"("role");
