// v6-e-train/utils/permissions.js - 角色 / 权限目录（前后端共用同一套标识）
// 权限标识统一「模块.资源.操作」（数据范围并入编码：view_all / view_own / view_assigned）：
//   模块 = personnel | simulator | theory | library
//   前端 Permission / usePermission 判断显示，后端 requirePermission / requireAnyPermission 强校验。
// 新增功能时只在这里追加权限标识，并在 DEFAULT_ROLE_PERMISSIONS 里给默认角色授权即可。
const ROLES = {
    ADMIN: "ADMIN",
    TRAINING_MANAGER: "TRAINING_MANAGER",
    TEACHER: "TEACHER",
    EMPLOYEE: "EMPLOYEE",
    TRAINEE: "TRAINEE",
};

// 角色列表（含展示名；顺序即前端权限管理页展示顺序）
const ROLE_OPTIONS = [
    { value: ROLES.ADMIN, label: "超级管理员" },
    { value: ROLES.TRAINING_MANAGER, label: "培训主管" },
    { value: ROLES.TEACHER, label: "教员" },
    { value: ROLES.EMPLOYEE, label: "普通员工" },
    { value: ROLES.TRAINEE, label: "学员" },
];

const ROLE_LABELS = Object.fromEntries(ROLE_OPTIONS.map((r) => [r.value, r.label]));

// 权限目录（group 仅用于权限管理页分组展示；顺序即展示顺序）
const PERMISSIONS = [
    // ---------- 人员管理 ----------
    { key: "personnel.user.view", label: "查看人员列表", group: "人员管理", desc: "查看人员列表" },
    { key: "personnel.user.view_detail", label: "查看人员详情", group: "人员管理", desc: "查看人员详细资料" },
    { key: "personnel.user.create", label: "新增人员", group: "人员管理", desc: "创建新用户" },
    { key: "personnel.user.update", label: "修改人员信息", group: "人员管理", desc: "修改姓名、员工编号、联系方式等" },
    { key: "personnel.user.update_role", label: "修改人员角色", group: "人员管理", desc: "修改管理员、培训负责人、教员等角色" },
    { key: "personnel.user.reset_password", label: "重置人员密码", group: "人员管理", desc: "管理员重置密码" },
    { key: "personnel.user.enable", label: "启用人员", group: "人员管理", desc: "恢复账号使用" },
    { key: "personnel.user.disable", label: "禁用人员", group: "人员管理", desc: "禁止用户登录" },
    { key: "personnel.user.delete", label: "删除人员", group: "人员管理", desc: "删除人员账号" },

    // ---------- 模拟培训 · 题库 ----------
    { key: "simulator.question.view", label: "查看模拟机题库", group: "模拟机 · 题库", desc: "查看题目列表" },
    { key: "simulator.question.view_detail", label: "查看题目详情", group: "模拟机 · 题库", desc: "查看题目具体内容" },
    { key: "simulator.question.create", label: "新增模拟机题目", group: "模拟机 · 题库", desc: "新增题目" },
    { key: "simulator.question.update", label: "修改模拟机题目", group: "模拟机 · 题库", desc: "修改已有题目" },
    { key: "simulator.question.delete", label: "删除模拟机题目", group: "模拟机 · 题库", desc: "删除题目" },

    // ---------- 模拟培训 · 培训计划 ----------
    { key: "simulator.plan.view_all", label: "查看所有培训计划", group: "模拟机 · 培训计划", desc: "查看系统内全部培训计划" },
    { key: "simulator.plan.view_own", label: "查看本人培训计划", group: "模拟机 · 培训计划", desc: "仅查看与本人相关的培训计划" },
    { key: "simulator.plan.create", label: "创建培训计划", group: "模拟机 · 培训计划", desc: "创建新的培训计划" },
    { key: "simulator.plan.update_all", label: "修改所有培训计划", group: "模拟机 · 培训计划", desc: "修改任意培训计划" },
    { key: "simulator.plan.update_own", label: "修改本人创建的计划", group: "模拟机 · 培训计划", desc: "修改本人创建的培训计划" },
    { key: "simulator.plan.delete_all", label: "删除所有培训计划", group: "模拟机 · 培训计划", desc: "删除任意培训计划" },
    { key: "simulator.plan.delete_own", label: "删除本人创建的计划", group: "模拟机 · 培训计划", desc: "删除本人创建的计划" },
    { key: "simulator.plan.assign_instructor", label: "分配教员", group: "模拟机 · 培训计划", desc: "为计划分配负责教员" },
    { key: "simulator.plan.assign_trainee", label: "分配学员", group: "模拟机 · 培训计划", desc: "为计划安排参加学员" },

    // ---------- 模拟培训 · 学员培训记录 ----------
    { key: "simulator.student_record.view_all", label: "查看所有学员培训记录", group: "模拟机 · 学员记录", desc: "查看全部学员记录" },
    { key: "simulator.student_record.view_own", label: "查看本人培训记录", group: "模拟机 · 学员记录", desc: "学员查看自己的培训记录" },
    { key: "simulator.student_record.view_assigned", label: "查看负责学员记录", group: "模拟机 · 学员记录", desc: "教员查看自己负责的学员记录" },
    { key: "simulator.student_record.create", label: "新增学员培训记录", group: "模拟机 · 学员记录", desc: "创建培训记录" },
    { key: "simulator.student_record.update", label: "修改学员培训记录", group: "模拟机 · 学员记录", desc: "修改培训过程数据" },
    { key: "simulator.student_record.delete", label: "删除学员培训记录", group: "模拟机 · 学员记录", desc: "删除培训记录" },
    {
        key: "simulator.student_record.self_evaluation.create_own",
        label: "填写本人学员自评",
        group: "模拟机 · 学员记录",
        desc: "学员填写自己的自评",
    },
    {
        key: "simulator.student_record.self_evaluation.update_own",
        label: "修改本人学员自评",
        group: "模拟机 · 学员记录",
        desc: "学员修改自己的自评",
    },
    { key: "simulator.student_record.self_evaluation.view", label: "查看学员自评", group: "模拟机 · 学员记录", desc: "查看学员的自我评价" },

    // ---------- 模拟培训 · 教员培训记录与评语 ----------
    { key: "simulator.instructor_record.view_all", label: "查看所有教员培训记录", group: "模拟机 · 教员记录", desc: "查看所有教员记录" },
    {
        key: "simulator.instructor_record.view_assigned",
        label: "查看本人负责的学员记录",
        group: "模拟机 · 教员记录",
        desc: "查看自己负责的学员培训记录",
    },
    {
        key: "simulator.instructor_record.comment.create_assigned",
        label: "填写本人负责学员评语",
        group: "模拟机 · 教员记录",
        desc: "对自己负责的学员填写评语",
    },
    {
        key: "simulator.instructor_record.comment.update_assigned",
        label: "修改本人负责学员评语",
        group: "模拟机 · 教员记录",
        desc: "修改自己填写的评语",
    },
    {
        key: "simulator.instructor_record.comment.delete_assigned",
        label: "删除本人负责学员评语",
        group: "模拟机 · 教员记录",
        desc: "删除自己填写的评语",
    },
    { key: "simulator.instructor_record.comment.view", label: "查看教员评价", group: "模拟机 · 教员记录", desc: "查看教员评语" },
    {
        key: "simulator.instructor_record.comment.update_all",
        label: "修改其他教员评语",
        group: "模拟机 · 教员记录",
        desc: "有特殊管理权限的人修改其他教员的评语",
    },

    // ---------- 理论培训 · 题库 ----------
    { key: "theory.question.view", label: "查看理论题库", group: "理论 · 题库", desc: "查看题目列表" },
    { key: "theory.question.view_detail", label: "查看题目详情", group: "理论 · 题库", desc: "查看完整题目" },
    { key: "theory.question.create", label: "新增理论题目", group: "理论 · 题库", desc: "新增题目" },
    { key: "theory.question.update", label: "修改理论题目", group: "理论 · 题库", desc: "修改题目内容" },
    { key: "theory.question.delete", label: "删除理论题目", group: "理论 · 题库", desc: "删除题目" },
    { key: "theory.question.import", label: "导入理论题目", group: "理论 · 题库", desc: "批量导入题目" },
    { key: "theory.question.export", label: "导出理论题目", group: "理论 · 题库", desc: "导出题库" },

    // ---------- 理论培训 · 题目评论 ----------
    { key: "theory.comment.view", label: "查看题目评论", group: "理论 · 题目评论", desc: "查看所有评论" },
    { key: "theory.comment.create", label: "发表评论", group: "理论 · 题目评论", desc: "新增评论" },
    { key: "theory.comment.update_own", label: "修改本人评论", group: "理论 · 题目评论", desc: "修改自己发表的评论" },
    { key: "theory.comment.update_all", label: "修改所有评论", group: "理论 · 题目评论", desc: "修改任何人的评论" },
    { key: "theory.comment.delete_own", label: "删除本人评论", group: "理论 · 题目评论", desc: "删除自己的评论" },
    { key: "theory.comment.delete_all", label: "删除所有评论", group: "理论 · 题目评论", desc: "删除任何人的评论" },

    // ---------- 理论培训 · 试卷 ----------
    { key: "theory.paper.view", label: "查看试卷列表", group: "理论 · 试卷", desc: "查看试卷列表" },
    { key: "theory.paper.view_detail", label: "查看试卷详情", group: "理论 · 试卷", desc: "查看完整试卷" },
    { key: "theory.paper.create", label: "创建试卷", group: "理论 · 试卷", desc: "从理论题库选择题目出卷" },
    { key: "theory.paper.update", label: "修改试卷", group: "理论 · 试卷", desc: "修改试卷内容" },
    { key: "theory.paper.delete", label: "删除试卷", group: "理论 · 试卷", desc: "删除试卷" },
    { key: "theory.paper.duplicate", label: "复制试卷", group: "理论 · 试卷", desc: "复制已有试卷" },
    { key: "theory.paper.publish", label: "发布试卷", group: "理论 · 试卷", desc: "发布试卷供考试使用" },
    { key: "theory.paper.unpublish", label: "撤回试卷", group: "理论 · 试卷", desc: "撤回已发布试卷" },

    // ---------- 培训资料库 ----------
    { key: "library.view", label: "查看培训资料库", group: "培训资料库", desc: "查看培训资料库" },
];

const ALL_PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);

// 默认角色授权（数据库 role-permission 表缺失该角色时的兜底 + 初始化脚本写入的初始值）
// 对应 howto.md 第五节五种角色的默认权限分配：培训主管不含「修改角色 / 删除人员」，教员/普通员工只读题库
const DEFAULT_ROLE_PERMISSIONS = {
    // 管理员：全部权限
    [ROLES.ADMIN]: [...ALL_PERMISSION_KEYS],

    // 培训主管：培训业务管理与人员资料维护（不含修改角色、删除人员）
    [ROLES.TRAINING_MANAGER]: [
        "personnel.user.view",
        "personnel.user.view_detail",
        "personnel.user.create",
        "personnel.user.update",
        "personnel.user.reset_password",
        "personnel.user.enable",
        "personnel.user.disable",

        "simulator.question.view",
        "simulator.question.view_detail",
        "simulator.question.create",
        "simulator.question.update",
        "simulator.question.delete",

        "simulator.plan.view_all",
        "simulator.plan.view_own",
        "simulator.plan.create",
        "simulator.plan.update_all",
        "simulator.plan.update_own",
        "simulator.plan.delete_all",
        "simulator.plan.delete_own",
        "simulator.plan.assign_instructor",
        "simulator.plan.assign_trainee",

        "simulator.student_record.view_all",
        "simulator.student_record.view_own",
        "simulator.student_record.view_assigned",
        "simulator.student_record.create",
        "simulator.student_record.update",
        "simulator.student_record.delete",
        "simulator.student_record.self_evaluation.view",

        "simulator.instructor_record.view_all",
        "simulator.instructor_record.view_assigned",
        "simulator.instructor_record.comment.view",
        "simulator.instructor_record.comment.update_all",

        "theory.question.view",
        "theory.question.view_detail",
        "theory.question.create",
        "theory.question.update",
        "theory.question.delete",
        "theory.question.import",
        "theory.question.export",

        "theory.comment.view",
        "theory.comment.create",
        "theory.comment.update_own",
        "theory.comment.update_all",
        "theory.comment.delete_own",
        "theory.comment.delete_all",

        "theory.paper.view",
        "theory.paper.view_detail",
        "theory.paper.create",
        "theory.paper.update",
        "theory.paper.delete",
        "theory.paper.duplicate",
        "theory.paper.publish",
        "theory.paper.unpublish",

        "library.view",
    ],

    // 教员：题库只读 + 本人计划/记录 + 负责学员记录与评语 + 理论题目/试卷编辑（不含发布）
    [ROLES.TEACHER]: [
        "simulator.question.view",
        "simulator.question.view_detail",
        // 教员可 CRUD 练习（FILE）：树节点角色策略见 utils/treeCrudPolicy.js
        "simulator.question.create",
        "simulator.question.update",
        "simulator.question.delete",

        "simulator.plan.view_own",
        // 教员：可创建计划，只能修改/删除自己创建的（update_own / delete_own）
        "simulator.plan.create",
        "simulator.plan.update_own",
        "simulator.plan.delete_own",

        "simulator.student_record.view_own",
        "simulator.student_record.view_assigned",
        "simulator.student_record.self_evaluation.view",

        "simulator.instructor_record.view_assigned",
        "simulator.instructor_record.comment.create_assigned",
        "simulator.instructor_record.comment.update_assigned",
        "simulator.instructor_record.comment.delete_assigned",
        "simulator.instructor_record.comment.view",

        "theory.question.view",
        "theory.question.view_detail",
        "theory.question.create",
        "theory.question.update",

        "theory.comment.view",
        "theory.comment.create",
        "theory.comment.update_own",
        "theory.comment.delete_own",

        "theory.paper.view",
        "theory.paper.view_detail",
        "theory.paper.create",
        "theory.paper.update",
        "theory.paper.duplicate",

        "library.view",
    ],

    // 普通员工：只读题库/计划/本人记录 + 评论
    [ROLES.EMPLOYEE]: [
        "simulator.question.view",
        "simulator.question.view_detail",
        "simulator.plan.view_own",
        "simulator.student_record.view_own",

        "theory.question.view",
        "theory.question.view_detail",
        "theory.comment.view",
        "theory.comment.create",
        "theory.comment.update_own",
        "theory.comment.delete_own",

        "library.view",
    ],

    // 学员：题库只读 + 本人计划/记录 + 本人自评 + 查看教员评价 + 在线考试
    [ROLES.TRAINEE]: [
        "simulator.question.view",
        "simulator.question.view_detail",
        "simulator.plan.view_own",
        "simulator.student_record.view_own",
        "simulator.student_record.self_evaluation.create_own",
        "simulator.student_record.self_evaluation.update_own",
        "simulator.student_record.self_evaluation.view",
        "simulator.instructor_record.comment.view",

        "theory.question.view",
        "theory.question.view_detail",
        "theory.comment.view",
        "theory.comment.create",
        "theory.comment.update_own",
        "theory.comment.delete_own",
        "theory.paper.view",

        "library.view",
    ],
};

function isValidRole(role) {
    return ROLE_OPTIONS.some((r) => r.value === role);
}

// 过滤出合法权限标识并去重（写库前校验，避免脏数据进 permissions）
function normalizePermissions(input) {
    const list = Array.isArray(input) ? input : [];
    const set = new Set(list.filter((p) => typeof p === "string" && ALL_PERMISSION_KEYS.includes(p)));
    return ALL_PERMISSION_KEYS.filter((k) => set.has(k)); // 按目录顺序稳定输出
}

module.exports = {
    ROLES,
    ROLE_OPTIONS,
    ROLE_LABELS,
    PERMISSIONS,
    ALL_PERMISSION_KEYS,
    DEFAULT_ROLE_PERMISSIONS,
    isValidRole,
    normalizePermissions,
};
