// src/components/Calendar/index.jsx - 日历组件（mini / full 双模式，dayjs 驱动）
//
// mini：左侧栏堆叠用。星期头是「一 二 三 四 五 六 日」（没有"星期"二字），
//       只渲染当月日期，非当月位置留空。
// full：主区域视图，view 控制三种形态（模仿 Outlook 日历）：
//       - month：6×7 月网格，标题「2026 年 12 月」，前后翻页为上下箭头（↑↓）
//       - week ：一周 7 列，标题「2026 年 9 月 28 日 - 10 月 4 日」，箭头左右（←→）
//       - day  ：单日一列，标题「2026 年 9 月 28 日」，箭头左右（←→）
//       点击标题弹出日期选择器（模仿 Outlook）：月视图只有「年份 + 12 月」面板，
//       周/日视图左侧多一块 mini 月历可直接点选日期。周一起始。
//
// 两者都用 CSS grid 排布，showGrid 控制是否显示网格线。
import { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown } from 'lucide-react';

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

export default function Calendar({
  mode = 'mini', // 'mini' | 'full'
  view = 'month', // full 模式的视图：'month' | 'week' | 'day'
  month, // 受控：当前显示月份（dayjs，内部会 startOf('month')）
  defaultMonth, // 非受控初始月份
  onMonthChange,
  selected, // 选中的日期（dayjs）
  onSelect, // 点击日期回调 (dayjs) => void
  onCellContextMenu, // 右键日期格子回调 (dayjs, MouseEvent) => void（配合页面级 ContextMenu 用）
  events = [], // [{ date: 'YYYY-MM-DD' | dayjs, label, taskId }] 按天展示的事件 chip
  showGrid = true, // 是否显示网格线
  className = '',
}) {
  const [innerMonth, setInnerMonth] = useState(defaultMonth || dayjs().startOf('month'));
  const [pickerOpen, setPickerOpen] = useState(false); // 标题日期选择器
  const [pickerMonth, setPickerMonth] = useState(dayjs().startOf('month')); // 选择器内部浏览的年月
  const cur = (month || innerMonth).startOf('month');
  const setCur = (m) => {
    if (onMonthChange) onMonthChange(m);
    else setInnerMonth(m);
  };

  // 当前视图下的锚点日期（周/日视图跟随 selected；无 selected 时退回今天）
  const anchor = selected || dayjs();

  // 视图对应的日期格子集合
  // month：6 行 × 7 列（含前后月补位，mini/full 共用同一算法）；week：锚点所在周的 7 天；day：仅锚点当天
  const cells = useMemo(() => {
    if (mode === 'full' && view === 'week') {
      const start = anchor.subtract(mondayIndex(anchor), 'day');
      return Array.from({ length: 7 }, (_, i) => start.add(i, 'day'));
    }
    if (mode === 'full' && view === 'day') return [anchor];
    return monthCells(cur, mode === 'full');
  }, [mode, view, anchor, cur]);

  // 标题选择器里的 mini 月历格子（按需行数，不留过多空白）
  const pickerCells = useMemo(() => monthCells(pickerMonth), [pickerMonth]);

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
    if (view === 'month') {
      setCur(cur.add(dir, 'month'));
      return;
    }
    const d = anchor.add(dir * (view === 'week' ? 7 : 1), 'day');
    setCur(d.startOf('month')); // mini 日历跟随锚点所在月份
    onSelect && onSelect(d);
  };

  // 回到今天：三种视图都把锚点/月份拉回今天
  const goToday = () => {
    setCur(dayjs().startOf('month'));
    onSelect && onSelect(dayjs());
  };

  // full 模式标题：月=「YYYY 年 M 月」；周=「M月D日 - M月D日」；日=「YYYY 年 M 月 D 日」
  const title = useMemo(() => {
    if (view === 'month') return `${cur.year()} 年 ${cur.month() + 1} 月`;
    if (view === 'week') {
      const start = anchor.subtract(mondayIndex(anchor), 'day');
      return `${fmtDate(start)} - ${fmtDate(start.add(6, 'day'))}`;
    }
    return fmtDate(anchor);
  }, [view, cur, anchor]);

  // 打开选择器时，浏览年月同步到当前锚点所在月份
  const openPicker = () => {
    setPickerMonth(anchor.startOf('month'));
    setPickerOpen(true);
  };

  // 选择器里选中某天：跳转并关闭
  const pickDay = (d) => {
    setCur(d.startOf('month'));
    onSelect && onSelect(d);
    setPickerOpen(false);
  };

  // 选择器里选中某月：月视图直接跳月；周/日视图跳到该月 1 号
  const pickMonth = (i) => {
    const d = pickerMonth.month(i);
    setCur(d.startOf('month'));
    if (view !== 'month') onSelect && onSelect(d);
    setPickerOpen(false);
  };

  // 格子里的日期文案：full 月视图非当月显示「M月D日」，当月只显示「D」
  const dateLabel = (d) => {
    if (mode === 'full' && view === 'month' && !inMonth(d)) return `${d.month() + 1}月${d.date()}日`;
    return d.date();
  };

  return (
    <div className={'relative flex flex-col ' + className}>
      {/* ---------- 顶部工具栏 ---------- */}
      {mode === 'mini' ? (
        <div className="flex items-center justify-between px-1 py-1.5">
          <span className="text-xs font-semibold text-gray-700">
            {cur.year()} 年 {cur.month() + 1} 月
          </span>
          <span className="flex items-center gap-0.5 text-gray-400">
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
        </div>
      ) : (
        <div className="flex items-center gap-2 pb-3">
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
          {/* 标题可点击：弹出日期选择器（模仿 Outlook） */}
          <button
            onClick={openPicker}
            className="flex items-center gap-1 px-2 py-0.5 rounded hover:bg-gray-100 transition-colors"
            title="选择日期"
          >
            <span className="text-lg font-bold text-gray-800">{title}</span>
            <ChevronDown size={16} className="text-gray-400" />
          </button>
        </div>
      )}

      {/* ---------- 标题日期选择器（full 模式） ---------- */}
      {mode === 'full' && pickerOpen && (
        <>
          {/* 透明遮罩：点击任意处关闭 */}
          <div className="fixed inset-0 z-20" onClick={() => setPickerOpen(false)} />
          <div className="absolute left-0 top-12 z-30 flex gap-4 bg-white rounded-lg border border-gray-100 shadow-lg p-3">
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
      )}

      {/* ---------- 星期头 ---------- */}
      {/* month/week：周一..周日；day：仅当天星期 */}
      <div
        className={
          'grid ' +
          (mode === 'full' && view === 'day' ? 'grid-cols-1 ' : 'grid-cols-7 ') +
          (mode === 'full' ? 'border-t border-l ' : '') +
          (showGrid ? 'border-gray-200' : 'border-transparent')
        }
      >
        {(mode === 'full' && view === 'day'
          ? [WEEKDAYS_FULL[mondayIndex(anchor)]]
          : mode === 'full'
            ? WEEKDAYS_FULL
            : WEEKDAYS_MINI
        ).map((w) => (
          <div
            key={w}
            className={
              mode === 'full'
                ? 'text-xs text-gray-500 px-2 py-1.5 border-r border-b ' + (showGrid ? 'border-gray-200' : 'border-transparent')
                : 'text-center text-[11px] text-gray-400 py-1'
            }
          >
            {w}
          </div>
        ))}
      </div>

      {/* ---------- 日期格子 ---------- */}
      {/* month：6 行均分；week：1 行 7 列；day：1 行 1 列，均撑满剩余高度 */}
      <div
        className={
          'grid ' +
          (view === 'day' ? 'grid-cols-1 ' : 'grid-cols-7 ') +
          (mode === 'full' ? 'flex-1 min-h-0 border-t ' : '') +
          (mode === 'full' && view === 'month' ? 'grid-rows-6 ' : '') +
          (mode === 'full' && showGrid ? 'border-gray-200' : 'border-transparent')
        }
      >
        {cells.map((d) => {
          const key = d.format('YYYY-MM-DD');
          const dayEvents = eventMap[key] || [];
          const outside = !inMonth(d);
          const big = mode === 'full' && view !== 'month'; // 周/日视图日期数字放大（对齐 Outlook）

          // mini：非当月留空
          if (mode === 'mini' && outside) {
            return <div key={key} className="h-7" />;
          }

          return (
            <div
              key={key}
              onClick={() => onSelect && onSelect(d)}
              onContextMenu={(e) => onCellContextMenu && onCellContextMenu(d, e)}
              className={
                mode === 'full'
                  ? 'relative min-h-16 overflow-hidden px-2 py-1 border-r border-b cursor-pointer hover:bg-blue-50/40 transition-colors ' +
                    (showGrid ? 'border-gray-200' : 'border-transparent') +
                    (isSelected(d) ? ' ring-1 ring-inset ring-primary bg-blue-50/30' : '')
                  : 'h-7 flex items-center justify-center cursor-pointer rounded hover:bg-gray-100 transition-colors'
              }
            >
              {/* 日期数字：月视图沿用小字+今天蓝圈；周/日视图放大（对齐 Outlook 大数字） */}
              <span
                className={
                  big
                    ? 'text-xl font-semibold ' + (isToday(d) ? 'text-primary' : 'text-gray-800')
                    : mode === 'full'
                      ? 'absolute top-1 left-2 text-xs ' +
                        (outside ? 'text-gray-400' : isToday(d) ? '' : 'text-gray-700')
                      : 'text-[11px] ' + (isToday(d) ? 'font-semibold' : 'text-gray-600')
                }
              >
                {big ? (
                  isToday(d) ? (
                    <span className="inline-flex items-center justify-center w-8 h-8 bg-primary text-white rounded-md text-base">
                      {d.date()}
                    </span>
                  ) : (
                    d.date()
                  )
                ) : isToday(d) ? (
                  <span
                    className={
                      'inline-flex items-center justify-center bg-primary text-white rounded-full ' +
                      (mode === 'full' ? 'w-5 h-5 text-xs' : 'w-[18px] h-[18px] text-[10px]')
                    }
                  >
                    {dateLabel(d)}
                  </span>
                ) : (
                  dateLabel(d)
                )}
              </span>

              {/* 事件 chip（full 模式展示；月视图限 2 条，周/日视图空间更大放开到 8 条） */}
              {mode === 'full' && (
                <div className={big ? 'mt-1 space-y-1' : 'mt-6 space-y-1'}>
                  {dayEvents.slice(0, big ? 8 : 2).map((ev, i) => (
                    <div
                      key={i}
                      onClick={(e) => {
                        e.stopPropagation();
                        ev.onClick && ev.onClick(ev);
                      }}
                      className="truncate text-[11px] leading-4 px-1.5 py-0.5 rounded-sm bg-orange-50 text-orange-600 border-l-2 border-orange-400 hover:bg-orange-100 transition-colors"
                      title={ev.label}
                    >
                      {ev.label}
                    </div>
                  ))}
                  {dayEvents.length > (big ? 8 : 2) && (
                    <div className="text-[10px] text-gray-400 px-1">
                      还有 {dayEvents.length - (big ? 8 : 2)} 项
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
