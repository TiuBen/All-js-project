// src/store/simulatorPlanStore.js - 模拟机培训计划状态（来自 PG simulator-plan 表）
// 只读写 simulator-plan 本身（日期 / 练习 / 教员 / 学员）；学员的培训记录（simulator-record）
// 由带培、受训页按各自视角单独获取，这里不混合。
// 工作台日历与培训计划页共用这一份计划列表：读经 loadPlans，写经 createPlan/removePlan，
// 写成功后自动按上次查询条件刷新，两处页面看到的数据保持一致。
import { create } from 'zustand';
import { simulatorPlanApi } from '../api';

const useSimulatorPlanStore = create((set, get) => ({
  // ---------- state ----------
  plans: [], // 后端 simulator-plan 列表（已带 exercises / exerciseNames / teacherNames / studentNames）
  loading: false,
  lastParams: undefined, // 上次 list 的查询条件，写操作后据此刷新
  loaded: false, // 是否已成功拉取过（区分「还没加载」与「确实没有计划」）

  // ---------- actions ----------
  // 拉取计划：params = { start, end } 限定日期范围，不传为全量
  async loadPlans(params) {
    set({ loading: true });
    try {
      const plans = await simulatorPlanApi.list(params);
      set({ plans, lastParams: params, loading: false, loaded: true });
      return plans;
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  // 新建计划（一份计划含多份练习 → 后端单条计划落库，并按 学员 × 练习 生成记录），成功后刷新
  async createPlans(data) {
    const created = await simulatorPlanApi.create(data);
    await get().loadPlans(get().lastParams);
    return created;
  },

  // 删除单份计划，成功后按上次查询条件刷新
  async removePlan(id) {
    await simulatorPlanApi.remove(id);
    await get().loadPlans(get().lastParams);
  },
}));

export default useSimulatorPlanStore;
