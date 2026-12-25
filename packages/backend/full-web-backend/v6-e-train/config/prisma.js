// v6-e-train/config/prisma.js - Prisma Client 单例（v6 prisma-client-js 生成器，CJS 直接 require）
// 连接串沿用 pg.js 的约定：E_TRAIN_DATABASE_URL 可覆盖，默认本地 e_train 库。
// 显式传 datasources 而不是依赖 DATABASE_URL 环境变量：运行时与 CLI（.env）解耦，
// 服务部署环境不加载 .env 也能跑。
// generate 只生成代码不动数据；表结构变更走 scripts/init-db.js（等价 DDL + 数据回灌）
const { PrismaClient } = require("@prisma/client");

const connectionString =
    process.env.E_TRAIN_DATABASE_URL || "postgresql://postgres:admin@127.0.0.1:5432/e_train";

const prisma = new PrismaClient({
    datasources: { db: { url: connectionString } },
});

module.exports = prisma;
