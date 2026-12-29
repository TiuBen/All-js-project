export function findNode(nodes, id, parent = null, depth = 0) {
  for (let index = 0; index < (nodes || []).length; index += 1) {
    const node = nodes[index];
    if (node.id === id) {
      return { node, parent, siblings: nodes, index, depth };
    }
    if (Array.isArray(node.children) && node.children.length) {
      const found = findNode(node.children, id, node, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

export function getNodePath(nodes, id) {
  const path = [];
  const walk = (items) => {
    for (const node of items || []) {
      path.push(node);
      if (node.id === id) return true;
      if (walk(node.children)) return true;
      path.pop();
    }
    return false;
  };
  return walk(nodes) ? path : [];
}

export function updateNodeInTree(nodes, id, updater) {
  return (nodes || []).map((node) => {
    if (node.id === id) return updater(node);
    if (Array.isArray(node.children)) {
      return { ...node, children: updateNodeInTree(node.children, id, updater) };
    }
    return node;
  });
}

export function removeNodeFromTree(nodes, id) {
  return (nodes || [])
    .filter((node) => node.id !== id)
    .map((node) => ({
      ...node,
      ...(Array.isArray(node.children)
        ? { children: removeNodeFromTree(node.children, id) }
        : {}),
    }));
}

export function insertSiblingNode(nodes, targetId, newNode) {
  let found = false;
  const result = [];
  for (const node of nodes || []) {
    if (node.id === targetId) {
      found = true;
      result.push(node, newNode);
    } else if (Array.isArray(node.children) && node.children.length) {
      const inner = insertSiblingNode(node.children, targetId, newNode);
      if (inner.found) found = true;
      result.push(inner.found ? { ...node, children: inner.nodes } : node);
    } else {
      result.push(node);
    }
  }
  return { nodes: result, found };
}

export function appendChildNode(nodes, parentId, newNode) {
  return (nodes || []).map((node) => {
    if (node.id === parentId) {
      return { ...node, children: [...(node.children || []), newNode] };
    }
    if (Array.isArray(node.children) && node.children.length) {
      return { ...node, children: appendChildNode(node.children, parentId, newNode) };
    }
    return node;
  });
}

export function moveNodeInTree(nodes, id, direction) {
  const list = nodes || [];
  const index = list.findIndex((node) => node.id === id);
  if (index !== -1) {
    const target = index + direction;
    if (target < 0 || target >= list.length) return nodes;
    const next = [...list];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  }
  let changed = false;
  const mapped = list.map((node) => {
    if (Array.isArray(node.children) && node.children.length) {
      const children = moveNodeInTree(node.children, id, direction);
      if (children !== node.children) {
        changed = true;
        return { ...node, children };
      }
    }
    return node;
  });
  return changed ? mapped : nodes;
}

export function generateNodeId(type) {
  return `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function cloneNodeWithNewIds(node) {
  const copy = {
    ...node,
    id: generateNodeId(node.type),
  };
  if (Array.isArray(node.children)) {
    copy.children = node.children.map(cloneNodeWithNewIds);
  }
  return copy;
}

export function defaultCreateNode({ type, name }) {
  return {
    id: generateNodeId(type),
    name,
    type,
    ...(type === 'folder' ? { children: [] } : {}),
  };
}
