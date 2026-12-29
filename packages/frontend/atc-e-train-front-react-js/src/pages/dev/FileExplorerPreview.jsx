// 临时预览页：查看外部生成的 FileExplorer 组件效果（确认是否采用后可整页删除）
import FileExplorerExample from '../../components/FileExplorer/FileExplorerExample';

export default function FileExplorerPreview() {
  return (
    <div className="h-screen overflow-auto bg-gray-50 p-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-4">
          <h1 className="text-lg font-semibold text-gray-800">FileExplorer 临时预览</h1>
          <p className="mt-1 inline-block rounded bg-blue-50 px-2 py-0.5 text-xs text-blue-600">
            v3 · 菜单：展开/折叠、新建同级文件夹、新建子文件夹、新建同级文件、新建子文件、重命名、复制、上移、下移、删除
          </p>
          <p className="mt-1 text-sm text-gray-500">
            外部生成的示例页面（/dev/file-explorer）。右键文件夹/文件使用新版默认菜单（若仍是旧菜单请 Ctrl+F5 强刷）。
          </p>
        </div>
        <div className="h-[600px]">
          <FileExplorerExample />
        </div>
      </div>
    </div>
  );
}
