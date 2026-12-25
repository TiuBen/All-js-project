在 React.js + Express.js + PostgreSQL 的项目中，我比较推荐采用 **RBAC（Role-Based Access Control，基于角色的访问控制）+ Permission（细粒度权限）** 的方案。

核心思想是：

**后端负责判断用户有没有权限，前端负责根据权限决定组件是否显示、是否禁用，以及能否操作。**

前端不能成为真正的安全屏障，所有关键 API 都必须由后端再次验证权限。

## **1. 整体架构**

**PostgreSQL 数据库**

用户、角色、权限、角色权限关联表

**Express.js 后端**

登录认证 → 获取用户角色 → 查询权限 → API 权限校验

**React.js 前端**

Zustand 保存权限 → 权限组件 → 控制页面、按钮、操作

**显示**

菜单、页面

**操作**

按钮、表单

**限制**

禁用、拒绝访问

## **2. 数据库怎么设计？**

建议至少有四张表：

| 表              | 作用             |
| -------------- | -------------- |
| User           | 用户信息           |
| Role           | 角色，例如管理员、教员、学员 |
| Permission     | 权限定义           |
| UserRole       | 用户与角色关联        |
| RolePermission | 角色与权限关联        |

这里实际上是五张表。

权限不要简单地设计成 `isAdmin`、`isTeacher` 这种布尔属性，而是采用具体的权限标识。

例如：

```
[
  "user.view",
  "user.create",
  "user.edit",
  "user.delete",

  "simulator.view",
  "simulator.create",
  "simulator.evaluate",

  "theory.view",
  "theory.edit",
  "theory.exam"
]
```

这样以后增加新角色、新功能，不需要不断修改 User 表。

## **3. 后端 Express.js 怎么配合？**

登录成功后，后端返回用户基本信息和权限列表。

例如：

```
{
  "user": {
    "id": "10001",
    "username": "zhangsan"
  },
  "roles": [
    "teacher"
  ],
  "permissions": [
    "simulator.view",
    "simulator.evaluate",
    "theory.view"
  ]
}
```

后端编写统一权限中间件：

```
function requirePermission(permission) {
  return (req, res, next) => {
    const permissions = req.user.permissions;

    if (!permissions.includes(permission)) {
      return res.status(403).json({
        message: "没有操作权限"
      });
    }

    next();
  };
}
```

使用：

```
router.post(
  "/simulator/evaluate",
  authenticate,
  requirePermission("simulator.evaluate"),
  evaluateController
);
```

这样即使有人绕过 React，直接使用 Postman 请求 API，也无法执行没有权限的操作。

## **4. React.js 怎么设计权限组件？**

这是我最推荐的部分：封装一个通用的 `Permission` 组件。

例如：

```
<Permission permission="simulator.evaluate">
  <button onClick={handleEvaluate}>
    教员评价
  </button>
</Permission>
```

组件内部判断权限：

```
function Permission({
  permission,
  children,
  fallback = null
}) {
  const permissions = useAuthStore(
    state => state.permissions
  );

  const allowed = permissions.includes(permission);

  return allowed ? children : fallback;
}
```

这样任何页面都可以直接使用，不需要每个页面重复写权限判断。

## **5. 按钮能否点击？有三种展示方式**

建议权限组件支持三种模式：

**模式 A：无权限就隐藏**

有权限时

正常显示

删除记录无权限时完全不渲染按钮。

**模式 B：无权限就禁用**

无权限时

不可点击

删除记录保留按钮，让用户知道该功能存在，但不能操作。

**模式 C：无权限显示提示**

无权限时

拒绝操作

删除记录 🔒可以额外提示：需要管理员权限。

我建议组件提供 `mode` 属性：

```
<Permission
  permission="user.delete"
  mode="hide"
>
  <DeleteButton />
</Permission>
```

```
<Permission
  permission="user.delete"
  mode="disable"
>
  <DeleteButton />
</Permission>
```

## **6. 不仅仅是按钮，还应该支持页面级权限**

例如：

```
<Permission permission="simulator.view">
  <SimulatorPage />
</Permission>
```

还可以控制：

- 左侧菜单是否显示。
- 某个 Tab 是否显示。
- 表格中的操作列是否显示。
- 编辑表单是否允许修改。
- 某些字段是否只读。
- 是否允许新增、删除、审核。
- 是否允许查看其他员工的培训记录。

特别是你的 e-train 培训系统，教员、学员、管理员可能看到相同的培训记录，但允许操作的内容完全不同。

例如：

| 功能     | 管理员 | 教员 | 学员 |
| ------ | --- | -- | -- |
| 查看培训记录 | ✓   | ✓  | ✓  |
| 创建培训安排 | ✓   | ✓  | —  |
| 教员评价   | ✓   | ✓  | —  |
| 学员自我评价 | ✓   | —  | ✓  |
| 删除培训记录 | ✓   | —  | —  |

## **7. 我的架构建议**

建议把权限功能独立成一个模块：

```
src/
├── permissions/
│   ├── permission.constants.js
│   ├── Permission.jsx
│   ├── usePermission.js
│   └── permission.utils.js
│
├── stores/
│   └── useAuthStore.js
│
├── components/
│   └── ProtectedRoute.jsx
│
└── pages/
```

其中：

| 文件                      | 职责           |
| ----------------------- | ------------ |
| permission.constants.js | 统一权限标识       |
| Permission.jsx          | 控制组件显示、隐藏、禁用 |
| usePermission.js        | 提供权限判断 Hook  |
| permission.utils.js     | 权限判断工具函数     |
| useAuthStore.js         | 保存登录用户、角色、权限 |
| ProtectedRoute.jsx      | 控制页面访问       |

**特别建议：角色和权限分开设计。**

不要在 React 中写：

```
if (user.role === "teacher") {
  // 显示教员按钮
}
```

而是写：

```
if (hasPermission("simulator.evaluate")) {
  // 显示教员评价按钮
}
```

因为将来可能出现一个用户同时拥有教员和管理员身份，甚至某个学员临时获得特定操作权限。

这样你的系统就不需要不断修改前端角色判断逻辑。

**总结：** 我推荐你采用 RBAC + Permission + React 通用权限组件 + Express 权限中间件。

前端决定用户看到什么、能不能点击；后端决定用户实际上能不能执行操作。两边共用同一套权限标识，后续维护会非常方便。



是的，如果你的系统目前只有 **管理员、培训负责人、教员、普通员工、学员** 这五种角色，我认为没必要一开始就设计五张权限相关的表。

可以简化很多，同时保留以后扩展的能力。

## **1. 我推荐：User + Role + Permission 三层思路，但数据库只用两张表**

你现有的 `User` 表保留，另外增加一张 `RolePermission` 表。

**User 用户表**

每个用户增加一个 `role` 字段。

```
role: "TEACHER"
```

**RolePermission 角色权限表**

定义五种角色分别拥有哪些权限。

**React 权限组件**

根据用户权限决定页面、菜单、按钮的显示和可操作状态。

## **2. 五种角色直接定义**

```
export const USER_ROLES = {
  ADMIN: "ADMIN",
  TRAINING_MANAGER: "TRAINING_MANAGER",
  TEACHER: "TEACHER",
  EMPLOYEE: "EMPLOYEE",
  TRAINEE: "TRAINEE"
};
```

这里建议区分：

- `EMPLOYEE`：普通员工。
- `TRAINEE`：正在参加培训的学员。

两者虽然都可能是普通员工身份，但在系统里的业务权限不同。

## **3. 权限怎么存储？**

我建议暂时不增加独立 Permission 表。

可以直接在 `RolePermission` 中使用 JSON 数组：

| role             | permissions      |
| ---------------- | ---------------- |
| ADMIN            | 全部权限             |
| TRAINING_MANAGER | 培训安排、人员管理、培训记录管理 |
| TEACHER          | 培训记录查看、教员评价      |
| EMPLOYEE         | 查看个人信息           |
| TRAINEE          | 查看培训安排、学员自我评价    |

例如：

```
{
  "role": "TEACHER",
  "permissions": [
    "simulator.view",
    "simulator.evaluate",
    "theory.view",
    "theory.evaluate"
  ]
}
```

## **4. Prisma 可以这样设计**

User 表增加：

```
model User {
  id   String @id @default(uuid())
  role String @default("EMPLOYEE")

  // 其他原有字段保持不变
}
```

新增：

```
model RolePermission {
  id          String   @id @default(uuid())
  role        String   @unique
  permissions Json

  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  @@map("role_permission")
}
```

这样数据库只增加一张表。

## **5. 以后 React 使用起来也很简单**

```
<Permission permission="simulator.evaluate">
  <Button onClick={handleEvaluate}>
    教员评价
  </Button>
</Permission>
```

不需要关心当前用户究竟是教员还是管理员，只需要判断有没有对应权限。

## **6. 还有一个值得考虑的问题**

你的培训系统中，可能存在这样的情况：

一个用户既是普通员工，又是某些培训项目的教员。

因此我建议：

- `User.role`：代表用户在系统中的主要身份，五选一。
- `RolePermission`：决定这个身份拥有的系统功能权限。
- 特殊的培训业务身份：以后可以通过培训记录、教员安排等业务关系判断，不要全部塞进全局角色。

**我的建议是先采用这套两张表的轻量方案，不必上完整 RBAC。** 对你目前的五种角色完全够用，而且 React 和 Express 都能共用同一套权限标识。



有用，而且这正是我前面设计 `RolePermission` 的主要目的。

不过我想明确一点：**数据库负责定义权限，React 负责根据权限控制组件。两者配合，而不是让 React 自己判断用户角色。**

我给你整理一个更适合当前 e-train 系统的实现思路。

## **1. 数据库负责保存权限**

例如五种角色：

| 角色               | 权限               |
| ---------------- | ---------------- |
| ADMIN            | 全部权限             |
| TRAINING_MANAGER | 培训安排、人员管理、培训记录管理 |
| TEACHER          | 教员评价、查看培训记录      |
| EMPLOYEE         | 查看个人信息           |
| TRAINEE          | 学员自我评价、查看培训安排    |

`RolePermission` 表保存对应关系。

用户登录后，Express 返回：

```
{
  "user": {
    "id": "10001",
    "username": "张三",
    "role": "TEACHER"
  },
  "permissions": [
    "simulator.view",
    "simulator.evaluate",
    "theory.view",
    "theory.evaluate"
  ]
}
```

## **2. Zustand 保存当前用户权限**

`useAuthStore.js`

```
import { create } from "zustand";

export const useAuthStore = create((set) => ({
  user: null,
  permissions: [],

  setAuth: (user, permissions) => {
    set({ user, permissions });
  },

  clearAuth: () => {
    set({
      user: null,
      permissions: []
    });
  }
}));
```

登录成功后调用：

```
useAuthStore.getState().setAuth(
  data.user,
  data.permissions
);
```

## **3. 封装一个通用 Permission 组件**

这是最重要的部分。

`Permission.jsx`

```
import { useAuthStore } from "@/stores/useAuthStore";

export default function Permission({
  permission,
  children,
  fallback = null,
  mode = "hide"
}) {
  const permissions = useAuthStore(
    state => state.permissions
  );

  const allowed = permissions.includes(permission);

  if (allowed) {
    return children;
  }

  if (mode === "hide") {
    return fallback;
  }

  if (mode === "disable") {
    return (
      <div className="permission-disabled">
        {children}
      </div>
    );
  }

  return fallback;
}
```

## **4. 实际使用效果**

**场景 A：没有权限就不显示按钮**

```
<Permission permission="simulator.evaluate">
  <button onClick={handleEvaluate}>
    教员评价
  </button>
</Permission>
```

**场景 B：没有权限就禁用按钮**

```
<Permission
  permission="simulator.delete"
  mode="disable"
>
  <button onClick={handleDelete}>
    删除记录
  </button>
</Permission>
```

注意：上面的 `disable` 只是包裹容器，并没有真正禁用按钮。实际项目中建议使用专门的 `PermissionButton`，将 `disabled` 属性直接传给按钮。

**场景 C：控制整个 Tab**

```
<Permission permission="theory.manage">
  <TabsContent value="theory-manage">
    <TheoryManage />
  </TabsContent>
</Permission>
```

**场景 D：控制菜单**

```
<Permission permission="user.manage">
  <MenuItem>
    用户管理
  </MenuItem>
</Permission>
```

## **5. 再封装一个 usePermission Hook**

有些时候不需要组件包裹，直接在 JS 逻辑中判断更加方便。

```
export function usePermission() {
  const permissions = useAuthStore(
    state => state.permissions
  );

  const hasPermission = (permission) =>
    permissions.includes(permission);

  const hasAnyPermission = (list) =>
    list.some(p => permissions.includes(p));

  const hasAllPermissions = (list) =>
    list.every(p => permissions.includes(p));

  return {
    hasPermission,
    hasAnyPermission,
    hasAllPermissions
  };
}
```

使用：

```
const { hasPermission } = usePermission();

const canDelete = hasPermission("simulator.delete");

return (
  <>
    {canDelete && <DeleteButton />}
  </>
);
```

## **6. 最终建议的项目结构**

```
src/
├── stores/
│   └── useAuthStore.js
│
├── permissions/
│   ├── Permission.jsx
│   ├── PermissionButton.jsx
│   ├── usePermission.js
│   └── permission.constants.js
│
├── components/
│   └── ProtectedRoute.jsx
│
└── pages/
```

## **7. 我特别建议你注意一个问题**

你的系统有五种角色，但权限控制最好分成两个层面：

| 权限层面 | 示例                   | 控制内容           |
| ---- | -------------------- | -------------- |
| 功能权限 | `simulator.evaluate` | 能不能进行教员评价      |
| 数据权限 | `record.owner`       | 能不能查看、修改某条培训记录 |

例如，两个教员都有 `simulator.evaluate` 权限，但不代表教员 A 可以修改教员 B 负责的所有培训记录。

因此，后端还需要根据具体业务关系判断数据访问范围。

**结论：** 前面那套设计完全可以实现你想要的功能。我建议最终采用 `RolePermission + Zustand + Permission组件 + usePermission Hook + Express中间件`。

这样以后开发任何页面，只需要给组件指定权限标识，就能统一控制显示和操作，不需要在每个页面反复判断五种角色。