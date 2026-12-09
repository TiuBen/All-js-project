// src/store/userStore.js - 用户数据（PG e_train 库）+ CRUD + 登录态（HttpOnly Cookie Session）
import { create } from 'zustand';
import { userApi } from '../api';
import { authApi } from '../api/auth';

const useUserStore = create((set, get) => ({
  // ---------- state ----------
  users: [], // 用户列表
  loading: false,
  authChecked: false, // 是否已完成登录态检查（App 启动时 GET /auth/me 一次）
  currentUser: null, // 当前登录用户：真实登录来自 /auth/me；null = 未登录

  // ---------- 登录态（auth 接入后真实生效）----------
  // 启动检查：Cookie 里有有效 Session → currentUser 置为真实用户；否则 null 进入登录页
  async initAuth() {
    try {
      const user = await authApi.me();
      set({ currentUser: user, authChecked: true });
    } catch {
      set({ currentUser: null, authChecked: true });
    }
  },

  // 账号密码登录（loginId = 用户名或员工编号）；成功后 currentUser 即真实登录用户
  async login(loginId, password) {
    const user = await authApi.passwordLogin({ loginId, password });
    set({ currentUser: user });
    return user;
  },

  // 退出登录：后端销毁 Session 并清 Cookie，前端清 currentUser（App 自动回到登录页）
  async logout() {
    await authApi.logout().catch(() => {}); // Session 已失效也要继续清本地状态
    set({ currentUser: null });
  },

  // ---------- actions ----------
  // 拉取用户列表；keyword 模糊搜索，isInstructor 过滤教员（true/false/undefined 全部）
  async loadUsers(keyword, isInstructor) {
    set({ loading: true });
    try {
      const users = await userApi.list(keyword, isInstructor);
      set({ users, loading: false });
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  // 确保有当前登录用户：真实登录态下直接返回 currentUser；
  // 兜底取第一个教员（保留以兼容带培/受训页的 mock 'CURRENT' 记录流程）
  ensureCurrentUser() {
    const { users, currentUser } = get();
    if (currentUser || !users.length) return currentUser;
    const first = users.find((u) => u.is_instructor) || users[0];
    set({ currentUser: first });
    return first;
  },

  // 新建用户，成功后刷新列表
  async createUser(data) {
    const user = await userApi.create(data);
    await get().loadUsers();
    return user;
  },

  // 更新用户（patch 部分字段），成功后刷新列表
  async updateUser(id, patch) {
    const user = await userApi.update(id, patch);
    await get().loadUsers();
    return user;
  },

  // 删除用户，成功后刷新列表
  async deleteUser(id) {
    await userApi.remove(id);
    await get().loadUsers();
  },
}));

export default useUserStore;
