// src/config/demoAccounts.js - 右上角「演示账号」快捷切换列表
// 仅用于演示/验收：下拉选中即用该账号登录（后端 scripts/seed-demo-accounts.js 初始化凭证）。
// 密码统一 Test@123；实际角色以数据库 user.role 为准（权限管理页可调整），这里 role 仅作切换列表的展示标签。
export const DEMO_ACCOUNTS = [
    { loginId: "admin", password: "Test@123", name: "超级管理员", role: "超级管理员" },
    { loginId: "liuqi", password: "Test@123", name: "刘琦", role: "培训主管" },
    { loginId: "liuguolian", password: "Test@123", name: "刘国莲", role: "教员" },
    { loginId: "shenning", password: "Test@123", name: "沈宁", role: "普通员工" },
    { loginId: "lanyuhang", password: "Test@123", name: "蓝宇航", role: "学员" },
];
