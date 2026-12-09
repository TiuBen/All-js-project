我建议我们先只实现 **方式 1：React 网站输入账号密码登录**，暂时不考虑微信扫码，也不改动小程序的登录逻辑。

结合你现有的 Express.js + PostgreSQL + Prisma 技术栈，我推荐采用：

**React-JS + Express.js + PostgreSQL + Prisma + Argon2id + HttpOnly Cookie Session**

我比较倾向于使用 Cookie Session，而不是把 JWT 存在浏览器的 localStorage 中。对于你这种内部培训管理系统，账号密码登录、权限管理、退出登录和后续微信登录都比较容易统一。

## **一、整体登录架构**

**React-JS 网站**

账号 + 密码 + 登录按钮

HTTPS POST /api/auth/password

**Express.js**

1. 获取真实客户端 IP
2. 识别 IP 所属省份
3. 检查省份白名单
4. 查询用户及账号状态
5. 验证密码哈希
6. 创建登录 Session

**PostgreSQL**

用户、密码哈希、地区策略

**Session 存储**

Redis 或 PostgreSQL

**登录成功**

通过 HttpOnly Cookie 维持登录状态

## **二、我推荐的技术选择**

| 模块         | 推荐技术               | 用途          |
| ---------- | ------------------ | ----------- |
| 前端         | React-JS           | 登录页面        |
| 后端         | Express.js         | 登录接口        |
| 数据库        | PostgreSQL         | 用户和登录记录     |
| ORM        | Prisma             | 数据库操作       |
| 密码哈希       | Argon2id           | 安全存储密码      |
| Session    | express-session    | 管理登录状态      |
| Session 存储 | PostgreSQL 或 Redis | 持久化 Session |
| IP 识别      | MaxMind GeoLite2   | 识别省份        |
| 登录保护       | express-rate-limit | 防止暴力尝试      |

我不建议自己发明密码加密算法，也不建议明文保存密码。Argon2id 是优先考虑的密码哈希方案。

## **三、网站登录页面怎么设计？**

我建议采用比较简洁的内部管理系统风格，不需要太复杂。

**E-TRAIN**

培训管理系统

账号

请输入员工账号

密码

请输入登录密码

记住登录状态

忘记密码？

**登 录**

仅限授权员工使用

登录页面布局示意，不是实际登录接口。

我的建议：

- 账号使用员工编号或用户名，不建议强制手机号。
- 密码支持显示/隐藏。
- 不要提供公开注册功能。
- 忘记密码由管理员重置，或者以后接入微信身份验证。
- 记住登录状态应该通过 Session 有效期实现，而不是把密码保存在浏览器。

## **四、Express 后端具体怎么处理？**

建议先实现以下接口：

| 接口                   | 方法   | 功能       |
| -------------------- | ---- | -------- |
| `/api/auth/password` | POST | 账号密码登录   |
| `/api/auth/me`       | GET  | 获取当前登录用户 |
| `/api/auth/logout`   | POST | 退出登录     |

登录时的业务顺序：

```
收到账号密码
    ↓
IP 省份识别
    ↓
省份白名单验证
    ↓
查询 PostgreSQL 用户
    ↓
检查用户是否启用
    ↓
Argon2id 验证密码
    ↓
重新生成 Session ID
    ↓
设置 HttpOnly Cookie
    ↓
返回用户基本信息
```

这里有几个安全要求：

1. 登录接口增加频率限制，防止暴力破解。
2. 不区分账号不存在和密码错误，避免泄露用户信息。
3. 密码使用 Argon2id 哈希，不能加密后存储或明文存储。
4. 登录成功后重新生成 Session ID，避免 Session Fixation。
5. Cookie 使用 `HttpOnly`、`Secure`、`SameSite`。
6. 生产环境不能使用 `express-session` 默认的 MemoryStore。

这些做法与 Express 和 OWASP 的安全建议一致。

[image](https://www.google.com/s2/favicons?domain=https://expressjs.com\&sz=32)

Express.js+3



## **五、React 前端如何保持登录状态？**

我建议不要让 Zustand 或 localStorage 保存登录凭证。

React 的流程：

```
打开网站
   ↓
GET /api/auth/me
   ↓
检查 Session Cookie
   ↓
   ├── 已登录 → 进入系统
   │
   └── 未登录 → 跳转登录页
```

登录成功后：

```
await axios.post(
    "/api/auth/password",
    {
        username,
        password
    },
    {
        withCredentials: true
    }
);
```

后续请求：

```
axios.defaults.withCredentials = true;
```

建议使用 Nginx 将 `/api` 反向代理到 Express，让 React 和 API 使用同一个网站域名，这样 Cookie 配置会简单很多。

如果采用 Cookie Session，还需要做好 CSRF 防护，不能因为使用 HttpOnly Cookie 就忽略这一点。

## **六、我建议我们先确定两个技术细节**

这会决定后续给你的代码如何组织。

**1. 网站登录账号使用什么？**

员工编号 / 用户名

手机号

员工编号或手机号都可以

**2. Session 存在哪里？**

PostgreSQL（不额外部署 Redis）

Redis（独立 Session 存储）

**3. 你现有的用户表和密码体系？**

保留现有 User 表，增加或调整密码认证逻辑

新建独立认证表

先检查现有 Prisma Schema 再决定

确认方案

我个人倾向于：**员工编号/用户名 + PostgreSQL Session + 保留现有 User 表**。

这样改动最小，而且以后增加微信扫码登录时，只需要增加微信身份认证入口，不需要重新设计整个登录系统。
好，我们现在正式开始实现第一种登录方式。

我会按照已经确定的方案，采用以下约定：

已确定的技术方案

| 项目         | 选择                       |
| ---------- | ------------------------ |
| 前端         | React-JS（不使用 TypeScript） |
| 后端         | Express.js（ES Module）    |
| 数据库        | PostgreSQL               |
| ORM        | Prisma                   |
| 用户表        | 保留现有 User 表              |
| 登录账号       | 员工编号或用户名                 |
| 密码验证       | Argon2id                 |
| 登录状态       | express-session          |
| Session 存储 | PostgreSQL               |
| 身份凭证       | HttpOnly Cookie          |
| 地区限制       | 登录时检查省份白名单               |

我建议分成四个部分开发：

1. 后端基础设施：Session、数据库连接、密码验证。
2. 后端认证接口：登录、获取当前用户、退出登录。
3. React 登录页面：账号密码表单、登录状态维护、路由保护。
4. 地区限制：接入之前确定的 GeoIP 省份白名单。

先把第一、二部分的基础结构做好。

## **一、后端安装依赖**

在负责用户认证的 Express 项目中执行：

```
pnpm add express-session connect-pg-simple pg argon2 express-rate-limit
```

各依赖的用途：

| 依赖                 | 用途                      |
| ------------------ | ----------------------- |
| express-session    | 管理用户登录 Session          |
| connect-pg-simple  | 将 Session 存入 PostgreSQL |
| pg                 | PostgreSQL 连接池          |
| argon2             | 密码哈希验证                  |
| express-rate-limit | 限制登录尝试频率                |

你现有项目已经使用 Prisma，因此继续沿用现有 Prisma Client，不需要为了 Session 再增加第二套 ORM。

这里选择 `connect-pg-simple`，而不是自己编写 Session 存储逻辑。它可以独立管理 Session 表，不需要修改你的 User 表。

## **二、后端目录结构**

我建议在现有用户认证服务中增加以下结构：

```
user-info-api/
│
├── config/
│   ├── prisma.js
│   └── session.js
│
├── controllers/
│   └── authController.js
│
├── services/
│   └── authService.js
│
├── repositories/
│   └── userRepository.js
│
├── middleware/
│   ├── authenticate.js
│   └── loginRateLimit.js
│
├── routes/
│   └── authRoutes.js
│
├── app.js
├── server.js
└── .env
```

各部分职责：

- `userRepository.js`：只负责查询现有用户表。
- `authService.js`：处理密码验证和登录业务。
- `authController.js`：处理 HTTP 请求和响应。
- `session.js`：统一配置 PostgreSQL Session。
- `authenticate.js`：验证用户是否已经登录。
- `authRoutes.js`：集中管理认证接口。

这样以后增加微信扫码登录时，只需要新增微信认证服务，不必重新设计 Session 体系。

## **三、配置 PostgreSQL Session**

### **1. 环境变量&#x20;**`.env`

```
NODE_ENV=development

PORT=5183
HOST=0.0.0.0

DATABASE_URL="postgresql://用户名:密码@localhost:5432/e_train?schema=public"

SESSION_SECRET="请替换成至少32字节的随机高强度密钥"
```

生成随机密钥：

```
openssl rand -hex 48
```

### **2.&#x20;**`config/session.js`

```
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import pg from "pg";

const { Pool } = pg;

const PgSession = connectPgSimple(session);

// Session 使用独立 PostgreSQL 连接池
const sessionPool = new Pool({
    connectionString: process.env.DATABASE_URL,

    ssl: process.env.NODE_ENV === "production"
        ? { rejectUnauthorized: true }
        : false,

    max: 5,
});

export const sessionMiddleware = session({
    store: new PgSession({
        pool: sessionPool,

        tableName: "user_sessions",

        createTableIfMissing: true,

        pruneSessionInterval: 15 * 60,
    }),

    name: "e_train.sid",

    secret: process.env.SESSION_SECRET,

    resave: false,

    saveUninitialized: false,

    rolling: true,

    cookie: {
        httpOnly: true,

        secure: process.env.NODE_ENV === "production",

        sameSite: "lax",

        maxAge: 8 * 60 * 60 * 1000,
    },
});
```

这里有几个设计细节：

- Session 表自动创建，不需要手动写 Prisma Model。
- Cookie 中只保存 Session ID，不保存用户密码。
- 用户 ID 保存在服务器端 Session 中。
- 默认登录有效期为 8 小时。
- `rolling: true` 表示用户持续活动时续期。

注意：`rolling` 不意味着永久有效，Cookie 和 Session 都有过期时间。

如果生产环境 PostgreSQL 使用自签名证书，需要正确配置 CA，而不是直接关闭证书校验。

## **四、用户查询与密码认证**

这里我想先避免一个问题：**不能凭空修改你现有 User 表的字段。**

你之前分享过的 e-train Prisma Schema 版本中，并没有完整的 User 模型定义。现在我们确定要保留现有 User 表，因此应该先把数据库字段映射清楚。

我建议认证服务统一向上层返回这样的用户对象：

```
{
    id: "用户UUID",

    passwordHash: "Argon2id哈希",

    enabled: true,

    profile: {
        username: "用户名",
        employeeNo: "员工编号",
        displayName: "显示名称"
    },

    roles: []
}
```

这只是认证服务的标准数据结构，不要求你的 PostgreSQL 表也采用这些字段名称。

### **1.&#x20;**`repositories/userRepository.js`

```
import prisma from "../config/prisma.js";

/**
 * 根据员工编号或用户名查询用户
 *
 * 注意：
 * 此处需要根据你现有 User Prisma Model
 * 映射实际字段，不要直接照抄虚构字段。
 */
export async function findUserForLogin(loginId) {

    // TODO:
    // 1. 根据实际员工编号字段查询
    // 2. 根据实际用户名字段查询
    // 3. 返回统一的认证用户对象

    throw new Error("User model mapping not implemented");
}

/**
 * 根据用户 UUID 查询用户
 */
export async function findUserById(userId) {

    // TODO:
    // 根据现有 User Model 查询
    // 返回统一的用户基本信息

    throw new Error("User model mapping not implemented");
}
```

我特意把这里留出来，是因为员工编号、用户名、密码哈希和启用状态必须准确对应你的实际 Schema。

### **2.&#x20;**`services/authService.js`

```
import argon2 from "argon2";

import {
    findUserForLogin,
    findUserById
} from "../repositories/userRepository.js";

/**
 * 账号密码验证
 */
export async function verifyPasswordLogin(loginId, password) {

    const user = await findUserForLogin(loginId);

    if (!user || !user.enabled || !user.passwordHash) {
        return null;
    }

    const valid = await argon2.verify(
        user.passwordHash,
        password
    );

    if (!valid) {
        return null;
    }

    return user;
}

/**
 * 获取当前用户
 */
export async function getCurrentUser(userId) {

    const user = await findUserById(userId);

    if (!user || !user.enabled) {
        return null;
    }

    return user;
}
```

### **3.&#x20;**`controllers/authController.js`

```
import {
    verifyPasswordLogin,
    getCurrentUser
} from "../services/authService.js";

/**
 * POST /api/auth/password
 */
export async function passwordLogin(req, res, next) {

    try {

        const { loginId, password } = req.body;

        if (
            typeof loginId !== "string" ||
            typeof password !== "string" ||
            !loginId.trim() ||
            !password
        ) {
            return res.status(400).json({
                success: false,
                message: "请输入账号和密码"
            });
        }

        const user = await verifyPasswordLogin(
            loginId.trim(),
            password
        );

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "账号或密码错误，或账号不可用"
            });
        }

        // 防止 Session Fixation
        req.session.regenerate((error) => {

            if (error) {
                return next(error);
            }

            // Session 中只保存用户 ID
            req.session.userId = user.id;

            req.session.save((saveError) => {

                if (saveError) {
                    return next(saveError);
                }

                return res.json({
                    success: true,
                    message: "登录成功",

                    user: {
                        id: user.id,
                        ...user.profile,
                        roles: user.roles
                    }
                });
            });
        });

    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/auth/me
 */
export async function getMe(req, res, next) {

    try {

        const user = await getCurrentUser(
            req.session.userId
        );

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "登录状态已失效"
            });
        }

        return res.json({
            success: true,

            user: {
                id: user.id,
                ...user.profile,
                roles: user.roles
            }
        });

    } catch (error) {
        next(error);
    }
}

/**
 * POST /api/auth/logout
 */
export function logout(req, res, next) {

    req.session.destroy((error) => {

        if (error) {
            return next(error);
        }

        res.clearCookie("e_train.sid", {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax"
        });

        return res.json({
            success: true,
            message: "已退出登录"
        });
    });
}
```

### **4.&#x20;**`middleware/authenticate.js`

```
import { getCurrentUser } from "../services/authService.js";

export async function authenticate(req, res, next) {

    try {

        const userId = req.session?.userId;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "请先登录"
            });
        }

        const user = await getCurrentUser(userId);

        if (!user) {

            req.session.destroy(() => {});

            return res.status(401).json({
                success: false,
                message: "账号不存在或已停用"
            });
        }

        req.user = user;

        next();

    } catch (error) {
        next(error);
    }
}
```

这里有一个重要区别：

`authenticate` 只检查登录状态和账号状态，不检查 IP 地区。

地区限制只在登录入口执行，这样符合我们之前确定的要求。

### **5.&#x20;**`middleware/loginRateLimit.js`

```
import rateLimit from "express-rate-limit";

export const loginRateLimit = rateLimit({

    windowMs: 15 * 60 * 1000,

    limit: 10,

    standardHeaders: "draft-8",

    legacyHeaders: false,

    message: {
        success: false,
        message: "登录尝试过于频繁，请稍后再试"
    }
});
```

这里先采用每个 IP 15 分钟最多 10 次登录尝试。正式部署后还应增加基于账号的失败次数限制，防止攻击者轮流使用不同 IP 尝试同一个账号。

## **五、注册认证路由**

### `routes/authRoutes.js`

```
import express from "express";

import {
    passwordLogin,
    getMe,
    logout
} from "../controllers/authController.js";

import { authenticate } from "../middleware/authenticate.js";
import { loginRateLimit } from "../middleware/loginRateLimit.js";

// 后续接入之前确定的省份限制中间件
import { checkLoginRegion } from "../middleware/checkLoginRegion.js";

const router = express.Router();

// 账号密码登录
router.post(
    "/password",
    loginRateLimit,
    checkLoginRegion,
    passwordLogin
);

// 获取当前登录用户
router.get(
    "/me",
    authenticate,
    getMe
);

// 退出登录
router.post(
    "/logout",
    authenticate,
    logout
);

export default router;
```

### `app.js`

```
import express from "express";
import sessionMiddleware from "./config/session.js";
```

由于前面 `session.js` 导出的是命名导出，正确写法是：

```
import express from "express";
import { sessionMiddleware } from "./config/session.js";

import authRoutes from "./routes/authRoutes.js";

const app = express();

// 仅当请求经过可信 Nginx 代理时使用
app.set("trust proxy", 1);

app.use(express.json({
    limit: "20kb"
}));

// 必须在认证路由之前加载 Session
app.use(sessionMiddleware);

// 认证接口
app.use("/api/auth", authRoutes);

// 404
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "接口不存在"
    });
});

// 统一错误处理
app.use((error, req, res, next) => {

    console.error(error);

    if (res.headersSent) {
        return next(error);
    }

    res.status(500).json({
        success: false,
        message: "服务器内部错误"
    });
});

export default app;
```

### `server.js`

```
import "dotenv/config";

import app from "./app.js";

const PORT = process.env.PORT || 5183;
const HOST = process.env.HOST || "0.0.0.0";

app.listen(PORT, HOST, () => {
    console.log(`Auth API running at ${HOST}:${PORT}`);
});
```

注意：上面先完成了服务骨架。`checkLoginRegion.js` 和 `userRepository.js` 还需要根据你的真实数据库字段接好，不能直接把目前的骨架当成已经可以登录的完整服务。

## **六、React-JS 前端实现**

我建议前端不要保存密码，也不要把 Session ID 手动存到 Zustand 或 localStorage。

浏览器会自动携带 HttpOnly Cookie。

### **1. 安装依赖**

```
pnpm add axios
```

### **2.&#x20;**`src/api/request.js`

```
import axios from "axios";

const request = axios.create({

    baseURL: import.meta.env.VITE_API_BASE_URL || "/api",

    withCredentials: true,

    timeout: 15000,

    headers: {
        "Content-Type": "application/json"
    }
});

export default request;
```

### **3.&#x20;**`src/api/auth.js`

```
import request from "./request";

// 账号密码登录
export function passwordLogin(data) {
    return request.post("/auth/password", data);
}

// 获取当前用户
export function getCurrentUser() {
    return request.get("/auth/me");
}

// 退出登录
export function logout() {
    return request.post("/auth/logout");
}
```

### **4.&#x20;**`src/pages/Login.jsx`

先做一个不依赖 React Router 的登录组件，方便你直接放进现有项目。

```

import { useState } from "react";
import { passwordLogin } from "../api/auth";

export default function Login({ onLoginSuccess }) {

    const [loginId, setLoginId] = useState("");
    const [password, setPassword] = useState("");

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    async function handleSubmit(e) {

        e.preventDefault();

        if (!loginId.trim() || !password) {
            setError("请输入账号和密码");
            return;
        }

        try {

            setLoading(true);
            setError("");

            const response = await passwordLogin({
                loginId: loginId.trim(),
                password
            });

            if (response.data.success) {

                // 将用户基本信息交给上层应用
                onLoginSuccess?.(response.data.user);

            }

        } catch (err) {

            const message =
                err.response?.data?.message ||
                "登录失败，请稍后重试";

            setError(message);

        } finally {

            setLoading(false);

        }
    }

    return (
        <div className="login-page">

            <form
                className="login-form"
                onSubmit={handleSubmit}
            >

                <h2>培训管理系统</h2>

                <div>
                    <label>员工编号 / 用户名</label>

                    <input
                        type="text"
                        value={loginId}
                        onChange={(e) =>
                            setLoginId(e.target.value)
                        }
                        autoComplete="username"
                        placeholder="请输入账号"
                        disabled={loading}
                    />
                </div>

                <div>
                    <label>登录密码</label>

                    <input
                        type="password"
                        value={password}
                        onChange={(e) =>
                            setPassword(e.target.value)
                        }
                        autoComplete="current-password"
                        placeholder="请输入密码"
                        disabled={loading}
                    />
                </div>

                {error && (
                    <div className="login-error">
                        {error}
                    </div>
                )}

                <button
                    type="submit"
                    disabled={loading}
                >
                    {loading ? "正在登录..." : "登 录"}
                </button>

            </form>

        </div>
    );
}

```

这里的 `onLoginSuccess` 由你的主应用接管，可以在登录成功后更新 Zustand 用户状态并跳转到首页。

### **5. 网站刷新后恢复登录**

这是 Session 方案非常重要的一步。

用户登录成功后，刷新网页不能要求重新登录。

应用初始化时调用：

```
import { useEffect, useState } from "react";
import { getCurrentUser } from "./api/auth";

function App() {

    const [user, setUser] = useState(null);
    const [checking, setChecking] = useState(true);

    useEffect(() => {

        getCurrentUser()
            .then(res => {
                setUser(res.data.user);
            })
            .catch(() => {
                setUser(null);
            })
            .finally(() => {
                setChecking(false);
            });

    }, []);

    if (checking) {
        return <div>正在检查登录状态...</div>;
    }

    if (!user) {
        return (
            <Login onLoginSuccess={setUser} />
        );
    }

    return (
        <div>
            欢迎，{user.displayName}

            {/* 这里放你原来的管理系统 */}
        </div>
    );
}

export default App;
```

后面可以把这部分封装成 Zustand Store 或统一的 AuthProvider，不需要每个页面自己检查 Session。

## **七、部署时需要注意的配置**

你之前使用阿里云 + Nginx 部署，我建议 React 和 Express 尽量使用同一个域名：

```
https://admin.atc1215.cn/
       │
       ├── /          → React 静态文件
       │
       └── /api/      → Express :5183
```

这样不需要额外配置跨域 Cookie，部署也简单很多。

如果前后端使用不同源，需要额外配置精确的 CORS `origin`、`credentials: true`，并配合 CSRF 防护，不能使用 `origin: "*"`。

另外，有两处实现细节需要调整：

1. 退出登录接口不必强制经过 `authenticate`，这样即使 Session 已经失效，也可以清理 Cookie。
2. 所有修改数据的请求都应有 CSRF 防护，不能仅依赖 `SameSite`。

## **八、接下来最重要的是你的 User 表结构**

目前我们已经把认证架构和主要代码文件设计出来了，但还差最后一步：把认证服务真正接入你现有的 User Model。

我不想擅自给你增加 `employeeNo`、`username`、`passwordHash`、`isActive` 等字段，因为你的实际 Prisma Schema 可能使用了不同命名。

**请把你目前正在使用的 Prisma Schema 中 User 模型贴给我。**

如果方便，也一起提供：

- User 模型。
- 用户角色或权限关联模型。
- 目前密码字段（如果已经存在）。

你可以直接粘贴代码：



下一步

**完成真实数据库字段映射**



拿到 Schema 后，我会直接给你：

1. 完整的 `userRepository.js`，支持员工编号或用户名查询。
2. 完整的 Argon2id 密码验证与密码初始化方案。
3. PostgreSQL Session 表及连接配置。
4. 可直接运行的 Express 登录接口。
5. 对应的 React 登录及 Zustand 用户状态管理。

这样我们就能从架构设计进入真正可以复制运行的代码阶段。