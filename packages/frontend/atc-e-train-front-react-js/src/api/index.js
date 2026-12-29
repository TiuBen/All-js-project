// src/api/index.js - 接口清单：字段名与数据库列名（snake_case）原样进出
import client from './client';

// ---------- 用户（PG e_train 库）----------
export const userApi = {
  // 个人职业档案（当前登录用户）：基本信息 + 模拟机受训/带培 + 理论考试受训/监考聚合
  profile: () => client.get('/users/profile'),

  // 我的任务统计（当前登录用户）：四类任务的「未完成 / 总计」
  // { simulatorTraining, simulatorInstructorEval, simulatorTraineeEval, theoryExam }
  taskStats: () => client.get('/users/task'),

  // 用户列表：keyword 模糊匹配姓名/电话/邮箱，is_instructor 过滤教员
  list: (keyword, isInstructor) =>
    client.get('/users', { params: { keyword, is_instructor: isInstructor } }),

  detail: (id) => client.get(`/users/${id}`),

  // { name, gender, phone, email, profile, is_instructor }
  create: (data) => client.post('/users', data),

  // patch 为部分字段，后端动态 UPDATE
  update: (id, patch) => client.put(`/users/${id}`, patch),

  remove: (id) => client.delete(`/users/${id}`),
};

// ---------- 理论题库目录树（执照题库/地方题库 → 部分 → 大类）----------
export const theoryCategoryApi = {
  // 整棵目录树：[{ id, name, parent_id, sort_order, children: [...] }]
  list: () => client.get('/theory-categories'),

  create: (data) => client.post('/theory-categories', data),

  update: (id, patch) => client.put(`/theory-categories/${id}`, patch),

  // 有子目录或已挂题目时后端会拒绝并返回 message
  remove: (id) => client.delete(`/theory-categories/${id}`),
};

// ---------- 理论题库题目（导入的执照题库，只读）----------
export const theoryDbApi = {
  // 分页查询：{ page, page_size, category_id, type, keyword }
  // category_id 含全部后代目录；返回 { list, total, page, page_size }
  list: (params) => client.get('/theory-dbs', { params }),

  detail: (id) => client.get(`/theory-dbs/${id}`),
};

// ---------- 模拟机练习库树（simulator-exercise 一张表：node_type = FOLDER 目录 / FILE 练习）----------
// 层级：年份目录（顶层 FOLDER）→ 月份目录（FOLDER）→ 练习（FILE 叶子，内容存自身 data）
export const simulatorCategoryApi = {
  // 整棵树：[{ id, name, node_type, parent_id, data, sort_order, children: [...] }]
  list: () => client.get('/simulator-categories'),

  // 新建节点：{ name, parent_id, node_type }（月份下新建练习传 node_type:'FILE'；creater 后端取登录态）
  create: (data) => client.post('/simulator-categories', data),

  // 重命名 / 排序：{ name?, sort_order? }
  update: (id, patch) => client.put(`/simulator-categories/${id}`, patch),

  // 递归复制子树（含练习内容），副本插到原节点后面
  copy: (id) => client.post(`/simulator-categories/${id}/copy`),

  // 删除（有子级时后端拒绝）
  remove: (id) => client.delete(`/simulator-categories/${id}`),
};

// ---------- 模拟机练习内容（= FILE 节点的 data 字段，不再是独立表）----------
export const simulatorDbApi = {
  // 练习内容：?category_id=练习节点id → [{ id, category_id, data, ... }]（数组包一条）
  list: (categoryId) => client.get('/simulator-dbs', { params: { category_id: categoryId } }),

  // 更新练习内容：{ data }（id 即练习节点 id）
  update: (id, data) => client.put(`/simulator-dbs/${id}`, { data }),

  // 清空练习内容（data 置 NULL，节点保留）
  remove: (id) => client.delete(`/simulator-dbs/${id}`),
};

// ---------- 模拟机培训计划（simulator-plan：teachers/students 存 id 数组，创建后按学员逐人生成 simulator-record）----------
export const simulatorPlanApi = {
  // 新建：{ date, exercises: [练习id], teachers: [教员id], students: [学员id] }
  // 一天多份练习 → 每份练习一条计划；记录的 available_teachers 复制 teachers（教员池快照）
  create: (data) => client.post('/simulator-plans', data),

  // 列表：?start=&end=（不传全量）→ [{ id, name, start_date, exercises, exerciseNames, exercise_name(合并串),
  //   teachers, students, teacherNames, studentNames, creater_name, status, ... }]
  list: (params) => client.get('/simulator-plans', { params }),

  // 清空当天全部计划（含按学员生成的记录）——重排某天时先清后建
  removeByDate: (date) => client.delete('/simulator-plans', { params: { date } }),

  // 删除单份计划（记录一并删除）
  remove: (id) => client.delete(`/simulator-plans/${id}`),
};

// ---------- 受训（学员视角，/api/simulator-trainee）----------
export const simulatorTraineeApi = {
  // 受训树：练习库树 + 当前登录用户的 simulator-record（按 exercise_id 关联，练习节点携带 record）
  // record: { id, status(PENDING/IN_PROGRESS/...), instructorId, instructorName,
  //           availableTeachers: [{id,name}], planId, planDate } | null（未参与培训）
  treeview: () => client.get('/simulator-trainee/treeview'),

  // 在 PENDING 记录的 available_teachers 池中选定实际教员（回填 instructor_id）
  chooseInstructor: (recordId, instructorId) =>
    client.post('/simulator-trainee/instructor', { record_id: recordId, instructor_id: instructorId }),
};

// ---------- 带培（教员视角，/api/simulator-instructor）----------
export const simulatorInstructorApi = {
  // 带培树：练习库树 + instructor_id 为当前登录教员的 simulator-record（按 exercise_id 关联）
  // record: { id, status, traineeId, traineeName, planId, planDate,
  //           instructorEvaluation: { scores, recordText, signatures, evaluatedAt } | null } | null
  treeview: () => client.get('/simulator-instructor/treeview'),

  // 保存评分（instructor_evaluation 落库 + 状态推进：allScored=true → COMPLETED）
  saveEvaluation: (recordId, { scores, recordText, signatures, allScored }) =>
    client.put('/simulator-instructor/evaluation', {
      record_id: recordId,
      scores,
      recordText,
      signatures,
      all_scored: allScored,
    }),
};

// ---------- 角色权限管理（仅超级管理员，RBAC）----------
// GET  /role-permissions → { list: [{ role, label, permissions }], roles, permissions }
// PUT  /role-permissions/:role { permissions: [key...] } → 覆盖保存某角色授权
export const rolePermissionApi = {
  list: () => client.get('/role-permissions'),
  update: (role, permissions) => client.put(`/role-permissions/${role}`, { permissions }),
};
