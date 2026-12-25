我认为这个方向是合理的，而且比之前的 `SimulatorAssignment`、`SimulatorAssignmentTrainee` 两层关联表更符合你现在描述的业务。

我建议模拟机模块最终只保留 **3 张表**：

1. `SimulatorExercise`：同时承担目录和练习内容的存储，通过 `parentId` 自关联形成一级目录、二级练习。
2. `SimulatorPlan`：一条记录就是一份培训计划，直接保存 `teachers` 和 `students` 两个 UUID 数组。
3. `SimulatorRecord`：计划创建后，按照学员逐人生成实际培训记录。每条记录保存该学员可选择的 `availableTeachers`，实际由哪位教员执行，则由 `instructorId` 记录。

这里有一个重要区别：**计划里的 teachers 是可选教员名单，Record 里的 instructorId 才是最终实际执行教员。** 两者不要混为一谈。

另外，模拟机练习内容建议保留 JSON 快照。即使以后修改了 `SimulatorExercise.data`，也不会改变已经生成的培训记录。

## **一、最终关系结构**

```

User
 ├── 创建 SimulatorPlan
 ├── 作为 SimulatorRecord 的实际教员
 └── 作为 SimulatorRecord 的学员

SimulatorExercise
 ├── parentId = null       一级目录
 └── parentId = 一级目录ID  二级练习

SimulatorPlan
 ├── teachers: [教员UUID, ...]
 ├── students: [学员UUID, ...]
 └── exerciseId: 练习UUID
          │
          │ 创建计划时，按 students 逐人生成
          ▼
SimulatorRecord
 ├── traineeId: 当前学员UUID
 ├── availableTeachers: [教员UUID, ...]
 ├── instructorId: 实际执行教员（初始为空）
 └── exerciseSnapshot: 创建记录时的练习快照

```

## **二、schema.prisma**

下面的代码可以替换你原来的 `User`、`SimulatorDb`、`SimulatorCategory`、`SimulatorPlan`、`SimulatorAssignment`、`SimulatorAssignmentTrainee`、`SimulatorRecord` 相关模型。

理论考试、自评、教员评价、事件日志等其他模型可以继续保留。

### **1. User 用户表**

保留你原有的用户字段、理论考试和事件日志关联，只调整模拟机模块的关联关系。

```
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

  // 理论考试相关
  createdTheoryExercises TheoryExercise[] @relation("TheoryExerciseCreater")
  theoryExamsAsTrainee   TheoryExam[]     @relation("TheoryExamTrainee")
  theoryExamsAsTeacher   TheoryExam[]     @relation("TheoryExamTeacher")

  // 事件日志
  eventLogs EventLog[] @relation("EventLogActor")

  // 模拟机：创建的练习
  createdSimulatorExercises SimulatorExercise[] @relation("SimulatorExerciseCreater")

  // 模拟机：创建的培训计划
  simulatorPlansCreated SimulatorPlan[] @relation("SimulatorPlanCreater")

  // 模拟机：实际担任教员
  simulatorRecordsAsInstructor SimulatorRecord[] @relation("SimulatorRecordInstructor")

  // 模拟机：实际参加培训的学员
  simulatorRecordsAsTrainee SimulatorRecord[] @relation("SimulatorRecordTrainee")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@map("user")
}
```

### **2. SimulatorExercise 模拟机练习库**

这里把之前的 `SimulatorCategory` 和 `SimulatorDb` 合并。

我建议使用 `nodeType` 区分目录和练习：

- `FOLDER`：一级目录，没有练习数据。
- `EXERCISE`：二级练习，包含完整的 JSON 数据。

```
enum SimulatorExerciseType {
  FOLDER
  EXERCISE
}

/// 模拟机练习库：目录和练习内容合并
model SimulatorExercise {
  id   String @id @default(uuid()) @db.Uuid
  name String

  // 节点类型：目录 / 练习
  nodeType SimulatorExerciseType @default(FOLDER) @map("node_type")

  // 父级目录
  parentId String?            @map("parent_id") @db.Uuid
  parent   SimulatorExercise? @relation(
    "SimulatorExerciseTree",
    fields: [parentId],
    references: [id],
    onDelete: Restrict
  )

  // 子级目录或练习
  children SimulatorExercise[] @relation("SimulatorExerciseTree")

  // 练习完整内容
  // FOLDER 类型为空，EXERCISE 类型保存完整 JSON
  data Json?

  // 同级排序
  sortOrder Int @default(0) @map("sort_order")

  // 创建人
  createrId String @map("creater_id") @db.Uuid
  creater   User   @relation(
    "SimulatorExerciseCreater",
    fields: [createrId],
    references: [id],
    onDelete: Restrict
  )

  // 被培训计划引用
  plans SimulatorPlan[] @relation("SimulatorPlanExercise")

  // 被实际培训记录引用
  records SimulatorRecord[] @relation("SimulatorRecordExercise")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([parentId, sortOrder])
  @@index([nodeType])
  @@map("simulator-exercise")
}
```

例如数据库里面的数据可以是：

| id     | name | nodeType | parentId | data |
| ------ | ---- | -------- | -------- | ---- |
| UUID-A | 塔台管制 | FOLDER   | null     | null |
| UUID-B | 进近管制 | FOLDER   | null     | null |
| UUID-C | 正常运行 | EXERCISE | UUID-A   | JSON |
| UUID-D | 特殊情况 | EXERCISE | UUID-A   | JSON |
| UUID-E | 雷达引导 | EXERCISE | UUID-B   | JSON |

这样后端查询时就可以通过 `children` 整理出目录结构。

注意：Prisma 自关联只负责关系，不会自动限制层级。后端需要校验 `FOLDER` 不能挂在 `EXERCISE` 下面，且练习必须有合法的目录父级。

### **3. SimulatorPlan 培训计划**

这里按照你的想法，直接使用 PostgreSQL 的 UUID 数组。

```
enum SimulatorPlanStatus {
  DRAFT
  ACTIVE
  CLOSED
}

/// 模拟机培训计划
model SimulatorPlan {
  id   String @id @default(uuid()) @db.Uuid
  name String

  // 计划日期
  startDate DateTime? @map("start_date") @db.Date
  endDate   DateTime? @map("end_date") @db.Date

  status      SimulatorPlanStatus @default(DRAFT)
  description String?

  // 培训练习
  exerciseId String            @map("exercise_id") @db.Uuid
  exercise   SimulatorExercise @relation(
    "SimulatorPlanExercise",
    fields: [exerciseId],
    references: [id],
    onDelete: Restrict
  )

  // 计划教员 UUID 数组
  // PostgreSQL: uuid[]
  teachers String[] @db.Uuid

  // 计划学员 UUID 数组
  // PostgreSQL: uuid[]
  students String[] @db.Uuid

  // 创建人
  createrId String @map("creater_id") @db.Uuid
  creater   User   @relation(
    "SimulatorPlanCreater",
    fields: [createrId],
    references: [id],
    onDelete: Restrict
  )

  // 根据学员生成的实际培训记录
  records SimulatorRecord[] @relation("SimulatorRecordPlan")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([exerciseId])
  @@index([createrId])
  @@map("simulator-plan")
}
```

这里有一个 Prisma 的限制需要特别注意：

`teachers` 和 `students` 虽然可以存储 UUID 数组，但它们**不是 Prisma 的 User 关系**，不能直接使用 `include: { teachers: true }`，数据库也无法通过外键保证这些 UUID 一定对应真实用户。

所以创建计划时，Express 必须验证：

- 每个 UUID 对应的 User 是否存在。
- 教员是否 `isInstructor = true`。
- 教员和学员账号是否启用。
- 数组中是否有重复 UUID。

如果以后非常需要数据库级外键约束，再考虑将这两个数组改成关联表；当前这版按你的要求保留数组。

### **4. SimulatorRecord 实际培训记录**

这是整个方案的核心。

我建议一名学员在一份计划中生成一条初始记录，后续可以在这条记录中选择实际教员。

```
enum SimulatorRecordStatus {
  PENDING
  IN_PROGRESS
  COMPLETED
  CANCELLED
}

/// 模拟机实际培训记录
/// 一条记录 = 一名学员在一份计划中的一次培训
model SimulatorRecord {
  id String @id @default(uuid()) @db.Uuid

  // 所属计划
  planId String        @map("plan_id") @db.Uuid
  plan   SimulatorPlan @relation(
    "SimulatorRecordPlan",
    fields: [planId],
    references: [id],
    onDelete: Restrict
  )

  // 当前学员
  traineeId String @map("trainee_id") @db.Uuid
  trainee   User   @relation(
    "SimulatorRecordTrainee",
    fields: [traineeId],
    references: [id],
    onDelete: Restrict
  )

  // 该学员可选择的教员
  // 创建记录时复制计划中的 teachers
  availableTeachers String[] @map("available_teachers") @db.Uuid

  // 实际执行教员
  // 初始为空，确定教员后再填写
  instructorId String? @map("instructor_id") @db.Uuid
  instructor   User?   @relation(
    "SimulatorRecordInstructor",
    fields: [instructorId],
    references: [id],
    onDelete: Restrict
  )

  // 实际使用的练习
  exerciseId String            @map("exercise_id") @db.Uuid
  exercise   SimulatorExercise @relation(
    "SimulatorRecordExercise",
    fields: [exerciseId],
    references: [id],
    onDelete: Restrict
  )

  // 练习内容快照
  // 永久保留创建记录时的练习内容
  exerciseSnapshot Json @map("exercise_snapshot")

  // 实际培训时间
  startedAt   DateTime? @map("started_at")
  completedAt DateTime? @map("completed_at")

  status SimulatorRecordStatus @default(PENDING)

  // 培训结果和备注
  result String?
  remark String?

  // 学员自评
  traineeEvaluation SimulatorTraineeEvaluation? @relation(
    "SimulatorTraineeEvaluationRecord"
  )

  // 教员评价
  instructorEvaluation SimulatorInstructorEvaluation? @relation(
    "SimulatorInstructorEvaluationRecord"
  )

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([planId])
  @@index([traineeId])
  @@index([instructorId])
  @@index([status])
  @@map("simulator-record")
}
```

这里保留了你原先的 `SimulatorTraineeEvaluation` 和 `SimulatorInstructorEvaluation` 两张评价表，所以模拟机业务表总数是 3 张，评价表仍然独立存在。如果你后续想进一步合并评价，也可以单独调整。

## **三、创建计划时，后端如何生成 Record？**

举个例子：

计划内容：

```
{
  name: "2026年12月模拟机培训",

  exerciseId: "练习UUID",

  teachers: [
    "教员A的UUID",
    "教员B的UUID",
    "教员C的UUID"
  ],

  students: [
    "学员1的UUID",
    "学员2的UUID",
    "学员3的UUID"
  ]
}
```

创建计划后，自动生成三条 `SimulatorRecord`：

**SimulatorPlan**

教员池

**A、B、C**

学员

**1、2、3**

**SimulatorRecord**

已生成

学员

**学员1**

可选教员

**A、B、C**

实际教员

待选择

**SimulatorRecord**

已生成

学员

**学员2**

可选教员

**A、B、C**

实际教员

待选择

**SimulatorRecord**

已生成

学员

**学员3**

可选教员

**A、B、C**

实际教员

待选择

生成逻辑应该放在一个 Prisma transaction 中：

```
async function createSimulatorPlan(data, createrId) {
  return prisma.$transaction(async (tx) => {
    // 1. 验证教员
    const teachers = await tx.user.findMany({
      where: {
        id: { in: data.teachers },
        isInstructor: true,
        isActive: true
      },
      select: { id: true }
    });

    if (teachers.length !== data.teachers.length) {
      throw new Error("教员列表中存在无效用户");
    }

    // 2. 验证学员
    const students = await tx.user.findMany({
      where: {
        id: { in: data.students },
        isActive: true
      },
      select: { id: true }
    });

    if (students.length !== data.students.length) {
      throw new Error("学员列表中存在无效用户");
    }

    // 3. 验证练习
    const exercise = await tx.simulatorExercise.findUnique({
      where: { id: data.exerciseId }
    });

    if (!exercise || exercise.nodeType !== "EXERCISE" || !exercise.data) {
      throw new Error("模拟机练习不存在或不是有效练习");
    }

    // 4. 创建计划
    const plan = await tx.simulatorPlan.create({
      data: {
        name: data.name,
        startDate: data.startDate,
        endDate: data.endDate,
        description: data.description,
        exerciseId: data.exerciseId,
        teachers: data.teachers,
        students: data.students,
        createrId,
        status: "ACTIVE"
      }
    });

    // 5. 按学员逐人生成实际培训记录
    await tx.simulatorRecord.createMany({
      data: students.map((student) => ({
        planId: plan.id,
        traineeId: student.id,

        // 每个学员都拥有完整的可选教员列表
        availableTeachers: data.teachers,

        // 实际教员尚未确定
        instructorId: null,

        exerciseId: exercise.id,

        // 保存创建时的完整练习快照
        exerciseSnapshot: exercise.data,

        status: "PENDING"
      }))
    });

    return plan;
  });
}
```

上面是基本版本。正式使用时，还应检查 `teachers`、`students` 数组是否重复，并且在数据库中确认学员不能被错误地赋予教员身份限制（如果你的业务允许同一用户兼任两种角色，则不应禁止）。

## **四、我认为这套结构有几个关键优势**

| 设计                     | 好处                    |
| ---------------------- | --------------------- |
| 练习目录和练习内容合并            | 少一张表，查询目录更直观          |
| Plan 直接存 UUID 数组       | 创建培训计划时不需要额外维护两张中间表   |
| Record 按学员生成           | 每个学员独立跟踪进度和评价         |
| availableTeachers 独立保存 | 计划修改后，不会自动改变已生成记录的教员池 |
| instructorId 独立保存      | 可以记录实际由谁执行            |
| exerciseSnapshot       | 保证历史培训内容不随练习库修改而变化    |

**还有两个业务规则我建议你确定下来：**

1. 创建计划后，如果修改 `SimulatorPlan.teachers`，不要自动覆盖已经生成的 `SimulatorRecord.availableTeachers`。需要同步时，明确执行一次批量更新。
2. 创建计划后，如果修改 `SimulatorPlan.students`，不要直接删除已有的 Record。已经产生培训记录的学员尤其不能被删除，应通过取消记录或保留历史的方式处理。

最后提醒一个容易忽略的地方：目前 `availableTeachers` 是 UUID 数组，数据库无法保证实际 `instructorId` 一定属于该数组。因此，用户选择实际教员时，Express 必须验证该教员同时满足 `isInstructor = true`、账号启用，并且 ID 存在于当前记录的 `availableTeachers` 中。

**我建议就以这套三表结构作为模拟机模块的基础版本。** 它已经能覆盖计划创建、按学员分配、教员选择、实际培训、自评和教员评价，不需要再引入 `SimulatorAssignment` 及其关联表。

原有 `User` 字段及部分关联设计参考：

Pasted text(5).txt
