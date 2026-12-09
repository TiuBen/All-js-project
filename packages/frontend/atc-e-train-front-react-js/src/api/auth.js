// src/api/auth.js - 登录认证接口（howto.md：HttpOnly Cookie Session，前端不存任何凭证）
import client from './client';

export const authApi = {
  // 账号密码登录：{ loginId, password }（loginId = 用户名或员工编号）
  // 登录成功后 Session Cookie 由浏览器自动携带，无需手动保存
  passwordLogin: (data) => client.post('/auth/password', data, { withCredentials: true }),

  // 获取当前登录用户（App 启动时调一次，401 = 未登录）
  me: () => client.get('/auth/me', { withCredentials: true }),

  // 退出登录（后端销毁 Session 并清 Cookie）
  logout: () => client.post('/auth/logout', null, { withCredentials: true }),
};

// ---------- 事件日志（右上角/工作台的时间线展示用，后续接） ----------
export const eventLogApi = {
  // 分页列表：{ page, pageSize, action, keyword }，action = login/logout/login_failed
  list: (params) => client.get('/event-logs', { params, withCredentials: true }),
};
