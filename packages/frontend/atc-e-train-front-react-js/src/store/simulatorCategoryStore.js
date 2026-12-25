// src/store/simulatorCategoryStore.js - 模拟机练习库树（来自 PG simulator-exercise 表）
// 树结构：顶层年份目录（FOLDER）→ 12 个月（FOLDER）→ 练习（EXERCISE 叶子，内容存节点 data 字段）
// CRUD 走 simulatorCategoryApi，操作成功后重新拉树（树数据以后端为唯一事实源，不在前端维护副本）
import { create } from 'zustand';
import { simulatorCategoryApi } from '../api';

// 后端嵌套树 → TreeViewer 节点（不传 icon，用 TreeViewer 的层级图标：
// 一级 FolderTree / 二级 Folder|FolderOpen / 三级及更深 FileText）
function buildNodes(nodes) {
  return nodes.map((c) => ({
    id: c.id,
    label: c.name,
    ...(c.children && c.children.length
      ? { meta: String(c.children.length), children: buildNodes(c.children) }
      : {}),
    data: c, // 原始节点数据（含 node_type / parent_id / data）随 onSelect 抛回，右键菜单判定用
  }));
}

// 在后端原始树里按 id 找节点与其父节点（右键菜单判定「父是否为年份顶层」用）
function findWithParent(tree, id, parent = null) {
  for (const n of tree) {
    if (n.id === id) return { node: n, parent };
    const found = n.children && findWithParent(n.children, id, n);
    if (found) return found;
  }
  return null;
}

export { findWithParent };

const useSimulatorCategoryStore = create((set, get) => ({
  // ---------- state ----------
  tree: [], // 后端原始嵌套树
  nodes: [], // TreeViewer 节点
  selectedNode: null, // 当前选中的目录节点（整对象，右侧面板显示用）

  // ---------- actions ----------
  select: (selectedNode) => set({ selectedNode }),

  // 拉取目录树并转换成 TreeViewer 节点（所有写操作完成后都调它刷新）
  async loadCategories() {
    const tree = await simulatorCategoryApi.list();
    set({ tree, nodes: buildNodes(tree) });
  },

  // 新建子级：挂到 targetId 名下末尾
  // nodeType 由调用方按挂载位置决定：月份目录下新建练习传 'EXERCISE'，其余默认 FOLDER
  async createChild(targetId, name, nodeType) {
    const created = await simulatorCategoryApi.create({ name, parent_id: targetId, node_type: nodeType });
    await get().loadCategories();
    return created; // 返回新建节点（含 id），调用方可自动选中
  },

  // 新建同级：挂到 target 的父节点下，node_type 与 target 一致
  // 顶层节点（parent 为空，如年份）→ parent_id 传 null 在顶层新建同级（新年份）
  async createSibling(targetId, name) {
    const { node, parent } = findWithParent(get().tree, targetId) || {};
    if (!node) throw new Error('找不到节点，无法新建同级');
    await simulatorCategoryApi.create({
      name,
      parent_id: parent ? parent.id : null,
      node_type: node.node_type,
    });
    await get().loadCategories();
  },

  // 重命名
  async rename(id, name) {
    await simulatorCategoryApi.update(id, { name });
    await get().loadCategories();
  },

  // 复制（含子树，副本插到原节点后面）
  async duplicate(id) {
    await simulatorCategoryApi.copy(id);
    await get().loadCategories();
  },

  // 删除（仅叶子节点，后端强校验）
  async remove(id) {
    await simulatorCategoryApi.remove(id);
    // 删的是当前选中节点 → 清掉选中，避免右侧面板挂着已删除的目录
    if (get().selectedNode?.id === id) set({ selectedNode: null });
    await get().loadCategories();
  },

  // 上移/下移（dir=-1/+1）：同父兄弟重排后，把 sort_order 变了的节点逐个 PUT
  async move(id, dir) {
    const found = findWithParent(get().tree, id);
    if (!found || !found.parent) return;
    const siblings = found.parent.children; // 已按后端排序返回
    const idx = siblings.findIndex((s) => s.id === id);
    const target = idx + dir;
    if (target < 0 || target >= siblings.length) return; // 边界，不该发生（菜单已置灰）

    // 计算新顺序并重编号 1..n
    const order = siblings.map((s) => s.id);
    [order[idx], order[target]] = [order[target], order[idx]];
    await Promise.all(
      order.map((nodeId, i) => {
        const orig = siblings.find((s) => s.id === nodeId);
        // 只 PUT 排序变化的节点，减少无效请求
        return orig.sort_order === i + 1
          ? null
          : simulatorCategoryApi.update(nodeId, { sort_order: i + 1 });
      }).filter(Boolean)
    );
    await get().loadCategories();
  },
}));

export default useSimulatorCategoryStore;
