我仔细看了你这份完整的 Prisma Schema（436 行）。我觉得你的感觉是对的：**不是表的数量太多，而是有些数据关系设计得过于复杂，部分字段和关系重复，个别地方还存在数据模型不一致的问题。**

不过，你目前的整体方向是对的，不需要推翻重来。特别是以下设计应该保留：

- User 统一管理教员和学员。
- 理论题库和模拟机练习内容分开。
- 培训计划和实际执行分开。
- 学员自评、教员评价关联实际执行记录。
- 目录树采用自关联结构。

我会以你现有的业务为基础优化，而不是为了减少表数量，把所有东西塞进 JSON。

# **一、我发现的主要问题**

## **1. 模拟机培训部分：关系过于复杂**

你现在是：

`SimulatorPlan → SimulatorAssignment → SimulatorAssignmentTrainee → SimulatorRecord`

这条链路本身没有错，但是有一个问题：

`SimulatorRecord` 已经有 `traineeId`，又通过 `assignmentTraineeId` 间接关联学员。

也就是说，一个实际记录中存在两条学员身份信息：

- `SimulatorRecord.traineeId`
- `SimulatorRecord.assignmentTrainee.traineeId`

这两者可能不一致。

而且你还需要额外维护 `SimulatorAssignmentTrainee`，才能将实际执行记录和原计划关联起来。

**我的建议：保留安排学员关联表，但调整实际记录的关联方式和约束。**

## **2. TheoryExercise 的 source 使用 UUID 数组**

你目前：

```
model TheoryExercise {
  id     String   @id @default(uuid()) @db.Uuid
  source String[] @db.Uuid
}
```

这个设计有明显问题：

- PostgreSQL 数组无法建立普通外键约束。
- 删除题目时，可能留下无效 UUID。
- 无法方便地给每道题设置独立分值、排序、题目分组。
- 后期统计某道题出现在哪些试卷中比较麻烦。

建议增加真正的关联表。

## **3. 理论考试记录缺少考试对象**

目前 `TheoryExam` 只有：

- traineeId
- instructorId
- score

但它没有关联 `TheoryExercise`。

因此你甚至无法准确知道学员参加的是哪套试卷。

## **4. SimulatorCategory 承担了过多职责**

目前它同时表示：

- 年份目录
- 月份目录
- 用户创建的目录
- 模拟机练习项目

而 `SimulatorAssignment.exerciseId` 和 `SimulatorRecord.exerciseId` 实际关联的也是目录表。

这意味着目录和业务练习混在了一起。

这是我认为整份 Schema 中最值得优先调整的地方。

## **五、我建议最终采用的结构**

我会把你的业务分成四个部分：

**A. 用户与权限**

`User`

教员、学员、管理员共用用户表。

**B. 题库与练习库**

`TheoryCategory` → `TheoryDb`

`TheoryExercise` → `TheoryExerciseQuestion`

`SimulatorCategory` → `SimulatorExercise`

目录负责分类，具体题目或练习内容单独存储。

**C. 培训计划与执行**

`SimulatorPlan` → `SimulatorAssignment` → `SimulatorAssignmentTrainee` → `SimulatorRecord`

保留计划与执行分离，但明确每层的职责。

**D. 考试与评价**

`TheoryExam` → `TheoryExamAnswer`

`SimulatorRecord` → `SimulatorEvaluation`

考试答案和培训评价分别独立管理。

**E. 系统日志**\
`EventLog`

其中最重要的调整有四个：

| 原设计                             | 优化设计                         |
| ------------------------------- | ---------------------------- |
| `SimulatorDb`                   | `SimulatorExercise`          |
| 练习 ID 指向目录                      | 练习 ID 指向具体练习                 |
| `TheoryExercise.source` UUID 数组 | `TheoryExerciseQuestion` 关联表 |
| 两张评价表                           | 合并为一张 `SimulatorEvaluation`  |

# **六、核心 Prisma Schema 修改方案**

下面是我建议替换的核心模型，使用 JavaScript 项目配套的 Prisma Schema，不需要 TypeScript。

### **1. 模拟机目录和练习内容分离**

原来的 `SimulatorCategory` 保留为目录树，但不再让培训安排直接引用目录。

```
model SimulatorCategory {
  id        String  @id @default(uuid()) @db.Uuid
  name      String

  parentId  String? @map("parent_id") @db.Uuid
  parent    SimulatorCategory? @relation(
    "SimulatorCategoryTree",
    fields: [parentId],
    references: [id]
  )
  children  SimulatorCategory[] @relation("SimulatorCategoryTree")

  treeType  SimulatorTreeType @default(CUSTOM) @map("tree_type")
  sortOrder Int @default(0) @map("sort_order")

  exercises SimulatorExercise[]

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([parentId, sortOrder])
  @@map("simulator-category")
}

model SimulatorExercise {
  id         String @id @default(uuid()) @db.Uuid
  name       String
  data       Json

  categoryId String @map("category_id") @db.Uuid
  category   SimulatorCategory @relation(
    fields: [categoryId],
    references: [id],
    onDelete: Restrict
  )

  createdById String @map("created_by_id") @db.Uuid
  createdBy   User @relation(
    "SimulatorExerciseCreator",
    fields: [createdById],
    references: [id]
  )

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  assignments SimulatorAssignment[]
  records     SimulatorRecord[]

  @@index([categoryId])
  @@map("simulator-exercise")
}
```

这里的 `data Json` 保留你原来的灵活 JSON 结构，不要求你重写模拟机练习内容。

原来 `SimulatorDb` 的创建人、更新时间等信息也都保留，只是让模型名称更准确。

### **2. 培训计划和安排**

```
model SimulatorPlan {
  id          String @id @default(uuid()) @db.Uuid
  name        String

  startDate   DateTime? @map("start_date") @db.Date
  endDate     DateTime? @map("end_date") @db.Date

  status      SimulatorPlanStatus @default(DRAFT)
  description String?

  createdById String @map("created_by_id") @db.Uuid
  createdBy   User @relation(
    "SimulatorPlanCreator",
    fields: [createdById],
    references: [id]
  )

  assignments SimulatorAssignment[]

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@map("simulator-plan")
}

model SimulatorAssignment {
  id String @id @default(uuid()) @db.Uuid

  planId String @map("plan_id") @db.Uuid
  plan   SimulatorPlan @relation(
    fields: [planId],
    references: [id],
    onDelete: Cascade
  )

  instructorId String @map("instructor_id") @db.Uuid
  instructor   User @relation(
    "SimulatorAssignmentInstructor",
    fields: [instructorId],
    references: [id]
  )

  exerciseId String @map("exercise_id") @db.Uuid
  exercise   SimulatorExercise @relation(
    fields: [exerciseId],
    references: [id],
    onDelete: Restrict
  )

  scheduledAt DateTime? @map("scheduled_at")
  remark      String?

  trainees SimulatorAssignmentTrainee[]

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([planId])
  @@index([instructorId, scheduledAt])
  @@map("simulator-assignment")
}

model SimulatorAssignmentTrainee {
  id String @id @default(uuid()) @db.Uuid

  assignmentId String @map("assignment_id") @db.Uuid
  assignment   SimulatorAssignment @relation(
    fields: [assignmentId],
    references: [id],
    onDelete: Cascade
  )

  traineeId String @map("trainee_id") @db.Uuid
  trainee   User @relation(
    "SimulatorAssignmentTraineeUser",
    fields: [traineeId],
    references: [id]
  )

  records SimulatorRecord[]

  createdAt DateTime @default(now()) @map("created_at")

  @@unique([assignmentId, traineeId])
  @@map("simulator-assignment-trainee")
}
```

这里我删除了安排表上的 `status`。

原因是：一条安排可能有 5 个学员，其中 3 个已完成，1 个正在进行，1 个尚未开始。用一个 `COMPLETED` 状态无法准确描述整个安排。

具体执行情况应该由学员的实际记录决定。安排是否取消，则可以通过单独的取消标记或安排状态处理。

### **3. 实际培训记录和评价**

这里我会保留实际记录的 `traineeId`，虽然安排学员表中也有学员 ID，但两者用途不同：

- 安排学员表：表示计划参加的人。
- 实际记录：表示真正参加的人，即使是计划外培训也能记录。

因此这不是无意义的冗余，而是有实际业务价值的记录快照。创建记录时，后端必须校验它与关联安排中的学员一致。

```
model SimulatorRecord {
  id String @id @default(uuid()) @db.Uuid

  // 来源计划，可为空（计划外培训）
  assignmentTraineeId String? @map("assignment_trainee_id") @db.Uuid
  assignmentTrainee   SimulatorAssignmentTrainee? @relation(
    fields: [assignmentTraineeId],
    references: [id],
    onDelete: SetNull
  )

  // 实际教员
  instructorId String @map("instructor_id") @db.Uuid
  instructor   User @relation(
    "SimulatorRecordInstructor",
    fields: [instructorId],
    references: [id]
  )

  // 实际学员
  traineeId String @map("trainee_id") @db.Uuid
  trainee   User @relation(
    "SimulatorRecordTrainee",
    fields: [traineeId],
    references: [id]
  )

  // 实际使用的练习
  exerciseId String @map("exercise_id") @db.Uuid
  exercise   SimulatorExercise @relation(
    fields: [exerciseId],
    references: [id],
    onDelete: Restrict
  )

  startedAt   DateTime? @map("started_at")
  completedAt DateTime? @map("completed_at")

  status SimulatorRecordStatus @default(PENDING)
  result String?
  remark String?

  evaluation SimulatorEvaluation?

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([traineeId, startedAt])
  @@index([instructorId, startedAt])
  @@index([assignmentTraineeId])
  @@map("simulator-record")
}
```

### **4. 将两张评价表合并**

你原来是：

- `SimulatorTraineeEvaluation`
- `SimulatorInstructorEvaluation`

实际上，两张表都是针对同一条培训记录的评价，而且都是一对一关系。

我更倾向于合并：

```
model SimulatorEvaluation {
  id String @id @default(uuid()) @db.Uuid

  recordId String @unique @map("record_id") @db.Uuid
  record   SimulatorRecord @relation(
    fields: [recordId],
    references: [id],
    onDelete: Cascade
  )

  // 学员自评
  traineeContent String? @map("trainee_content")
  traineeDetail  Json?   @map("trainee_detail")

  // 教员评价
  instructorContent String? @map("instructor_content")
  instructorDetail  Json?   @map("instructor_detail")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@map("simulator-evaluation")
}
```

这样一条实际培训记录对应一条评价数据。

前端依然可以分成两个独立组件，学员只能编辑自评部分，教员只能编辑教员评价部分。后端负责权限校验。

### **5. 理论试卷改为真正的关联关系**

我建议这样改：

```
model TheoryExercise {
  id String @id @default(uuid()) @db.Uuid

  createdById String @map("created_by_id") @db.Uuid
  createdBy   User @relation(
    "TheoryExerciseCreator",
    fields: [createdById],
    references: [id]
  )

  questions TheoryExerciseQuestion[]
  exams     TheoryExam[]

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@map("theory-exercise")
}

model TheoryExerciseQuestion {
  id String @id @default(uuid()) @db.Uuid

  exerciseId String @map("exercise_id") @db.Uuid
  exercise   TheoryExercise @relation(
    fields: [exerciseId],
    references: [id],
    onDelete: Cascade
  )

  questionId String @map("question_id") @db.Uuid
  question   TheoryDb @relation(
    fields: [questionId],
    references: [id],
    onDelete: Restrict
  )

  sortOrder Int @default(0) @map("sort_order")
  score     Float @default(0)

  @@unique([exerciseId, questionId])
  @@index([questionId])
  @@map("theory-exercise-question")
}
```

`TheoryDb` 需要增加：

```
exerciseQuestions TheoryExerciseQuestion[]
```

这样你以后可以实现：

- 同一道题进入多个试卷。
- 每道题设置独立分数。
- 自定义题目顺序。
- 删除试卷时删除关联关系，但不删除原题。
- 删除已经进入试卷的题目时阻止删除。

**额外提醒：** 如果试卷允许重复出现同一道题，应该将唯一约束改成 `@@unique([exerciseId, sortOrder])`，而不是限制题目 ID。

### **6. 理论考试记录也要关联试卷**

你原来的 `TheoryExam` 缺少试卷 ID。

```
model TheoryExam {
  id String @id @default(uuid()) @db.Uuid

  exerciseId String @map("exercise_id") @db.Uuid
  exercise   TheoryExercise @relation(
    fields: [exerciseId],
    references: [id],
    onDelete: Restrict
  )

  traineeId String @map("trainee_id") @db.Uuid
  trainee   User @relation(
    "TheoryExamTrainee",
    fields: [traineeId],
    references: [id]
  )

  instructorId String @map("instructor_id") @db.Uuid
  instructor   User @relation(
    "TheoryExamTeacher",
    fields: [instructorId],
    references: [id]
  )

  score       Float?
  startedAt   DateTime? @map("started_at")
  completedAt DateTime? @map("completed_at")

  answers TheoryExamAnswer[]

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([traineeId, createdAt])
  @@map("theory-exam")
}

model TheoryExamAnswer {
  id String @id @default(uuid()) @db.Uuid

  examId String @map("exam_id") @db.Uuid
  exam   TheoryExam @relation(
    fields: [examId],
    references: [id],
    onDelete: Cascade
  )

  questionId String @map("question_id") @db.Uuid
  answer     String?
  score      Float?

  @@unique([examId, questionId])
  @@map("theory-exam-answer")
}
```

这里 `TheoryExamAnswer` 保存学员当时的作答和得分。

正式投入使用时，还建议给考试记录保存题目快照、标准答案快照和分值快照。否则题库更新后，历史考试的判分依据可能改变。

# **七、其他表我建议怎么处理**

| 原模型                          | 我的处理建议                 |
| ---------------------------- | ---------------------- |
| `User`                       | 保留，统一用户身份              |
| `TheoryCategory`             | 保留，目录树设计合理             |
| `TheoryDb`                   | 保留，增加试卷关联反向关系          |
| `TheoryExercise`             | 保留，删除 UUID 数组          |
| `SimulatorCategory`          | 保留，只负责目录               |
| `SimulatorDb`                | 改名 `SimulatorExercise` |
| `SimulatorPlan`              | 保留                     |
| `SimulatorAssignment`        | 保留，调整状态管理              |
| `SimulatorAssignmentTrainee` | 保留                     |
| `SimulatorRecord`            | 保留，调整实际数据关系            |
| 两张 Simulator Evaluation      | 合并                     |
| `TheoryExam`                 | 保留，增加试卷关联              |
| `EventLog`                   | 保留                     |

## **八、User 表还有一个值得调整的地方**

你现在的：

```
isInstructor Boolean @default(false)
```

可以保留。

它表示这个用户是否具有教员资格，而不是用户是否只能作为教员。

因为一个人可能既是学员，也具有教员资格。

我建议不要为了教员和学员分别创建两张用户表。

另外，原来的 `createrId` 建议统一改成：

```
createdById
```

因为 `creator` 才是正确的英文拼写，而且整个项目统一使用 `createdBy` 会更清晰。

`profile Json`、`passwordHash`、`username`、`employeeNo` 等字段不需要为了数据库规范化而强行拆表。

## **九、最终表数量**

# **14**

原有业务模型数量

# **16**

优化后建议模型数量

**为什么表反而增加了？**

因为减少冗余不等于减少表数量。

增加的关联表解决了 UUID 数组无法建立外键、考试答案无法独立保存、练习目录和练习内容混淆等问题。

真正减少的是重复存储、职责混乱和不必要的关联。

## **十、我认为还需要确认一个关键业务问题**

你现在的模拟机练习内容是：

```
model SimulatorDb {
  id   String @id @default(uuid()) @db.Uuid
  data Json
}
```

我把它改成了 `SimulatorExercise`。

但有一个问题：你的 `data` 是否代表一整套完整的模拟机训练考题？还是里面包含多个可以独立选择的小项目？

这个决定会影响后续的练习结构。

**1. 模拟机练习 JSON 的实际含义**

一条 JSON 就是一整套完整练习，例如 FX-261201

一条 JSON 里面包含多个独立练习项目

两种情况都有

**2. 历史考试是否需要永久保留当时的题目内容？**

需要，题库更新不能影响历史考试

不需要，始终读取最新题库内容

确认并完善最终 Schema

**最后一个实施建议：** 你现在已经有 PostgreSQL 数据库，不要直接用 `prisma db push --force-reset`。这次优化涉及模型改名、关联表新增和外键变化，应该使用迁移脚本逐步迁移数据，保留原有培训、题库和考试记录。

你这份原始结构的具体模型和字段依据来自你上传的 Schema。

Pasted text(5).txt




根据你确认的两个条件，我建议这次正式确定数据库设计：

1. **模拟机练习：一条&#x20;**`SimulatorExercise`**&#x20;就是一整套完整练习，内部 JSON 不拆分。**
2. **历史理论考试：永久保存考试当时的题目、标准答案、题型、分值和学员作答快照。**
3. 原有 `User` 继续作为唯一用户表。
4. 原有目录树保留，不把目录和实际业务数据混在一起。
5. 培训计划和实际执行继续分开。
6. 理论考试与模拟机培训分别管理，不强行合并成一张考试表。

我还会做几个进一步的调整：

- 将 `creater` 全部统一为 `createdBy`。
- 将两张模拟机评价表合并为一张。
- 删除 `TheoryExercise.source String[]`，改用外键关联表。
- 增加 `TheoryExamAnswer`，保存每一道题的历史快照。
- 模拟机实际执行记录保留当时的练习 JSON 快照，避免原练习内容修改后影响历史记录。
- 删除重复维护的安排整体完成状态，改为从每个学员的实际记录统计。
- 保留计划外培训的能力。

下面是完整 Schema，而不是只展示修改片段。

# **一、最终数据表结构**

**用户与系统**

User

EventLog

**理论题库**

TheoryCategory

TheoryDb

TheoryExercise

TheoryExerciseQuestion

TheoryExam

TheoryExamAnswer

**模拟机练习库**

SimulatorCategory

SimulatorExercise

**模拟机培训**

SimulatorPlan

SimulatorAssignment

SimulatorAssignmentTrainee

SimulatorRecord

SimulatorEvaluation

**总计 15 张业务表**

最终建议

这里的 `TheoryExercise` 是一套试卷，`TheoryDb` 是一道原始题目，`TheoryExerciseQuestion` 是两者之间的关联。

`TheoryExam` 是某位学员的一次实际考试，`TheoryExamAnswer` 是这次考试中的每道题及其快照。

这几个概念不能混淆。

# **二、完整 Prisma Schema**

以下以你现有的 PostgreSQL 表命名和 `@map` 风格为基础。

考虑到你目前使用 Prisma 7.3，我把数据库连接地址放在 `prisma.config.mjs`，不再放在 `schema.prisma` 的 `datasource` 块中。

```

// ============================================================
// e-train 培训系统
// PostgreSQL + Prisma 7
//
// 核心原则：
// 1. User 统一管理教员和学员
// 2. 目录与实际业务内容分离
// 3. 培训计划与实际执行分离
// 4. 理论试卷与原始题库分离
// 5. 历史考试保存题目快照
// 6. 历史模拟机培训保存练习快照
// ============================================================

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
}

// ============================================================
// ENUM
// ============================================================

enum QuestionType {
  SINGLE_CHOICE
  MULTIPLE_CHOICE
  FILL_BLANK
  SHORT_ANSWER
  TRUE_FALSE
}

enum CategoryTreeType {
  LICENSE
  LOCAL
}

enum SimulatorTreeType {
  YEAR
  CUSTOM
}

enum SimulatorPlanStatus {
  DRAFT
  ACTIVE
  CLOSED
}

enum SimulatorRecordStatus {
  PENDING
  IN_PROGRESS
  COMPLETED
  CANCELLED
}

enum TheoryExamStatus {
  PENDING
  IN_PROGRESS
  COMPLETED
  VOIDED
}

// ============================================================
// 1. 用户
// ============================================================

model User {
  id           String  @id @default(uuid()) @db.Uuid
  name         String
  gender       String?
  phone        String? @unique
  email        String? @unique
  profile      Json?

  // 是否具备教员资格
  isInstructor Boolean @default(false) @map("is_instructor")

  // 登录认证
  username     String?  @unique
  employeeNo   String?  @unique @map("employee_no")
  passwordHash String?  @map("password_hash")
  isActive     Boolean  @default(true) @map("is_active")

  // ---- 理论考试 ----

  createdTheoryExercises TheoryExercise[]
    @relation("TheoryExerciseCreator")

  theoryExamsAsTrainee TheoryExam[]
    @relation("TheoryExamTrainee")

  theoryExamsAsInstructor TheoryExam[]
    @relation("TheoryExamInstructor")

  // ---- 模拟机练习库 ----

  simulatorExercisesCreated SimulatorExercise[]
    @relation("SimulatorExerciseCreator")

  // ---- 模拟机培训计划 ----

  simulatorPlansCreated SimulatorPlan[]
    @relation("SimulatorPlanCreator")

  simulatorAssignmentsAsInstructor SimulatorAssignment[]
    @relation("SimulatorAssignmentInstructor")

  simulatorAssignmentTraineesAsTrainee SimulatorAssignmentTrainee[]
    @relation("SimulatorAssignmentTraineeUser")

  // ---- 实际培训 ----

  simulatorRecordsAsInstructor SimulatorRecord[]
    @relation("SimulatorRecordInstructor")

  simulatorRecordsAsTrainee SimulatorRecord[]
    @relation("SimulatorRecordTrainee")

  // ---- 系统日志 ----

  eventLogs EventLog[]
    @relation("EventLogActor")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@map("user")
}

// ============================================================
// 2. 理论题库目录
// ============================================================

model TheoryCategory {
  id   String @id @default(uuid()) @db.Uuid
  name String

  parentId String? @map("parent_id") @db.Uuid

  parent TheoryCategory? @relation(
    "TheoryCategoryTree",
    fields: [parentId],
    references: [id],
    onDelete: Restrict
  )

  children TheoryCategory[] @relation("TheoryCategoryTree")

  treeType  CategoryTreeType @default(LOCAL) @map("tree_type")
  sortOrder Int @default(0) @map("sort_order")

  theoryItems TheoryDb[] @relation("TheoryCategoryItems")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([parentId, sortOrder])
  @@index([treeType])
  @@map("theory-category")
}

// ============================================================
// 3. 理论题库
// ============================================================

model TheoryDb {
  id      String       @id @default(uuid()) @db.Uuid
  content String
  type    QuestionType
  answer  String
  explain String?

  // 原题库试题编号
  examNo String? @map("exam_no")

  // 所属目录
  categoryId String? @map("category_id") @db.Uuid

  category TheoryCategory? @relation(
    "TheoryCategoryItems",
    fields: [categoryId],
    references: [id],
    onDelete: Restrict
  )

  // 软删除，避免破坏已有试卷
  isActive Boolean @default(true) @map("is_active")

  // 被哪些试卷引用
  exerciseQuestions TheoryExerciseQuestion[]

  // 历史考试答案引用
  examAnswers TheoryExamAnswer[]

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([categoryId])
  @@index([examNo])
  @@index([isActive])
  @@map("theory-db")
}

// ============================================================
// 4. 理论试卷
// ============================================================

model TheoryExercise {
  id          String  @id @default(uuid()) @db.Uuid
  name        String
  description String?

  createdById String @map("created_by_id") @db.Uuid

  createdBy User @relation(
    "TheoryExerciseCreator",
    fields: [createdById],
    references: [id],
    onDelete: Restrict
  )

  // 试卷中的题目
  questions TheoryExerciseQuestion[]

  // 使用该试卷产生的考试
  exams TheoryExam[]

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([createdById])
  @@map("theory-exercise")
}

// ============================================================
// 5. 理论试卷题目关联
// 一道题可以进入多套试卷
// 一套试卷可以包含多道题
// ============================================================

model TheoryExerciseQuestion {
  id String @id @default(uuid()) @db.Uuid

  exerciseId String @map("exercise_id") @db.Uuid

  exercise TheoryExercise @relation(
    fields: [exerciseId],
    references: [id],
    onDelete: Cascade
  )

  questionId String @map("question_id") @db.Uuid

  question TheoryDb @relation(
    fields: [questionId],
    references: [id],
    onDelete: Restrict
  )

  sortOrder Int @default(0) @map("sort_order")

  score Decimal @default(0) @db.Decimal(8, 2)

  @@unique([exerciseId, sortOrder])
  @@index([questionId])
  @@map("theory-exercise-question")
}

// ============================================================
// 6. 理论考试实际记录
// 一条记录 = 一名学员的一次实际考试
// ============================================================

model TheoryExam {
  id String @id @default(uuid()) @db.Uuid

  // 原始试卷可以被删除，但历史考试快照必须保留
  exerciseId String? @map("exercise_id") @db.Uuid

  exercise TheoryExercise? @relation(
    fields: [exerciseId],
    references: [id],
    onDelete: SetNull
  )

  // 考试开始时保存整套试卷快照
  exerciseSnapshot Json @map("exercise_snapshot")

  traineeId String @map("trainee_id") @db.Uuid

  trainee User @relation(
    "TheoryExamTrainee",
    fields: [traineeId],
    references: [id],
    onDelete: Restrict
  )

  instructorId String @map("instructor_id") @db.Uuid

  instructor User @relation(
    "TheoryExamInstructor",
    fields: [instructorId],
    references: [id],
    onDelete: Restrict
  )

  status TheoryExamStatus @default(PENDING)

  score Decimal? @db.Decimal(8, 2)

  startedAt   DateTime? @map("started_at")
  completedAt DateTime? @map("completed_at")

  // 每道题的实际作答
  answers TheoryExamAnswer[]

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([traineeId, createdAt])
  @@index([instructorId, createdAt])
  @@index([exerciseId])
  @@map("theory-exam")
}

// ============================================================
// 7. 理论考试答案及历史题目快照
// ============================================================

model TheoryExamAnswer {
  id String @id @default(uuid()) @db.Uuid

  examId String @map("exam_id") @db.Uuid

  exam TheoryExam @relation(
    fields: [examId],
    references: [id],
    onDelete: Cascade
  )

  // 原始题目引用，仅用于追溯
  // 原题被删除时不影响历史考试
  questionId String? @map("question_id") @db.Uuid

  question TheoryDb? @relation(
    fields: [questionId],
    references: [id],
    onDelete: SetNull
  )

  sortOrder Int @default(0) @map("sort_order")

  // 当时的题干、题型、选项、标准答案、解析等
  questionSnapshot Json @map("question_snapshot")

  // 学员实际作答
  answer String?

  // 本题得分
  score Decimal? @db.Decimal(8, 2)

  // 本题当时的满分
  maxScore Decimal @default(0) @map("max_score") @db.Decimal(8, 2)

  @@unique([examId, sortOrder])
  @@index([questionId])
  @@map("theory-exam-answer")
}

// ============================================================
// 8. 模拟机目录
// 只负责目录树，不存放练习业务数据
// ============================================================

model SimulatorCategory {
  id   String @id @default(uuid()) @db.Uuid
  name String

  parentId String? @map("parent_id") @db.Uuid

  parent SimulatorCategory? @relation(
    "SimulatorCategoryTree",
    fields: [parentId],
    references: [id],
    onDelete: Restrict
  )

  children SimulatorCategory[] @relation("SimulatorCategoryTree")

  treeType SimulatorTreeType @default(CUSTOM) @map("tree_type")

  sortOrder Int @default(0) @map("sort_order")

  exercises SimulatorExercise[]

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([parentId, sortOrder])
  @@map("simulator-category")
}

// ============================================================
// 9. 模拟机完整练习
// 一条 JSON = 一整套完整练习
// ============================================================

model SimulatorExercise {
  id   String @id @default(uuid()) @db.Uuid
  name String
  data Json

  categoryId String @map("category_id") @db.Uuid

  category SimulatorCategory @relation(
    fields: [categoryId],
    references: [id],
    onDelete: Restrict
  )

  createdById String @map("created_by_id") @db.Uuid

  createdBy User @relation(
    "SimulatorExerciseCreator",
    fields: [createdById],
    references: [id],
    onDelete: Restrict
  )

  // 被计划安排引用
  assignments SimulatorAssignment[]

  // 历史执行记录
  records SimulatorRecord[]

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([categoryId])
  @@index([createdById])
  @@map("simulator-exercise")
}

// ============================================================
// 10. 模拟机培训计划
// ============================================================

model SimulatorPlan {
  id   String @id @default(uuid()) @db.Uuid
  name String

  startDate   DateTime? @map("start_date") @db.Date
  endDate     DateTime? @map("end_date") @db.Date

  status SimulatorPlanStatus @default(DRAFT)

  description String?

  createdById String @map("created_by_id") @db.Uuid

  createdBy User @relation(
    "SimulatorPlanCreator",
    fields: [createdById],
    references: [id],
    onDelete: Restrict
  )

  assignments SimulatorAssignment[]

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([status, startDate])
  @@map("simulator-plan")
}

// ============================================================
// 11. 模拟机培训安排
// 一条安排 = 一个计划 + 一个教员 + 一套练习 + 一个时间
// ============================================================

model SimulatorAssignment {
  id String @id @default(uuid()) @db.Uuid

  planId String @map("plan_id") @db.Uuid

  plan SimulatorPlan @relation(
    fields: [planId],
    references: [id],
    onDelete: Cascade
  )

  // 计划教员
  instructorId String @map("instructor_id") @db.Uuid

  instructor User @relation(
    "SimulatorAssignmentInstructor",
    fields: [instructorId],
    references: [id],
    onDelete: Restrict
  )

  // 计划练习
  exerciseId String @map("exercise_id") @db.Uuid

  exercise SimulatorExercise @relation(
    fields: [exerciseId],
    references: [id],
    onDelete: Restrict
  )

  scheduledAt DateTime? @map("scheduled_at")

  // 安排取消信息
  cancelledAt DateTime? @map("cancelled_at")
  cancelReason String? @map("cancel_reason")

  remark String?

  trainees SimulatorAssignmentTrainee[]

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([planId])
  @@index([instructorId, scheduledAt])
  @@index([exerciseId])
  @@map("simulator-assignment")
}

// ============================================================
// 12. 安排学员关联
// 一条安排可以有多个学员
// ============================================================

model SimulatorAssignmentTrainee {
  id String @id @default(uuid()) @db.Uuid

  assignmentId String @map("assignment_id") @db.Uuid

  assignment SimulatorAssignment @relation(
    fields: [assignmentId],
    references: [id],
    onDelete: Cascade
  )

  traineeId String @map("trainee_id") @db.Uuid

  trainee User @relation(
    "SimulatorAssignmentTraineeUser",
    fields: [traineeId],
    references: [id],
    onDelete: Restrict
  )

  // 一个学员可以有多次实际执行
  records SimulatorRecord[]

  createdAt DateTime @default(now()) @map("created_at")

  @@unique([assignmentId, traineeId])
  @@index([traineeId])
  @@map("simulator-assignment-trainee")
}

// ============================================================
// 13. 模拟机实际培训记录
// 一条记录 = 一个学员的一次实际培训
// ============================================================

model SimulatorRecord {
  id String @id @default(uuid()) @db.Uuid

  // 对应计划学员，计划外培训为空
  assignmentTraineeId String? @map("assignment_trainee_id") @db.Uuid

  assignmentTrainee SimulatorAssignmentTrainee? @relation(
    fields: [assignmentTraineeId],
    references: [id],
    onDelete: SetNull
  )

  // 实际教员
  instructorId String @map("instructor_id") @db.Uuid

  instructor User @relation(
    "SimulatorRecordInstructor",
    fields: [instructorId],
    references: [id],
    onDelete: Restrict
  )

  // 实际学员
  traineeId String @map("trainee_id") @db.Uuid

  trainee User @relation(
    "SimulatorRecordTrainee",
    fields: [traineeId],
    references: [id],
    onDelete: Restrict
  )

  // 实际使用的练习
  exerciseId String? @map("exercise_id") @db.Uuid

  exercise SimulatorExercise? @relation(
    fields: [exerciseId],
    references: [id],
    onDelete: SetNull
  )

  // 实际执行时的完整练习快照
  exerciseSnapshot Json @map("exercise_snapshot")

  startedAt   DateTime? @map("started_at")
  completedAt DateTime? @map("completed_at")

  status SimulatorRecordStatus @default(PENDING)

  result String?
  remark String?

  evaluation SimulatorEvaluation?

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([traineeId, startedAt])
  @@index([instructorId, startedAt])
  @@index([assignmentTraineeId])
  @@index([exerciseId])
  @@map("simulator-record")
}

// ============================================================
// 14. 模拟机培训评价
// 一条实际培训记录对应一条评价
// 学员自评和教员评价分开保存
// ============================================================

model SimulatorEvaluation {
  id String @id @default(uuid()) @db.Uuid

  recordId String @unique @map("record_id")

  record SimulatorRecord @relation(
    fields: [recordId],
    references: [id],
    onDelete: Cascade
  )

  // 学员自评
  traineeContent String? @map("trainee_content")
  traineeDetail  Json?   @map("trainee_detail")

  // 教员评价
  instructorContent String? @map("instructor_content")
  instructorDetail  Json?   @map("instructor_detail")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@map("simulator-evaluation")
}

// ============================================================
// 15. 系统事件日志
// ============================================================

model EventLog {
  id String @id @default(uuid()) @db.Uuid

  userId String? @map("user_id") @db.Uuid

  user User? @relation(
    "EventLogActor",
    fields: [userId],
    references: [id],
    onDelete: SetNull
  )

  // 用户姓名快照
  userName String @map("user_name")

  action  String
  content String

  ip     String?
  detail Json?

  createdAt DateTime @default(now()) @map("created_at")

  @@index([createdAt])
  @@index([userId, createdAt])
  @@index([action, createdAt])
  @@map("event-log")
}

```

# **三、Prisma 7.3 配置文件**

因为你目前使用 Prisma 7.3，数据库连接地址放在项目根目录的 `prisma.config.mjs`。

```

import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",

  migrations: {
    path: "prisma/migrations",
  },

  datasource: {
    url: env("DATABASE_URL"),
  },
});

```

你的 `.env` 保持：

```
DATABASE_URL="postgresql://用户名:密码@localhost:5432/e_train?schema=public"
```

# **四、我对关系和数据库约束的检查**

这部分比较重要。我逐个检查了 User 的反向关系，以及所有模型之间的关系。

## **1. User 反向关系检查**

关系全部有对应模型

| User 反向关系                              | 对应模型                       | 关系名称                           |
| -------------------------------------- | -------------------------- | ------------------------------ |
| `createdTheoryExercises`               | TheoryExercise             | TheoryExerciseCreator          |
| `theoryExamsAsTrainee`                 | TheoryExam                 | TheoryExamTrainee              |
| `theoryExamsAsInstructor`              | TheoryExam                 | TheoryExamInstructor           |
| `simulatorExercisesCreated`            | SimulatorExercise          | SimulatorExerciseCreator       |
| `simulatorPlansCreated`                | SimulatorPlan              | SimulatorPlanCreator           |
| `simulatorAssignmentsAsInstructor`     | SimulatorAssignment        | SimulatorAssignmentInstructor  |
| `simulatorAssignmentTraineesAsTrainee` | SimulatorAssignmentTrainee | SimulatorAssignmentTraineeUser |
| `simulatorRecordsAsInstructor`         | SimulatorRecord            | SimulatorRecordInstructor      |
| `simulatorRecordsAsTrainee`            | SimulatorRecord            | SimulatorRecordTrainee         |
| `eventLogs`                            | EventLog                   | EventLogActor                  |

所有 User 多重关联都使用了明确的 `@relation` 名称，避免 Prisma 无法判断两张表之间的多条关系。

## **2. 其他模型关系检查**

| 主模型                        | 关联模型                       | 关系      | 删除策略     |
| -------------------------- | -------------------------- | ------- | -------- |
| TheoryCategory             | TheoryCategory             | 父子目录    | Restrict |
| TheoryCategory             | TheoryDb                   | 目录与题目   | Restrict |
| TheoryExercise             | TheoryExerciseQuestion     | 试卷与题目   | Cascade  |
| TheoryDb                   | TheoryExerciseQuestion     | 原始题目    | Restrict |
| TheoryExercise             | TheoryExam                 | 试卷与考试   | SetNull  |
| TheoryExam                 | TheoryExamAnswer           | 考试与答案   | Cascade  |
| TheoryDb                   | TheoryExamAnswer           | 历史题目    | SetNull  |
| SimulatorCategory          | SimulatorExercise          | 目录与练习   | Restrict |
| SimulatorPlan              | SimulatorAssignment        | 计划与安排   | Cascade  |
| SimulatorAssignment        | SimulatorAssignmentTrainee | 安排与学员   | Cascade  |
| SimulatorAssignmentTrainee | SimulatorRecord            | 计划与实际记录 | SetNull  |
| SimulatorExercise          | SimulatorRecord            | 练习与历史记录 | SetNull  |
| SimulatorRecord            | SimulatorEvaluation        | 执行与评价   | Cascade  |

有一个字段需要特别修正：`SimulatorEvaluation.recordId` 必须明确声明 UUID 类型。

```
recordId String @unique @map("record_id") @db.Uuid
```

不要遗漏 `@db.Uuid`。

## **3. 建议额外增加的数据库约束**

Prisma Schema 本身无法表达所有业务约束。以下几个约束建议在 PostgreSQL 迁移 SQL 中增加。

```
-- 培训计划：结束日期不能早于开始日期
ALTER TABLE "simulator-plan"
ADD CONSTRAINT "simulator_plan_date_check"
CHECK (
  "start_date" IS NULL
  OR "end_date" IS NULL
  OR "end_date" >= "start_date"
);

-- 实际培训：结束时间不能早于开始时间
ALTER TABLE "simulator-record"
ADD CONSTRAINT "simulator_record_time_check"
CHECK (
  "started_at" IS NULL
  OR "completed_at" IS NULL
  OR "completed_at" >= "started_at"
);

-- 理论考试：结束时间不能早于开始时间
ALTER TABLE "theory-exam"
ADD CONSTRAINT "theory_exam_time_check"
CHECK (
  "started_at" IS NULL
  OR "completed_at" IS NULL
  OR "completed_at" >= "started_at"
);
```

另外还有一些必须由 Express 后端保证的业务约束：

| 业务约束                       | 检查方式            |
| -------------------------- | --------------- |
| 教员必须 `isInstructor = true` | 后端验证            |
| 教员账号必须启用                   | 后端验证 `isActive` |
| 学员账号必须启用                   | 后端验证            |
| 实际学员必须与计划学员一致              | 事务内验证           |
| 实际执行时间不能早于计划创建时间（如有要求）     | 后端验证            |
| 取消的安排不能继续创建正常执行记录          | 后端验证            |
| 已完成的历史考试不能随意修改快照           | 后端权限控制          |
| 目录不能将自身设置为父目录              | 后端验证            |
| 不能形成目录循环引用                 | 后端递归验证          |

特别注意：`isInstructor` 是教员资格标记，不是互斥角色。一个人可以同时作为教员和学员。

# **五、最重要的：历史快照如何真正保存？**

光在 Schema 中增加 `Json` 字段还不够，必须在创建考试时，把当时的题目复制进去。

例如原始题库：

```
{
  "content": "以下哪项属于机场管制？",
  "type": "SINGLE_CHOICE",
  "answer": "A",
  "explain": "解析内容"
}
```

考试开始时，后端生成：

```
{
  "questionId": "原始题目UUID",
  "questionSnapshot": {
    "content": "以下哪项属于机场管制？",
    "type": "SINGLE_CHOICE",
    "answer": "A",
    "explain": "解析内容"
  },
  "answer": "B",
  "score": 0,
  "maxScore": 5
}
```

以后即使你修改了原题库：

- 修改题干，不影响历史考试。
- 修改选项，不影响历史考试。
- 修改标准答案，不影响历史考试。
- 修改解析，不影响历史考试。
- 删除原始题目，也不影响历史考试。

这里有一个细节：`questionSnapshot` 中的标准答案只能由后端保存，不能直接返回给正在参加考试的学员。

另外，`exerciseSnapshot` 只需要保存试卷名称、试卷 ID、题目数量等试卷级信息；每道题的完整内容由 `TheoryExamAnswer.questionSnapshot` 保存，避免重复存储。

## **六、几个实际业务操作的数据库流程**

**场景 A：创建培训计划**

1. 创建 `SimulatorPlan`
2. 创建多个 `SimulatorAssignment`
3. 为每条安排创建多个 `SimulatorAssignmentTrainee`

**场景 B：实际执行培训**

1. 读取原计划安排
2. 确定实际教员、学员、练习
3. 复制完整练习 JSON 到 `exerciseSnapshot`
4. 创建 `SimulatorRecord`
5. 学员自评和教员评价写入 `SimulatorEvaluation`

**场景 C：实际执行与计划不一致**

原计划

教员 A + 学员 B + 练习 X

实际执行

教员 C + 学员 B + 练习 Y

原计划完整保留

实际记录独立保存，`assignmentTraineeId` 仍然指向原计划中的学员 B。

## **七、迁移时特别注意**

你现在已经有数据，因此不要直接执行：

```
npx prisma db push --force-reset
```

这次调整有几个需要专门处理的地方：

| 变更                                   | 迁移注意事项                         |
| ------------------------------------ | ------------------------------ |
| `SimulatorDb` 改名 `SimulatorExercise` | 应重命名原表，保留 JSON 数据              |
| `SimulatorExercise` 新增 `name`        | 从现有 JSON 或人工映射回填               |
| `SimulatorAssignment.exerciseId`     | 原来引用目录，现在要映射到实际练习              |
| `SimulatorRecord.exerciseId`         | 同样需要映射，不能直接沿用目录 UUID           |
| `SimulatorEvaluation` 合并             | 将原两张评价表的数据合并                   |
| `TheoryExercise.source`              | 将 UUID 数组转换成关联表记录              |
| `TheoryExam` 增加快照                    | 老考试没有原始试卷信息的，不能凭空还原，需要标记为历史旧记录 |
| `SimulatorRecord.exerciseSnapshot`   | 老记录需要根据实际练习数据回填；无法确认的应标记为旧记录   |

尤其是原来的 `SimulatorAssignment.exerciseId` 和 `SimulatorRecord.exerciseId` 都指向 `SimulatorCategory`，现在改为 `SimulatorExercise`，这不是简单修改字段类型，而是一次真正的业务数据迁移。

## **八、我的最终评价**

这版结构已经比较适合你后续继续开发培训系统。

我认为最值得保留的三个设计是：

1. **计划与实际执行分离**：可以完整统计计划完成率、临时调整和实际培训情况。
2. **题库与考试快照分离**：题库可以持续更新，历史考试永远保持原貌。
3. **目录与业务数据分离**：以后你调整目录层级，不会影响实际培训记录。

还有一点：我没有把 Express 的 PostgreSQL Session 表放进这 15 张业务表中。如果你继续使用 `connect-pg-simple` 管理 Session，它可以独立维护，不需要为了 Prisma 统一管理而增加一套重复的 Session 模型。

**我建议下一步先做数据迁移方案，而不是马上改前端。** 先把原有数据安全迁移到这套结构，再逐步调整 React 和 Express 的接口。这样不会破坏你已经积累的题库、培训计划和历史记录。