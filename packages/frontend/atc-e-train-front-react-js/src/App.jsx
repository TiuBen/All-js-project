// src/App.jsx - 路由总入口：登录守卫 + 后台布局 + 业务页面
// 启动时 GET /api/auth/me 检查 Session Cookie（howto.md 第五节）：
//   已登录 → 进入管理系统；未登录 → 登录页；检查中 → 全屏加载
// 页面级权限：ProtectedRoute 按权限标识 / 角色守卫，无权限展示 403 提示（后端 API 同样校验）
import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import AdminLayout from './layouts/AdminLayout';
import Login from './pages/login';
import useUserStore from './store/userStore';
import ProtectedRoute from './components/ProtectedRoute';
import WorkbenchPage from './pages/workbench/WorkbenchPage';
import TrainSimulator from './pages/train-simulator';
import TrainTheory from './pages/train-theory';
import TrainDatabase from './pages/train-database';
import SimulatorExerciseDatabase from './pages/train-simulator/SimulatorExerciseDatabase';
import SimulatorPlan from './pages/train-simulator/SimulatorPlan';
import SimulatorExamTeacher from './pages/train-simulator/SimulatorExamTeacher';
import SimulatorExamStudent from './pages/train-simulator/SimulatorExamStudent';
import TheoryExerciseDatabase from './pages/train-theory/TheoryExerciseDatabase';
import TheoryExerciseEditor from './pages/train-theory/TheoryExerciseEditor';
import TheoryExamTeacher from './pages/train-theory/TheoryExamTeacher';
import TheoryExamStudent from './pages/train-theory/TheoryExamStudent';
import Profile from './pages/profile';
import PermissionTabs from './pages/profile/PermissionTabs';
import RolePermissionSetting from './pages/profile/RolePermissionSetting';
import UserRoleSetting from './pages/profile/UserRoleSetting';
import FileExplorerPreview from './pages/dev/FileExplorerPreview'; // 临时预览页（FileExplorer 评估用）

export default function App() {
  const authChecked = useUserStore((s) => s.authChecked);
  const currentUser = useUserStore((s) => s.currentUser);

  // 启动时检查登录态（结果缓存在 userStore，路由切换不重复检查）
  useEffect(() => {
    useUserStore.getState().initAuth();
  }, []);

  // 登录态检查中：全屏加载（避免登录页闪现）
  if (!authChecked) {
    return (
      <div className="h-screen flex items-center justify-center text-sm text-gray-400">
        正在检查登录状态…
      </div>
    );
  }

  // 未登录：只渲染登录页（不挂后台布局与路由）
  if (!currentUser) {
    return <Login />;
  }

  return (
    <BrowserRouter>
      <Routes>
        {/* 临时预览：FileExplorer 组件评估（不套后台布局，确认后删除） */}
        <Route path="/dev/file-explorer" element={<FileExplorerPreview />} />
        <Route element={<AdminLayout />}>
          <Route path="/" element={<Navigate to="/workbench" replace />} />
          <Route path="/workbench" element={<WorkbenchPage />} />
          {/* 模拟机培训：嵌套路由驱动页签，index 重定向到第一个页签 */}
          <Route path="/simulator" element={<TrainSimulator />}>
            <Route index element={<Navigate to="database" replace />} />
            <Route
              path="database"
              element={
                <ProtectedRoute permission="simulator.question.view">
                  <SimulatorExerciseDatabase />
                </ProtectedRoute>
              }
            />
            {/* 带选中节点 id（练习 id）的题库地址，刷新/分享可直接打开对应练习 */}
            <Route
              path="database/:exerciseId"
              element={
                <ProtectedRoute permission="simulator.question.view">
                  <SimulatorExerciseDatabase />
                </ProtectedRoute>
              }
            />
            <Route
              path="plan"
              element={
                <ProtectedRoute permission={["simulator.plan.view_all", "simulator.plan.view_own"]}>
                  <SimulatorPlan />
                </ProtectedRoute>
              }
            />
            <Route
              path="instructor"
              element={
                <ProtectedRoute
                  permission={["simulator.instructor_record.view_assigned", "simulator.instructor_record.view_all"]}
                >
                  <SimulatorExamTeacher />
                </ProtectedRoute>
              }
            />
            <Route
              path="trainee"
              element={
                <ProtectedRoute permission="simulator.student_record.view_own">
                  <SimulatorExamStudent />
                </ProtectedRoute>
              }
            />
          </Route>
          {/* 理论培训：同上 */}
          <Route path="/theory" element={<TrainTheory />}>
            <Route index element={<Navigate to="database" replace />} />
            <Route
              path="database"
              element={
                <ProtectedRoute permission="theory.question.view">
                  <TheoryExerciseDatabase />
                </ProtectedRoute>
              }
            />
            <Route
              path="editor"
              element={
                <ProtectedRoute permission={["theory.question.create", "theory.question.update"]}>
                  <TheoryExerciseEditor />
                </ProtectedRoute>
              }
            />
            <Route
              path="marking"
              element={
                <ProtectedRoute permission="theory.paper.view">
                  <TheoryExamTeacher />
                </ProtectedRoute>
              }
            />
            <Route
              path="exam"
              element={
                <ProtectedRoute permission="theory.paper.view">
                  <TheoryExamStudent />
                </ProtectedRoute>
              }
            />
          </Route>
          <Route
            path="/library"
            element={
              <ProtectedRoute permission="library.view">
                <TrainDatabase />
              </ProtectedRoute>
            }
          />
          <Route path="/profile" element={<Profile />} />
          {/* 权限管理：仅超级管理员；嵌套路由驱动页签（/permissions/role、/permissions/user） */}
          <Route
            path="/permissions"
            element={
              <ProtectedRoute role="ADMIN">
                <PermissionTabs />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="role" replace />} />
            <Route path="role" element={<RolePermissionSetting />} />
            <Route path="user" element={<UserRoleSetting />} />
          </Route>
          <Route path="*" element={<Navigate to="/workbench" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
