// vite.config.js - 开发服务器配置
// API 地址由环境变量驱动：dev 模式读 .env.dev（直连 http://localhost:3206/api，
// 后端 CORS 已开启 origin 回显+credentials），production 模式读 .env.production（https://px.atc1215.cn/api）
// client.js 里 baseURL 未取到环境变量时退化为 '/api'，此时靠下方代理转发（兜底）
// target 用 127.0.0.1 而不是 localhost：Node 17+ 会把 localhost 先解析成 IPv6(::1)，
// 后端若只监听 IPv4 就会出现 ECONNREFUSED ::1:3206，写死 IPv4 彻底规避
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3206',
        changeOrigin: true,
      },
    },
  },
});
