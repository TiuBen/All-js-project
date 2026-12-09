// src/pages/login/index.jsx - 登录页（howto.md 第三节：简洁内部管理系统风格）
// 账号 = 员工编号或用户名；密码支持显示/隐藏；无公开注册，忘记密码由管理员重置
// 登录有效期由后端 Session 统一控制（8 小时，HttpOnly Cookie），前端不保存任何凭证
import { useState } from 'react';
import { Eye, EyeOff, LockKeyhole, TrainFront } from 'lucide-react';
import useUserStore from '../../store/userStore';

export default function Login() {
  const login = useUserStore((s) => s.login);

  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false); // 密码显示/隐藏
  const [remember, setRemember] = useState(true); // 记住登录状态（有效期由后端 Session 控制）
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (!loginId.trim() || !password) {
      setError('请输入账号和密码');
      return;
    }
    try {
      setLoading(true);
      setError('');
      await login(loginId.trim(), password); // 成功后 userStore.currentUser 有值，App 自动进入系统
    } catch (err) {
      setError(err.message || '登录失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="h-screen bg-gray-50 flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-white rounded-xl border border-gray-100 shadow-sm p-8">
        {/* 标题 */}
        <div className="flex items-center gap-2.5 mb-1">
          <span className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <TrainFront size={20} />
          </span>
          <span className="text-xl font-bold text-gray-800 tracking-wide">E-TRAIN</span>
        </div>
        <p className="text-xs text-gray-400 mb-7">培训 / 考核管理系统</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 账号 */}
          <div>
            <label className="block text-xs text-gray-500 mb-1.5">账号</label>
            <input
              type="text"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              autoComplete="username"
              placeholder="员工编号 / 用户名"
              disabled={loading}
              className="w-full h-10 px-3 text-sm rounded-md border border-gray-200 outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 transition disabled:bg-gray-50"
            />
          </div>

          {/* 密码（显示/隐藏） */}
          <div>
            <label className="block text-xs text-gray-500 mb-1.5">密码</label>
            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="请输入登录密码"
                disabled={loading}
                className="w-full h-10 px-3 pr-10 text-sm rounded-md border border-gray-200 outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 transition disabled:bg-gray-50"
              />
              <button
                type="button"
                onClick={() => setShowPwd(!showPwd)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-300 hover:text-gray-500 transition-colors"
                tabIndex={-1}
              >
                {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* 错误提示（常驻显示，不自动消失） */}
          {error && (
            <div className="text-xs text-danger bg-danger/5 border border-danger/20 rounded-md px-3 py-2">
              {error}
            </div>
          )}

          {/* 记住登录状态 + 忘记密码 */}
          <div className="flex items-center justify-between text-xs">
            <label className="flex items-center gap-1.5 text-gray-500 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="accent-primary"
              />
              记住登录状态
            </label>
            <span className="text-gray-400" title="请联系管理员重置密码">
              忘记密码？
            </span>
          </div>

          {/* 登录按钮 */}
          <button
            type="submit"
            disabled={loading}
            className="w-full h-10 rounded-md bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <LockKeyhole size={15} className={loading ? 'animate-pulse' : ''} />
            {loading ? '正在登录…' : '登 录'}
          </button>
        </form>

        <p className="text-center text-xs text-gray-300 mt-6">仅限授权员工使用</p>
      </div>
    </div>
  );
}
