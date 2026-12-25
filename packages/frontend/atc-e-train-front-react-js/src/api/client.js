// src/api/client.js - axios 实例：统一 baseURL 与响应解包
// baseURL 按模式取环境变量：dev → 不设置，退化为 '/api'（vite proxy 同源转发，
//   避免 localhost:5174 直连 3206 的跨源 Cookie 问题——跨源下 Session Cookie
//   会被浏览器当第三方 Cookie 拒存，登录成功但 /auth/me 401 显示未登录）
//                       production → .env.production（https://px.atc1215.cn/api，nginx 同域反代，同源）
import axios from 'axios';

const client = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 10000,
});

// 后端统一返回 { success, data, message }，拦截器直接把 data 剥出来
client.interceptors.response.use(
  (res) => {
    const body = res.data;
    if (body && typeof body === 'object' && 'success' in body) {
      if (!body.success) {
        return Promise.reject(new Error(body.message || '请求失败'));
      }
      return body.data;
    }
    return body;
  },
  (err) => {
    const msg = err.response?.data?.message || err.message || '网络错误';
    return Promise.reject(new Error(msg));
  }
);

export default client;
