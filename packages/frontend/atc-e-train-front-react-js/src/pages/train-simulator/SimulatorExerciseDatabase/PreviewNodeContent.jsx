// src/pages/train-simulator/SimulatorExerciseDatabase/PreviewNodeContent.jsx
// 选中目录节点（FOLDER：年份 / 月份）时右侧内容：
// 浅灰色文字展示节点名 + 该目录内（递归子孙）的目录数 / 练习数统计，例如「共 12 个目录 · 25 个练习」。
// 目录下可「新建练习」（月份目录直接创建；年份顶层提示先选月份）。
const countTree = (raw) => {
    let folders = 0;
    let exercises = 0;
    const walk = (children) => {
        (children || []).forEach((c) => {
            if (c.node_type === "EXERCISE") exercises += 1;
            else {
                folders += 1;
                walk(c.children);
            }
        });
    };
    walk(raw?.children);
    return { folders, exercises };
};

export default function PreviewNodeContent({ node, onCreateExercise }) {
    // node 为 TreeViewer 节点：label 是显示名，data 是后端原始节点（含 children 嵌套树）
    const raw = node?.data || {};
    const { folders, exercises } = countTree(raw);

    return (
        <div className="h-full min-h-0 flex flex-col items-center justify-center gap-2 bg-white">
            <div className="text-base text-gray-400">{node?.label || raw.name}</div>
            <div className="text-sm text-gray-400">
                共 {folders} 个目录 · {exercises} 个练习
            </div>
            {onCreateExercise && (
                <button
                    onClick={onCreateExercise}
                    className="mt-1 text-sm text-gray-400 hover:text-gray-700 hover:underline underline-offset-2 transition-colors cursor-pointer"
                >
                    新建练习
                </button>
            )}
        </div>
    );
}
