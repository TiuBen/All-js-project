// src/store/theoryCategoryStore.js - 理论题库目录树（真实目录，来自 PG theory-category 表）
// 树结构：顶层 执照题库/地方题库 → 部分 → 大类（叶子，题目将挂这里）
// 与 trainTheoryStore（年-月-员工时间骨架）相互独立——题库页的树维度是「目录」
// CRUD 走 theoryCategoryApi，操作成功后重新拉树（树数据以后端为唯一事实源）
import { create } from 'zustand';
import { theoryCategoryApi } from '../api';

// 后端嵌套树 → TreeViewer 节点（不传 icon，用 TreeViewer 的层级图标：
// 一级 FolderTree / 二级 Folder|FolderOpen / 三级及更深 FileText）
function buildNodes(nodes, depth = 0) {
  return nodes.map((c) => ({
    id: c.id,
    label: c.name,
    ...(c.children && c.children.length
      ? { meta: String(c.children.length), children: buildNodes(c.children, depth + 1) }
      : {}),
    data: c, // 原始目录数据（parent_id / sort_order / tree_type）随 onSelect 抛回
  }));
}

// 在后端原始树里按 id 找节点与其父节点（新建同级/上移下移判定用）
function findWithParent(tree, id, parent = null) {
  for (const n of tree) {
    if (n.id === id) return { node: n, parent };
    const found = n.children && findWithParent(n.children, id, n);
    if (found) return found;
  }
  return null;
}

const useTheoryCategoryStore = create((set, get) => ({
  // ---------- state ----------
  tree: [], // 后端原始嵌套树
  nodes: [], // TreeViewer 节点
  selectedNode: null, // 当前选中的目录节点（整对象，右侧面板显示用）

  // ---------- actions ----------
  select: (selectedNode) => set({ selectedNode }),

  // 拉取目录树并转换成 TreeViewer 节点
  async loadCategories() {
    const tree = await theoryCategoryApi.list();
    set({ tree, nodes: buildNodes(tree) });
  },

  // 新建子级：挂到 targetId 名下末尾（tree_type 由后端继承，不传）
  async createChild(targetId, name) {
    await theoryCategoryApi.create({ name, parent_id: targetId });
    await get().loadCategories();
  },

  // 新建同级：挂到 target 的父节点下，排在同级末尾
  async createSibling(targetId, name) {
    const { parent } = findWithParent(get().tree, targetId) || {};
    const parentId = parent ? parent.id : null; // 顶层根的兄弟由后端拒绝，这里不拦
    await theoryCategoryApi.create({ name, parent_id: parentId });
    await get().loadCategories();
  },

  // 重命名
  async rename(id, name) {
    await theoryCategoryApi.update(id, { name });
    await get().loadCategories();
  },

  // 删除（后端会拒绝执照题库/顶层根/有子目录或挂题目的节点）
  async remove(id) {
    await theoryCategoryApi.remove(id);
    // 删的是当前选中节点 → 清掉选中，避免右侧面板挂着已删除的目录
    if (get().selectedNode?.id === id) set({ selectedNode: null });
    await get().loadCategories();
  },

  // 上移/下移（dir=-1/+1）：同级重排后重新编号 1..n，只 PUT 顺序变化的节点
  async move(id, dir) {
    const found = findWithParent(get().tree, id);
    if (!found || !found.parent) return;
    const siblings = found.parent.children; // 已按后端排序返回
    const idx = siblings.findIndex((s) => s.id === id);
    const target = idx + dir;
    if (target < 0 || target >= siblings.length) return; // 边界，菜单已置灰

    const order = siblings.map((s) => s.id);
    [order[idx], order[target]] = [order[target], order[idx]];
    await Promise.all(
      order.map((nodeId, i) => {
        const orig = siblings.find((s) => s.id === nodeId);
        return orig.sort_order === i + 1
          ? null
          : theoryCategoryApi.update(nodeId, { sort_order: i + 1 });
      }).filter(Boolean)
    );
    await get().loadCategories();
  },
}));

export default useTheoryCategoryStore;
