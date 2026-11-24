import React, { useEffect, useState } from 'react';
import { FileCode2, Folder } from 'lucide-react';

interface RepoNode {
  name: string;
  path: string;
  kind: 'file' | 'directory';
  size?: number;
  children?: RepoNode[];
}

interface ToolchainStatus {
  rustcInstalled: boolean;
  cargoInstalled: boolean;
  flutterInstalled: boolean;
  nodeVersion: string;
}

function RepoTreeItem({
  node,
  depth,
  selectedPath,
  onSelectFile,
}: {
  node: RepoNode;
  depth: number;
  selectedPath: string | null;
  onSelectFile: (path: string) => void;
}) {
  if (node.kind === 'directory') {
    return (
      <div>
        <div
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
          className="flex items-center gap-1.5 py-1 pr-2 text-xs font-medium text-[#5F5F5A] dark:text-[#949BA6]"
        >
          <Folder className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{node.name}</span>
        </div>
        {node.children?.map((child) => (
          <RepoTreeItem
            key={child.path}
            node={child}
            depth={depth + 1}
            selectedPath={selectedPath}
            onSelectFile={onSelectFile}
          />
        ))}
      </div>
    );
  }

  const active = selectedPath === node.path;
  return (
    <button
      type="button"
      onClick={() => onSelectFile(node.path)}
      style={{ paddingLeft: `${depth * 14 + 8}px` }}
      className={`w-full flex items-center gap-1.5 py-1 pr-2 text-xs font-mono text-left transition-colors ${
        active
          ? 'bg-[#0F4C81]/10 text-[#0F4C81] dark:bg-[#4D94D4]/15 dark:text-[#7BB4E8] font-medium'
          : 'text-[#141413] dark:text-[#D5DBE3] hover:bg-[#EFEFED] dark:hover:bg-[#1C2026]'
      }`}
    >
      <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-70" />
      <span className="truncate">{node.name}</span>
    </button>
  );
}

export const RepositoryView: React.FC = () => {
  const [tree, setTree] = useState<RepoNode[]>([]);
  const [toolchain, setToolchain] = useState<ToolchainStatus | null>(null);
  const [selectedPath, setSelectedPath] = useState<string>('docs/PROJECT_STATUS.md');
  const [fileContent, setFileContent] = useState<string>('');
  const [loadingFile, setLoadingFile] = useState(false);

  useEffect(() => {
    fetch('/api/nova/repo/tree')
      .then((r) => r.json())
      .then((data) => {
        if (data.ok) {
          setTree(data.tree);
          setToolchain(data.toolchainStatus);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    setLoadingFile(true);
    fetch(`/api/nova/repo/file?path=${encodeURIComponent(selectedPath)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.ok) setFileContent(data.content);
        else setFileContent(`Unable to load ${selectedPath}`);
      })
      .catch(() => setFileContent('Failed to read file.'))
      .finally(() => setLoadingFile(false));
  }, [selectedPath]);

  return (
    <div className="flex-1 h-full flex flex-col overflow-hidden bg-[#F7F7F5] dark:bg-[#0E1012]">
      {/* Header strip */}
      <div className="px-6 py-4 border-b border-[#E2E2DF] dark:border-[#262B33] bg-white dark:bg-[#15181C] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1
            className="text-lg font-semibold text-[#141413] dark:text-[#F2F4F7]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Nova Browser Monorepo &amp; Status
          </h1>
          <p className="text-xs text-[#5F5F5A] dark:text-[#949BA6]">
            Live read-only explorer of actual Rust crates, Flutter UI shell, CI workflows, and docs/PROJECT_STATUS.md on disk
          </p>
        </div>
        {toolchain && (
          <div className="text-xs font-mono text-[#5F5F5A] dark:text-[#949BA6] flex flex-wrap items-center gap-2">
            <span>Host Node {toolchain.nodeVersion}</span>
            <span aria-hidden="true">·</span>
            <span>rustc: {toolchain.rustcInstalled ? 'available' : 'not installed'}</span>
            <span aria-hidden="true">·</span>
            <span>flutter: {toolchain.flutterInstalled ? 'available' : 'not installed'}</span>
          </div>
        )}
      </div>

      {/* Split Explorer */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        <nav
          aria-label="Monorepo file tree"
          className="w-full md:w-72 shrink-0 h-52 md:h-full overflow-y-auto border-b md:border-b-0 md:border-r border-[#E2E2DF] dark:border-[#262B33] bg-[#F7F7F5] dark:bg-[#121417] py-2"
        >
          {tree.map((node) => (
            <RepoTreeItem
              key={node.path}
              node={node}
              depth={0}
              selectedPath={selectedPath}
              onSelectFile={setSelectedPath}
            />
          ))}
        </nav>

        <div className="flex-1 h-full flex flex-col overflow-hidden bg-white dark:bg-[#0E1012]">
          <div className="px-4 py-2 border-b border-[#E2E2DF] dark:border-[#262B33] text-xs font-mono text-[#5F5F5A] dark:text-[#949BA6]">
            nova-browser/{selectedPath}
          </div>
          <pre className="flex-1 overflow-auto p-5 text-xs font-mono leading-relaxed text-[#141413] dark:text-[#D5DBE3] whitespace-pre-wrap break-words">
            {loadingFile ? 'Loading file...' : fileContent}
          </pre>
        </div>
      </div>
    </div>
  );
};
