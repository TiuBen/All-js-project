// src/pages/train-simulator/SimulatorPlan/index.jsx - 模拟机培训计划
// 布局：左侧 PlanCalendar（月历主视图）+ 右栏 PlanStatus（数据统计）
// 交互：
//   点日期数字或格子空白区 → 弹出「新建培训任务」（空白草稿，完成时追加当天新计划，不覆盖已有任务）
//   点日历上的具体任务 chip → 展示该条已保存任务（预填该计划的练习/教员/参训人员，可修改）
//   数据获取集中在这里：
//     员工 → userStore（PG user 表，is_instructor 区分教员栏；学员列展示全部人员，教员也可参训）
//     练习 → simulatorCategoryStore（练习库树里的 FILE 节点，created_at 反序）
//     培训计划 → simulatorPlanStore（/api/simulator-plans，只取 simulator-plan 表，
//       exercises/teachers/students 存 id 数组；保存时一天一条计划（含多份练习），
//       后端事务内按 学员 × 练习 生成 simulator-record）
import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import useUserStore from '../../../store/userStore';
import useSimulatorCategoryStore from '../../../store/simulatorCategoryStore';
import useSimulatorPlanStore from '../../../store/simulatorPlanStore';
import PlanStatus from './PlanStatus';
import PlanCalendar from './PlanCalendar';
import PlanDialog from './PlanDialog';
import usePermission from '../../../permissions/usePermission';

// 递归收集练习库树里的练习节点（node_type=FILE）作为可安排的练习列表
function collectExercises(nodes, parents = [], acc = []) {
  for (const n of nodes) {
    const path = [...parents, n.name].join(' / ');
    if (n.node_type === 'FILE') acc.push({ id: n.id, name: n.name, path, createdAt: n.created_at });
    if (n.children) collectExercises(n.children, [...parents, n.name], acc);
  }
  return acc;
}

// 一天的安排草稿：选中的练习 + 教员 + 参训人员（checkbox 勾选与拖拽都改这里）
const emptyDraft = () => ({ exercises: [], instructorIds: [], traineeIds: [] });

// 只能修改今天及以后的日期（按天比较；与后端校验一致，前端先拦截）
// 历史日期仍可点击查看（弹窗进入只读模式，不能勾选/拖拽/保存）
const isPastDate = (date) => dayjs(date).isBefore(dayjs().startOf('day'), 'day');
const PAST_TIP = '历史日期仅可查看，不能修改';

export default function SimulatorPlan() {
  const { users, loadUsers, currentUser } = useUserStore();
  const { tree, loadCategories } = useSimulatorCategoryStore();
  const plans = useSimulatorPlanStore((s) => s.plans);
  const loadPlans = useSimulatorPlanStore((s) => s.loadPlans);
  const createPlans = useSimulatorPlanStore((s) => s.createPlans);
  const removePlan = useSimulatorPlanStore((s) => s.removePlan);
  const [dialogDate, setDialogDate] = useState(null); // Dialog 打开的日期（'YYYY-MM-DD'，null = 关闭）
  const [editingPlanId, setEditingPlanId] = useState(null); // null = 新建任务；有值 = 展示/编辑该已保存任务
  const [readOnly, setReadOnly] = useState(false); // 历史日期只读（可点击查看，不能修改）
  // 计划权限按操作拆分：
  //   创建 = simulator.plan.create
  //   修改 = simulator.plan.update_all | update_own（own 仅限本人创建）
  //   删除 = simulator.plan.delete_all | delete_own（own 仅限本人创建）
  const { hasPermission } = usePermission();
  const canCreate = hasPermission('simulator.plan.create');
  const canUpdateAll = hasPermission('simulator.plan.update_all');
  const canUpdateOwn = hasPermission('simulator.plan.update_own');
  const canDeleteAll = hasPermission('simulator.plan.delete_all');
  const canDeleteOwn = hasPermission('simulator.plan.delete_own');
  // 超级管理员/培训主管可编辑全部；教员仅可编辑自己创建的计划；普通员工/学员不可编辑
  const canEditPlan = (plan) => {
    if (!plan || !canCreate) return false;
    const owner = currentUser?.id != null && plan.creater_id === currentUser.id;
    const canUpdate = canUpdateAll || (canUpdateOwn && owner);
    const canDelete = canDeleteAll || (canDeleteOwn && owner);
    return canUpdate && canDelete;
  };
  const [draft, setDraft] = useState(emptyDraft());

  useEffect(() => {
    loadUsers().catch(() => {});
    loadCategories().catch(() => {});
    loadPlans().catch(() => {});
  }, []);

  // 练习列表按 created_at 反向排序（新建的练习最优先）
  const exercises = useMemo(
    () =>
      collectExercises(tree).sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      ),
    [tree]
  );
  // 教员栏按 user.is_instructor 划分；学员列不筛教员
  const instructors = useMemo(() => users.filter((u) => u.is_instructor), [users]);
  const trainees = users;

  // ---- 点日期标题 / 格子空白：新建培训任务（空白草稿，保留当天已有任务）----
  //   普通员工 / 学员无创建权限：点击日期什么都不做（不弹提示、不打开弹窗）
  //   历史日期：只读查看当天任务（有多条先展示第一条），无任务则展示空白只读安排
  const openCreate = (date) => {
    if (!canCreate) return;
    if (isPastDate(date)) {
      const dayPlans = (plans || []).filter((p) => p.start_date === date);
      if (dayPlans.length) {
        openTask(dayPlans[0]);
        return;
      }
      setReadOnly(true);
      setEditingPlanId(null);
      setDraft(emptyDraft());
      setDialogDate(date);
      return;
    }
    setReadOnly(false);
    setEditingPlanId(null);
    setDraft(emptyDraft());
    setDialogDate(date);
  };

  // ---- 点具体任务 chip：展示该任务（预填该条计划的练习 / 教员 / 参训人员）----
  //   历史日期的任务进入只读模式：能看不能改
  const openTask = (plan) => {
    // 计划练习 id 数组 → 草稿练习对象（练习库里有就取完整信息，否则用后端解析的名称兜底）
    const planExs = (plan.exercises || []).map(
      (id, i) => exercises.find((e) => e.id === id) || { id, name: plan.exerciseNames?.[i] || `#${id}` }
    );
    // 历史日期只读；没有该计划修改/删除权限（如教员的非本人创建计划）也只读
    setReadOnly(isPastDate(plan.start_date) || !canEditPlan(plan));
    setEditingPlanId(plan.id);
    setDraft({
      exercises: planExs,
      instructorIds: [...(plan.teachers || [])],
      traineeIds: [...(plan.students || [])],
    });
    setDialogDate(plan.start_date);
  };

  // ---- Dialog 内草稿的增删（checkbox 勾选与拖拽共用；只读态直接忽略）----
  // 唯一教员不能同时作为参训人员（自己不能给自己当教员）：教员只选 1 人时，
  // 自动从参训名单里剔除该教员（PlanDialog 中对应学员 checkbox 也会禁用）
  const normalizeDraft = (d) => {
    if (d.instructorIds.length === 1 && d.traineeIds.includes(d.instructorIds[0])) {
      return { ...d, traineeIds: d.traineeIds.filter((id) => id !== d.instructorIds[0]) };
    }
    return d;
  };
  const toggleInDraft = (key, entry, idOf) =>
    setDraft((d) => {
      if (readOnly) return d;
      const list = d[key];
      const id = idOf(entry);
      const exists = list.some((x) => idOf(x) === id);
      return normalizeDraft({
        ...d,
        [key]: exists ? list.filter((x) => idOf(x) !== id) : [...list, entry],
      });
    });

  const handleToggleExercise = (ex) => toggleInDraft('exercises', ex, (x) => x.id);
  const handleToggleInstructor = (uid) => toggleInDraft('instructorIds', uid, (x) => x);
  const handleToggleTrainee = (uid) => toggleInDraft('traineeIds', uid, (x) => x);

  // 拖拽添加：只加入不做 toggle（目标已在草稿里则忽略）
  const addInDraft = (key, entry) =>
    setDraft((d) =>
      readOnly || d[key].some((x) => (key === 'exercises' ? x.id === entry.id : x === entry))
        ? d
        : normalizeDraft({ ...d, [key]: [...d[key], entry] })
    );

  const handleAddExercise = (ex) => addInDraft('exercises', ex);
  const handleAddInstructor = (uid) => addInDraft('instructorIds', uid);
  const handleAddTrainee = (uid) => addInDraft('traineeIds', uid);

  // 清空草稿（虚线区右上角清空按钮）
  const handleClear = () => {
    if (readOnly) return;
    setDraft(emptyDraft());
  };

  // 「完成」：
  //   新建任务 → 直接追加创建（一份计划含多份练习；当天已有任务保留）
  //   展示/编辑既有任务 → 先删该条旧计划再按草稿新建（不波及当天其它任务）
  const handleComplete = async () => {
    if (!dialogDate || readOnly) return;
    if (!canCreate) return;
    if (isPastDate(dialogDate)) {
      alert(PAST_TIP);
      return;
    }
    try {
      if (editingPlanId) await removePlan(editingPlanId);
      if (draft.exercises.length) {
        await createPlans({
          date: dialogDate,
          exercises: draft.exercises.map((x) => x.id),
          teachers: draft.instructorIds,
          students: draft.traineeIds,
        });
      }
      setDialogDate(null);
      setEditingPlanId(null);
    } catch (err) {
      alert('保存失败：' + (err.message || '未知错误'));
    }
  };

  const closeDialog = () => {
    setDialogDate(null);
    setEditingPlanId(null);
    setReadOnly(false);
  };

  return (
    <div className="flex gap-2 h-full min-h-0">
      {/* 左侧：月历主视图（点日期/空白 = 新建任务；点任务 chip = 展示该任务） */}
      <section className="flex-1 min-w-0 card p-0 overflow-hidden flex flex-col">
        <PlanCalendar
          plans={plans}
          onCreateTask={openCreate}
          onTaskClick={openTask}
          className="flex-1 min-h-0 p-3"
        />
      </section>

      {/* 右栏：数据统计 */}
      <PlanStatus schedules={plans} exercises={exercises} users={users} className="w-56 shrink-0" />

      {/* 当日安排 Dialog：isNew = 新建任务（空白草稿）；否则展示该条已保存任务 */}
      <PlanDialog
        open={!!dialogDate}
        date={dialogDate}
        isNew={!editingPlanId}
        readOnly={readOnly}
        blockedTraineeId={draft.instructorIds.length === 1 ? draft.instructorIds[0] : null}
        readOnlyTip={
          dialogDate && !isPastDate(dialogDate)
            ? '该培训计划仅可查看，不能修改'
            : '历史日期仅可查看，不能修改'
        }
        exercises={exercises}
        instructors={instructors}
        trainees={trainees}
        draft={draft}
        onToggleExercise={handleToggleExercise}
        onToggleInstructor={handleToggleInstructor}
        onToggleTrainee={handleToggleTrainee}
        onAddExercise={handleAddExercise}
        onAddInstructor={handleAddInstructor}
        onAddTrainee={handleAddTrainee}
        onClear={handleClear}
        onComplete={handleComplete}
        onClose={closeDialog}
      />
    </div>
  );
}
