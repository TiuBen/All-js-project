// src/components/Calendar/index.jsx - 日历组件（mini / full 双模式，dayjs 驱动）
//
// 结构（Compound Components + 默认插槽）：内部结构固定渲染，每个结构带独立的命名空间 class
// （calendar__toolbar / calendar__content-cell / calendar__cell-content ...），外部可直接用 CSS 定制；
// 需要局部替换时，用 <Calendar.CellContent>...</Calendar.CellContent> 这种声明式插槽覆盖，
// 没覆盖的部分仍走默认实现。自定义组件通过 useCalendarContext() / useCalendarCell() 拿日期、事件等数据。
//
// 状态：当前显示月份 / 选中日期 / 视图存在 Zustand store（calendarStore.js），可通过
//   <Calendar.Provider store={store}> 注入页面独立实例；未注入时用默认实例，同时兼容旧受控 props
//   （month / selected / view / onMonthChange / onSelect）。
//
// mini：左侧栏堆叠用。星期头是「一 二 三 四 五 六 日」（没有"星期"二字），只渲染当月日期，非当月位置留空。
// full：主区域视图，view 控制三种形态（模仿 Outlook 日历）：
//       - month：6×7 月网格，标题「2026 年 12 月」，前后翻页为上下箭头（↑↓）
//       - week ：一周 7 列，标题「2026 年 9 月 28 日 - 10 月 4 日」，箭头左右（←→）
//       - day  ：单日一列，标题「2026 年 9 月 28 日」，箭头左右（←→）
//       点击标题弹出日期选择器（模仿 Outlook）：月视图只有「年份 + 12 月」面板，
//       周/日视图左侧多一块 mini 月历可直接点选日期。周一起始。
import { Children, createContext, isValidElement, useContext, useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { useStore } from 'zustand';
import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown } from 'lucide-react';
import { createCalendarStore, CalendarStoreContext, defaultCalendarStore } from './calendarStore';

// 周一起始的星期头
const WEEKDAYS_MINI = ['一', '二', '三', '四', '五', '六', '日'];
const WEEKDAYS_FULL = ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];

// dayjs.day() 周日=0 → 转成周一起始的下标（周一=0 ... 周日=6）
const mondayIndex = (d) => (d.day() + 6) % 7;

// 「2026 年 9 月 28 日」格式的完整日期文案（周/日视图标题用）
const fmtDate = (d) => `${d.year()} 年 ${d.month() + 1} 月 ${d.date()} 日`;

// 某月的日历格子（周一起始补位；full 月视图固定 6 行，mini/选择器按需 5~6 行不留空行）
function monthCells(m, full = false) {
  const first = m.startOf('month');
  const start = first.subtract(mondayIndex(first), 'day');
  const rows = full ? 6 : Math.ceil((mondayIndex(first) + m.daysInMonth()) / 7);
  return Array.from({ length: rows * 7 }, (_, i) => start.add(i, 'day'));
}

// Calendar 渲染上下文：日期计算、store 状态与交互回调
const CalendarContext = createContext(null);
// 当前日期格子的上下文：默认 ContentCell / CellTitle / CellContent 与自定义插槽都从这里取当天数据
const CalendarCellContext = createContext(null);

export function useCalendarContext() {
  const ctx = useContext(CalendarContext);
  if (!ctx) throw new Error('Calendar 子组件 / 插槽内容必须在 <Calendar> 内使用');
  return ctx;
}

export function useCalendarCell() {
  const cell = useContext(CalendarCellContext);
  if (!cell) throw new Error('CellTitle / CellContent 必须在 Calendar 日期格子内使用');
  return cell;
}

// 插槽名（供 children 解析与 Calendar.xxx 挂载共用）
const SLOT_NAMES = [
  'Toolbar',
  'ToolbarButtons',
  'ToolbarTitle',
  'Content',
  'Weekdays',
  'ContentCells',
  'ContentCell',
  'CellTitle',
  'CellContent',
  'DatePicker',
];

// 标记组件：<Calendar.ToolbarButtons>...</Calendar.ToolbarButtons> 只作为「声明覆盖某插槽」的载体，
// Calendar 解析 children 时读取其 children 内容，自身不渲染任何 DOM
function createSlotMarker(name) {
  function SlotMarker() {
    return null;
  }
  SlotMarker.__calendarSlot = name;
  SlotMarker.displayName = `Calendar.${name}`;
  return SlotMarker;
}

// ---------- 默认插槽实现 ----------

// toolbar：mini 标题在左按钮在右；full 按钮在左标题在右
function DefaultToolbar() {
  const { mode, renderSlot } = useCalendarContext();
  return (
    <div
      className={
        'calendar__toolbar ' +
        (mode === 'mini' ? 'flex items-center justify-between px-1 py-1.5' : 'flex items-center gap-2 pb-3')
      }
    >
      {mode === 'mini' ? (
        <>
          {renderSlot('ToolbarTitle')}
          {renderSlot('ToolbarButtons')}
        </>
      ) : (
        <>
          {renderSlot('ToolbarButtons')}
          {renderSlot('ToolbarTitle')}
        </>
      )}
    </div>
  );
}

// 工具栏按钮：mini 是翻月小箭头；full 是「今天」+ 随视图方向变化的翻页箭头
function DefaultToolbarButtons() {
  const { mode, view, cur, setCur, goToday, step } = useCalendarContext();
  if (mode === 'mini') {
    return (
      <span className="calendar__toolbar-buttons flex items-center gap-0.5 text-gray-400">
        <button
          onClick={() => setCur(cur.subtract(1, 'month'))}
          className="p-0.5 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors"
        >
          <ChevronLeft size={13} />
        </button>
        <button
          onClick={() => setCur(cur.add(1, 'month'))}
          className="p-0.5 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors"
        >
          <ChevronRight size={13} />
        </button>
      </span>
    );
  }
  return (
    <div className="calendar__toolbar-buttons flex items-center gap-2">
      <button
        onClick={goToday}
        className="h-8 px-3 rounded-md border border-gray-200 bg-white text-sm hover:border-primary hover:text-primary transition-colors"
      >
        今天
      </button>
      {/* 箭头方向随视图切换：月视图上下（周在纵向堆叠），周/日视图左右 */}
      <span className="flex items-center text-gray-500">
        <button
          onClick={() => step(-1)}
          className="p-1 hover:text-gray-800 hover:bg-gray-100 rounded transition-colors"
          title={view === 'month' ? '上一月' : view === 'week' ? '上一周' : '前一天'}
        >
          {view === 'month' ? <ChevronUp size={18} /> : <ChevronLeft size={18} />}
        </button>
        <button
          onClick={() => step(1)}
          className="p-1 hover:text-gray-800 hover:bg-gray-100 rounded transition-colors"
          title={view === 'month' ? '下一月' : view === 'week' ? '下一周' : '后一天'}
        >
          {view === 'month' ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
        </button>
      </span>
    </div>
  );
}

// 标题：mini 是纯文本年月；full 是可点开日期选择器的按钮
function DefaultToolbarTitle() {
  const { mode, cur, title, openPicker } = useCalendarContext();
  if (mode === 'mini') {
    return (
      <span className="calendar__toolbar-title text-xs font-semibold text-gray-700">
        {cur.year()} 年 {cur.month() + 1} 月
      </span>
    );
  }
  return (
    <button
      onClick={openPicker}
      className="calendar__toolbar-title flex items-center gap-1 px-2 py-0.5 rounded hover:bg-gray-100 transition-colors"
      title="选择日期"
    >
      <span className="text-lg font-bold text-gray-800">{title}</span>
      <ChevronDown size={16} className="text-gray-400" />
    </button>
  );
}

// content：星期头 + 日期格子
function DefaultContent() {
  const { renderSlot } = useCalendarContext();
  return (
    <div className="calendar__content flex flex-col flex-1 min-h-0">
      {renderSlot('Weekdays')}
      {renderSlot('ContentCells')}
    </div>
  );
}

// 星期头：month/week 周一..周日；day 仅当天星期
function DefaultWeekdays() {
  const { mode, view, anchor, showGrid } = useCalendarContext();
  const weekdays =
    mode === 'full' && view === 'day'
      ? [WEEKDAYS_FULL[mondayIndex(anchor)]]
      : mode === 'full'
        ? WEEKDAYS_FULL
        : WEEKDAYS_MINI;
  return (
    <div
      className={
        'calendar__weekdays grid ' +
        (mode === 'full' && view === 'day' ? 'grid-cols-1 ' : 'grid-cols-7 ') +
        (mode === 'full' ? 'border-t border-l ' : '') +
        (showGrid ? 'border-gray-200' : 'border-transparent')
      }
    >
      {weekdays.map((w) => (
        <div
          key={w}
          className={
            mode === 'full'
              ? 'text-xs text-gray-500 px-2 py-1.5 border-r border-b ' +
                (showGrid ? 'border-gray-200' : 'border-transparent')
              : 'text-center text-[11px] text-gray-400 py-1'
          }
        >
          {w}
        </div>
      ))}
    </div>
  );
}

// 日期格子容器：mini 非当月留空；每个日期包一层 CellContext 再渲染 ContentCell 插槽
function DefaultContentCells() {
  const { mode, view, showGrid, cells, eventMap, inMonth, renderSlot } = useCalendarContext();
  return (
    // month：6 行均分（grid-rows-6 = minmax(0,1fr)，行高随容器缩放）；week：1 行 7 列；
    // day：1 行 1 列。full 模式统一 auto-rows-fr，让周/日的隐式行也撑满剩余高度；
    // 格子不设 min-height（写死最小高度会顶穿轨道把后续行溢出容器外），
    // 用 align stretch 自动等于行高，内部 flex-col + min-h-0 让任务列表跟着缩放
    <div
      className={
        'calendar__content-cells grid ' +
        // 仅 full 模式的日视图是单列；mini 永远按 7 列月历排
        (mode === 'full' && view === 'day' ? 'grid-cols-1 ' : 'grid-cols-7 ') +
        (mode === 'full' ? 'flex-1 min-h-0 auto-rows-fr overflow-hidden border-t ' : '') +
        (mode === 'full' && view === 'month' ? 'grid-rows-6 ' : '') +
        (mode === 'full' && showGrid ? 'border-gray-200' : 'border-transparent')
      }
    >
      {cells.map((d) => {
        const key = d.format('YYYY-MM-DD');
        const dayEvents = eventMap[key] || [];
        const outside = !inMonth(d);

        // mini：非当月留空
        if (mode === 'mini' && outside) {
          return <div key={key} className="h-7" />;
        }

        const cell = {
          key,
          date: d,
          events: dayEvents,
          outside,
          big: mode === 'full' && view !== 'month', // 周/日视图日期数字放大（对齐 Outlook）
        };
        return (
          <CalendarCellContext.Provider key={key} value={cell}>
            {renderSlot('ContentCell', cell)}
          </CalendarCellContext.Provider>
        );
      })}
    </div>
  );
}

// 日期格子外壳：负责点击/右键事件与边框、选中高亮
function DefaultContentCell() {
  const ctx = useCalendarContext();
  const cell = useCalendarCell();
  const { date: d } = cell;
  const { mode, showGrid, isSelected, selectDate, handleCellContextMenu, renderSlot } = ctx;
  return (
    <div
      onClick={() => selectDate(d)}
      onContextMenu={(e) => handleCellContextMenu(d, e)}
      className={
        mode === 'full'
          ? 'calendar__content-cell flex flex-col overflow-hidden px-2 py-1 border-r border-b cursor-pointer hover:bg-blue-50/40 transition-colors ' +
            (showGrid ? 'border-gray-200 ' : 'border-transparent ') +
            (isSelected(d) ? 'ring-1 ring-inset ring-primary bg-blue-50/30' : '')
          : 'calendar__content-cell h-7 flex items-center justify-center cursor-pointer rounded hover:bg-gray-100 transition-colors'
      }
    >
      {renderSlot('CellTitle', cell)}
      {mode === 'full' ? renderSlot('CellContent', cell) : null}
    </div>
  );
}

// 日期标题（格子里的日期数字）：mini 居中数字；full 顶部整行数字（可单独点击）
function DefaultCellTitle() {
  const ctx = useCalendarContext();
  const cell = useCalendarCell();
  const { mode, onDateTitleClick, isToday, dateLabel } = ctx;
  const d = cell.date;

  if (mode !== 'full') {
    return (
      /* mini：数字居中（今天带蓝圈） */
      <span className={'calendar__cell-title text-[11px] ' + (isToday(d) ? 'font-semibold' : 'text-gray-600')}>
        {isToday(d) ? (
          <span className="inline-flex items-center justify-center w-[18px] h-[18px] text-[10px] bg-primary text-white rounded-full">
            {dateLabel(d)}
          </span>
        ) : (
          dateLabel(d)
        )}
      </span>
    );
  }

  return (
    /* 日期 div：顶部整行（占据全部宽度）；可单独点击弹当日任务 */
    <div
      onClick={(e) => {
        if (!onDateTitleClick) return;
        e.stopPropagation();
        onDateTitleClick(d);
      }}
      className={
        'calendar__cell-title shrink-0 ' +
        (onDateTitleClick ? 'cursor-pointer hover:underline underline-offset-2 ' : '') +
        (cell.big
          ? 'text-xl font-semibold ' + (isToday(d) ? 'text-primary' : 'text-gray-800')
          : 'text-xs ' + (cell.outside ? 'text-gray-400' : isToday(d) ? '' : 'text-gray-700'))
      }
    >
      {cell.big ? (
        isToday(d) ? (
          <span className="inline-flex items-center justify-center w-8 h-8 bg-primary text-white rounded-md text-base">
            {d.date()}
          </span>
        ) : (
          d.date()
        )
      ) : isToday(d) ? (
        <span className="inline-flex items-center justify-center w-5 h-5 text-xs bg-primary text-white rounded-full">
          {dateLabel(d)}
        </span>
      ) : (
        dateLabel(d)
      )}
    </div>
  );
}

// 日期格子内容区（事件列表）：占据剩余全部空间，任务超出自动滚动；可整体替换实现自定义卡片
function DefaultCellContent() {
  const { events } = useCalendarCell();
  return (
    <div
      className={
        'calendar__cell-content mt-1 flex-1 min-h-0 overflow-y-auto space-y-1 ' +
        '[scrollbar-width:thin] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-gray-200 [&::-webkit-scrollbar-thumb]:rounded-full'
      }
    >
      {events.map((ev, i) => (
        <div
          key={i}
          onClick={(e) => {
            e.stopPropagation();
            ev.onClick && ev.onClick(ev);
          }}
          className="truncate text-[11px] leading-4 px-1.5 py-0.5 rounded-sm bg-orange-50 text-orange-600 border-l-2 border-orange-400 hover:bg-orange-100 transition-colors"
          title={ev.title || ev.label}
        >
          {ev.label}
        </div>
      ))}
    </div>
  );
}

// 日期选择器：模仿 Outlook，左 mini 月历（周/日视图才有）+ 右年份/12 月网格/今天
function DefaultDatePicker() {
  const {
    view,
    pickerMonth,
    setPickerMonth,
    setPickerOpen,
    anchor,
    isSelected,
    isToday,
    pickDay,
    pickMonth,
    goToday,
  } = useCalendarContext();
  const pickerCells = useMemo(() => monthCells(pickerMonth), [pickerMonth]);

  return (
    <>
      {/* 透明遮罩：点击任意处关闭 */}
      <div className="fixed inset-0 z-20" onClick={() => setPickerOpen(false)} />
      <div className="calendar__date-picker absolute left-0 top-12 z-30 flex gap-4 bg-white rounded-lg border border-gray-100 shadow-lg p-3">
        {/* 左：mini 月历（周/日视图才有，可直接点选某天） */}
        {view !== 'month' && (
          <div>
            <div className="flex items-center justify-between px-1 pb-1">
              <button
                onClick={() => setPickerMonth(pickerMonth.subtract(1, 'month'))}
                className="p-0.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors"
              >
                <ChevronLeft size={13} />
              </button>
              <span className="text-xs font-semibold text-gray-700">
                {pickerMonth.year()} 年 {pickerMonth.month() + 1} 月
              </span>
              <button
                onClick={() => setPickerMonth(pickerMonth.add(1, 'month'))}
                className="p-0.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors"
              >
                <ChevronRight size={13} />
              </button>
            </div>
            <div className="grid grid-cols-7">
              {WEEKDAYS_MINI.map((w) => (
                <div key={w} className="text-center text-[10px] text-gray-400 py-0.5 w-8">
                  {w}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {pickerCells.map((d) => (
                <button
                  key={d.format('YYYY-MM-DD')}
                  onClick={() => pickDay(d)}
                  className={
                    'w-8 h-7 text-xs rounded transition-colors ' +
                    (isSelected(d)
                      ? 'bg-primary text-white'
                      : isToday(d)
                        ? 'text-primary font-semibold hover:bg-gray-100'
                        : d.isSame(pickerMonth, 'month')
                          ? 'text-gray-600 hover:bg-gray-100'
                          : 'text-gray-300 hover:bg-gray-50')
                  }
                >
                  {d.date()}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 右：年份（上下箭头翻年）+ 12 月网格 + 今天 */}
        <div className="w-64">
          <div className="flex items-center justify-between px-1 pb-1">
            <span className="text-xs font-semibold text-gray-700">{pickerMonth.year()} 年</span>
            <span className="flex gap-0.5 text-gray-400">
              <button
                onClick={() => setPickerMonth(pickerMonth.subtract(1, 'year'))}
                className="p-0.5 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors"
              >
                <ChevronUp size={13} />
              </button>
              <button
                onClick={() => setPickerMonth(pickerMonth.add(1, 'year'))}
                className="p-0.5 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors"
              >
                <ChevronDown size={13} />
              </button>
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1 p-1">
            {Array.from({ length: 12 }, (_, i) => i).map((i) => (
              <button
                key={i}
                onClick={() => pickMonth(i)}
                className={
                  'h-10 rounded text-sm transition-colors ' +
                  (pickerMonth.month() === i
                    ? 'bg-primary/10 text-primary font-semibold'
                    : 'text-gray-600 hover:bg-gray-50')
                }
              >
                {i + 1} 月
              </button>
            ))}
          </div>
          <div className="flex justify-end px-1 pt-1">
            <button
              onClick={() => {
                goToday();
                setPickerOpen(false);
              }}
              className="text-xs text-gray-500 px-2 py-1 rounded hover:text-primary hover:bg-gray-50 transition-colors"
            >
              今天
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

const defaultSlots = {
  Toolbar: DefaultToolbar,
  ToolbarButtons: DefaultToolbarButtons,
  ToolbarTitle: DefaultToolbarTitle,
  Content: DefaultContent,
  Weekdays: DefaultWeekdays,
  ContentCells: DefaultContentCells,
  ContentCell: DefaultContentCell,
  CellTitle: DefaultCellTitle,
  CellContent: DefaultCellContent,
  DatePicker: DefaultDatePicker,
};

// Provider：向子树注入页面独立的日历 store
function CalendarProvider({ store, children }) {
  const [fallbackStore] = useState(() => createCalendarStore());
  return (
    <CalendarStoreContext.Provider value={store || fallbackStore}>{children}</CalendarStoreContext.Provider>
  );
}

export default function Calendar({
  mode = 'mini', // 'mini' | 'full'
  view: viewProp, // 兼容旧调用：传入则覆盖 store.view
  month, // 兼容旧调用：传入则覆盖 store.viewMonth（受控）
  defaultMonth, // 兼容旧调用：非受控初始月份
  onMonthChange,
  selected: selectedProp, // 兼容旧调用：传入则覆盖 store.selected（受控，可为 null）
  onSelect, // 点击日期回调 (dayjs) => void
  onDateTitleClick, // 点击日期数字回调 (dayjs) => void（与 onSelect 区分：工作台用它弹当日任务）
  onCellContextMenu, // 右键日期格子回调 (dayjs, MouseEvent) => void
  events = [], // [{ date: 'YYYY-MM-DD' | dayjs, label, title, onClick }] 按天展示的事件
  showGrid = true,
  className = '',
  children, // 声明式插槽覆盖：<Calendar.CellContent>...</Calendar.CellContent>
}) {
  const store = useContext(CalendarStoreContext) || defaultCalendarStore;
  // store 来自 Context（可能是默认实例或 Provider 注入实例），直接订阅字段
  const storeViewMonth = useStore(store, (s) => s.viewMonth);
  const storeSelected = useStore(store, (s) => s.selected);
  const storeView = useStore(store, (s) => s.view);
  const setStoreViewMonth = useStore(store, (s) => s.setViewMonth);
  const setStoreSelected = useStore(store, (s) => s.setSelected);

  const [pickerOpen, setPickerOpen] = useState(false); // 日期选择器是否打开（组件内部状态）
  const [pickerMonth, setPickerMonth] = useState(() => dayjs().startOf('month')); // 选择器浏览年月

  // 兼容旧受控 props：传了 prop 用 prop，否则读 store
  const view = viewProp !== undefined ? viewProp : storeView;
  // mode 只有 mini / full 两种；view(day/week/month) 是 full 专有的展示形态。
  // mini 永远按月历（7 列）展示，不受 store.view 影响 —— 例如 full 切到「天」时，
  // 同页共享 store 的 mini 日历不能被带成单列/单日。
  const effectiveView = mode === 'full' ? view : 'month';
  const cur = (month !== undefined ? month : storeViewMonth).startOf('month');
  const selected = selectedProp !== undefined ? selectedProp : storeSelected;
  const anchor = selected || dayjs(); // 周/日视图锚点（无选中时退回今天）

  // defaultMonth 兼容：仅在挂载时写入一次 store
  useEffect(() => {
    if (defaultMonth && month === undefined) setStoreViewMonth(dayjs(defaultMonth).startOf('month'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 解析 children 里的插槽覆盖声明
  const overrides = useMemo(() => {
    const map = {};
    Children.forEach(children, (child) => {
      if (isValidElement(child) && child.type && child.type.__calendarSlot) {
        map[child.type.__calendarSlot] = child.props.children;
      }
    });
    return map;
  }, [children]);

  const setCur = (m) => {
    const next = dayjs(m).startOf('month');
    if (month === undefined) setStoreViewMonth(next); // 非受控写 store
    onMonthChange && onMonthChange(next);
  };

  // 选中某天：未受控时写 store.selected，同时通知外部 onSelect
  const selectDate = (d) => {
    const value = dayjs(d);
    if (selectedProp === undefined) setStoreSelected(value);
    onSelect && onSelect(value);
  };

  // 视图对应的日期格子集合
  // month：6 行 × 7 列（含前后月补位，mini/full 共用同一算法）；week：锚点所在周的 7 天；day：仅锚点当天
  const cells = useMemo(() => {
    if (effectiveView === 'week') {
      const start = anchor.subtract(mondayIndex(anchor), 'day');
      return Array.from({ length: 7 }, (_, i) => start.add(i, 'day'));
    }
    if (effectiveView === 'day') return [anchor];
    return monthCells(cur, mode === 'full');
  }, [mode, effectiveView, anchor, cur]);

  // 事件按 'YYYY-MM-DD' 分组
  const eventMap = useMemo(() => {
    const map = {};
    for (const ev of events) {
      const key = dayjs(ev.date).format('YYYY-MM-DD');
      (map[key] = map[key] || []).push(ev);
    }
    return map;
  }, [events]);

  const isToday = (d) => d.isSame(dayjs(), 'day');
  const isSelected = (d) => selected && d.isSame(selected, 'day');
  const inMonth = (d) => d.isSame(cur, 'month');

  // 前后翻页：月视图 ±1 个月（配合上下箭头），周视图 ±7 天，日视图 ±1 天（配合左右箭头）
  const step = (dir) => {
    if (effectiveView === 'month') {
      setCur(cur.add(dir, 'month'));
      return;
    }
    const d = anchor.add(dir * (effectiveView === 'week' ? 7 : 1), 'day');
    setCur(d.startOf('month'));
    selectDate(d);
  };

  // 回到今天：三种视图都把锚点/月份拉回今天
  const goToday = () => {
    setCur(dayjs().startOf('month'));
    selectDate(dayjs());
  };

  // full 模式标题：月=「YYYY 年 M 月」；周=「M月D日 - M月D日」；日=「YYYY 年 M 月 D 日」
  const title = useMemo(() => {
    if (effectiveView === 'month') return `${cur.year()} 年 ${cur.month() + 1} 月`;
    if (effectiveView === 'week') {
      const start = anchor.subtract(mondayIndex(anchor), 'day');
      return `${fmtDate(start)} - ${fmtDate(start.add(6, 'day'))}`;
    }
    return fmtDate(anchor);
  }, [effectiveView, cur, anchor]);

  // 打开选择器时，浏览年月同步到当前锚点所在月份
  const openPicker = () => {
    setPickerMonth(anchor.startOf('month'));
    setPickerOpen(true);
  };

  // 选择器里选中某天：跳转并关闭
  const pickDay = (d) => {
    setCur(d.startOf('month'));
    selectDate(d);
    setPickerOpen(false);
  };

  // 选择器里选中某月：月视图直接跳月；周/日视图跳到该月 1 号
  const pickMonth = (i) => {
    const d = pickerMonth.month(i);
    setCur(d.startOf('month'));
    if (effectiveView !== 'month') selectDate(d);
    setPickerOpen(false);
  };

  // 格子里的日期文案：full 月视图非当月显示「M月D日」，当月只显示「D」
  const dateLabel = (d) => {
    if (mode === 'full' && effectiveView === 'month' && !inMonth(d)) return `${d.month() + 1}月${d.date()}日`;
    return d.date();
  };

  const handleCellContextMenu = (d, e) => {
    onCellContextMenu && onCellContextMenu(d, e);
  };

  const ctx = {
    store,
    mode,
    // mini 恒为 month，full 才是 store/受控传入的 day/week/month
    view: effectiveView,
    cur,
    selected,
    anchor,
    cells,
    eventMap,
    showGrid,
    events,
    // 选择器状态
    pickerOpen,
    pickerMonth,
    setPickerOpen,
    setPickerMonth,
    // 派生工具
    isToday,
    isSelected,
    inMonth,
    dateLabel,
    title,
    // 交互
    setCur,
    selectDate,
    step,
    goToday,
    openPicker,
    pickDay,
    pickMonth,
    handleCellContextMenu,
    onSelect,
    onDateTitleClick,
    // 插槽渲染：有覆盖用覆盖，没有用默认实现
    renderSlot: null,
  };

  // 覆盖插槽既支持传元素（<Calendar.CellContent><MyContent /></Calendar.CellContent>），
  // 也支持传函数（(ctx, cell) => ReactNode）；cell 只有格子内插槽才会传入
  ctx.renderSlot = (name, cell) => {
    if (Object.prototype.hasOwnProperty.call(overrides, name)) {
      const override = overrides[name];
      return typeof override === 'function' ? override(ctx, cell) : override;
    }
    const Default = defaultSlots[name];
    return Default ? <Default /> : null;
  };

  return (
    <CalendarContext.Provider value={ctx}>
      <div className={'calendar relative flex flex-col min-h-0 ' + className}>
        {ctx.renderSlot('Toolbar')}
        {mode === 'full' && pickerOpen && ctx.renderSlot('DatePicker')}
        {ctx.renderSlot('Content')}
      </div>
    </CalendarContext.Provider>
  );
}

// ---------- 挂载子组件 / 静态属性 ----------
Calendar.Provider = CalendarProvider;
SLOT_NAMES.forEach((name) => {
  Calendar[name] = createSlotMarker(name);
});
Calendar.useCalendarContext = useCalendarContext;
Calendar.useCalendarCell = useCalendarCell;
Calendar.createCalendarStore = createCalendarStore;
