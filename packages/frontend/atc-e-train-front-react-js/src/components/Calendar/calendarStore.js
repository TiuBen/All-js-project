// src/components/Calendar/calendarStore.js - 日历状态（Zustand，可注入实例）
// 由 store 管理的状态：当前显示月份 viewMonth / 选中日期 selected / 视图 view（month|week|day）。
// 日期选择器开关等纯 UI 临时状态仍留在 Calendar 组件内部。
// 通过 Calendar.Provider 注入独立实例：同一页面内多个 Calendar 与页面代码可共用一份状态，
// 不同页面互不干扰；未注入时回退到默认实例（兼容旧调用与 PlanCalendar）。
import { createContext, useContext } from 'react';
import { create, useStore } from 'zustand';
import dayjs from 'dayjs';

// 统一转成 dayjs；无效值回退
function toDayjs(value, fallback) {
  if (!value) return fallback;
  const d = dayjs(value);
  return d.isValid() ? d : fallback;
}

// 每次调用生成一份独立的 store（页面级实例）
export function createCalendarStore(initial = {}) {
  return create((set) => ({
    viewMonth: toDayjs(initial.viewMonth, dayjs()).startOf('month'),
    selected: initial.selected === undefined ? dayjs() : toDayjs(initial.selected, null),
    view: initial.view || 'month',

    setViewMonth: (date) => set({ viewMonth: dayjs(date).startOf('month') }),
    setSelected: (date) => set({ selected: date ? dayjs(date) : null }),
    setView: (view) => set({ view }),
  }));
}

// Provider 注入用 Context
export const CalendarStoreContext = createContext(null);

// 未注入 Provider 时的默认实例（旧调用 / PlanCalendar 直接使用）
export const defaultCalendarStore = createCalendarStore();

const identity = (s) => s;

// 读取当前 Provider 注入的 store（没有则用默认实例）；用法同 zustand：
//   const view = useCalendarStore((s) => s.view)
//   const setView = useCalendarStore((s) => s.setView)
export function useCalendarStore(selector = identity) {
  const store = useContext(CalendarStoreContext) || defaultCalendarStore;
  return useStore(store, selector);
}
