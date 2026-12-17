import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { FsEntry, LocalFileEntry } from '../types';
import { basename, dirname, HOME_DIR, isWithin, joinPath, normalizePath } from '../lib/path';

const now = Date.now();

export const STARTER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <defs>
    <radialGradient id="sky" cx="50%" cy="35%" r="75%">
      <stop offset="0" stop-color="#173567"/><stop offset=".55" stop-color="#0b1631"/><stop offset="1" stop-color="#050811"/>
    </radialGradient>
    <linearGradient id="aurora" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#58f0cd" stop-opacity="0"/><stop offset=".35" stop-color="#58f0cd" stop-opacity=".9"/>
      <stop offset=".7" stop-color="#7795ff" stop-opacity=".8"/><stop offset="1" stop-color="#c18cff" stop-opacity="0"/>
    </linearGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="26"/></filter>
  </defs>
  <rect width="1200" height="800" fill="url(#sky)"/>
  <g fill="#fff"><circle cx="160" cy="120" r="1.4"/><circle cx="290" cy="210" r="1"/><circle cx="420" cy="90" r="1.6"/><circle cx="610" cy="150" r="1.2"/><circle cx="830" cy="100" r="1.7"/><circle cx="980" cy="210" r="1.1"/><circle cx="1080" cy="90" r="1.4"/><circle cx="760" cy="240" r="1"/><circle cx="520" cy="280" r="1"/></g>
  <path d="M-100 380C180 160 420 470 690 270S1070 190 1320 330" fill="none" stroke="url(#aurora)" stroke-width="105" opacity=".78" filter="url(#blur)"/>
  <path d="M-80 500C220 360 430 560 720 400S1090 330 1290 450" fill="none" stroke="#8a7dff" stroke-width="40" opacity=".35" filter="url(#blur)"/>
  <path d="M0 640L220 490L350 580L560 400L730 570L880 470L1050 600L1200 500V800H0Z" fill="#08101f" opacity=".9"/>
  <path d="M0 700L180 610L310 680L500 560L710 690L900 590L1080 690L1200 620V800H0Z" fill="#050912"/>
  <g transform="translate(600 420)">
    <rect x="-58" y="-58" width="116" height="116" rx="34" fill="url(#aurora)"/>
    <path d="M0-38C5-8 23 10 53 15 23 20 5 38 0 68-5 38-23 20-53 15-23 10-5-8 0-38Z" fill="#081226"/>
  </g>
  <text x="600" y="575" text-anchor="middle" fill="#eef4ff" font-family="Segoe UI, Arial, sans-serif" font-size="42" font-weight="700" letter-spacing="10">NOVA</text>
  <text x="600" y="612" text-anchor="middle" fill="#8ea3c8" font-family="Segoe UI, Arial, sans-serif" font-size="15" letter-spacing="4">DESKTOP-CLASS WORKSPACE</text>
</svg>`;

const MANUAL = `# NOVA 使用手册

欢迎来到 **NOVA Desk**。这里不是一张仿桌面的图片，而是一套完整运行在浏览器里的桌面级工作台。

## 1. 文件与 GitHub 仓库

- 双击桌面上的 **文件**，可以管理本地虚拟文件系统。
- 点击工具栏的 **挂载仓库**，输入 \`owner/repo\` 或完整的 GitHub 链接。
- 公开仓库无需登录即可只读浏览；连接 GitHub Token 后可以浏览私有仓库、编辑文件并提交。
- 挂载后的仓库出现在 \`/mnt/github/owner/repo\`，与本地文件融为一体。
- 文件修改采用“暂存 → 提交”的 Git 流程，提交前不会改动远端分支。

## 2. 内置浏览器

- 浏览器支持多标签页、历史前进后退和地址栏搜索。
- **直连模式**：通过 iframe 加载允许嵌入的网站，速度快，保留完整交互。
- **阅读模式**：通过 CORS 代理抓取网页并清洗为可读正文，适合拒绝 iframe 嵌入的站点。
- 某些站点同时禁止嵌入且没有可用代理时，可点击右上角“在新标签打开”，使用系统浏览器访问。
- 在浏览器右上角的设置里，可以填写自己的代理地址模板（必须包含 \`{url}\`）。

## 3. 终端与 Git

终端不是装饰品，它直接操作同一套文件系统：

\`\`\`bash
ls
cd Projects
cat hello.js
code hello.js
cd /mnt/github/daomengkillerg/dsh-launcher
git status
git diff
git commit -m "docs: update readme"
git push
\`\`\`

\`git commit\` 会创建一个待推送提交，\`git push\` 才会真正写入 GitHub。也可以直接用编辑器里的“提交”按钮一步完成。

## 4. 快捷键

| 快捷键 | 作用 |
| --- | --- |
| Ctrl + Space | 打开全局搜索 |
| Ctrl + Alt + T | 打开终端 |
| Alt + Tab | 切换窗口 |
| Ctrl + S | 在编辑器中保存 |
| Esc | 关闭弹层 / 搜索 |

## 5. 数据存在哪里

- 设置、窗口布局和本地文件保存在浏览器的 LocalStorage 中。
- GitHub Token 只保存在当前标签页的 SessionStorage 中，关闭标签页即失效，永远不会写入仓库或页面源码。
- 所有代码都是纯静态资源，可以直接托管在 GitHub Pages 上。
`;

const SHORTCUTS = `# 键盘快捷键

| 快捷键 | 功能 |
| --- | --- |
| \`Ctrl + Space\` | 全局搜索（应用、文件、命令） |
| \`Ctrl + Alt + T\` | 打开终端 |
| \`Alt + Tab\` | 在窗口之间循环切换 |
| \`Ctrl + S\` | 编辑器保存当前文件 |
| \`Esc\` | 关闭开始菜单、搜索或弹窗 |
| 双击标题栏 | 最大化 / 还原窗口 |
| 拖动窗口到屏幕边缘 | 左 / 右分屏，拖到顶部最大化 |

在终端输入 \`help\` 可查看全部内置命令。
`;

const HELLO_JS = `// NOVA Desk · 可直接在编辑器中打开并保存
const user = {
  name: 'Nova',
  workspace: 'browser',
  online: true,
};

function greet({ name, workspace, online }) {
  const status = online ? '已在线' : '离线工作';
  return \`你好，\${name}！欢迎回到 \${workspace} 工作区（\${status}）。\`;
}

console.log(greet(user));

// 试试终端命令：cat hello.js 或 code hello.js
`;

const APP_TS = `type AppId = 'files' | 'browser' | 'editor' | 'terminal';

interface AppDefinition {
  id: AppId;
  title: string;
  width: number;
}

export const apps: AppDefinition[] = [
  { id: 'files', title: '文件', width: 1040 },
  { id: 'browser', title: 'NOVA 浏览器', width: 1180 },
  { id: 'editor', title: '代码编辑器', width: 1120 },
  { id: 'terminal', title: '终端', width: 900 },
];

export const findApp = (id: AppId): AppDefinition | undefined =>
  apps.find((app) => app.id === id);
`;

const LANDING_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>NOVA Starter</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #070b16; color: #f2f6ff;
      font-family: "Segoe UI", "Microsoft YaHei", sans-serif; }
    .card { width: min(620px, 88vw); padding: 48px; border-radius: 28px; border: 1px solid rgba(255,255,255,.1);
      background: radial-gradient(500px 300px at 15% 0%, rgba(96,238,203,.25), transparent 60%), #10182a;
      box-shadow: 0 30px 90px rgba(0,0,0,.45); }
    .tag { display: inline-block; padding: 5px 12px; border-radius: 999px; background: rgba(96,238,203,.14);
      color: #70f3d2; font-size: 12px; font-weight: 700; letter-spacing: .08em; }
    h1 { margin: 18px 0 10px; font-size: 42px; letter-spacing: -.04em; }
    p { color: #9fb0cd; line-height: 1.75; }
    button { margin-top: 18px; padding: 12px 18px; border: 0; border-radius: 12px; font-weight: 700; cursor: pointer;
      background: linear-gradient(135deg, #70f3d2, #7da6ff); color: #07101f; }
  </style>
</head>
<body>
  <main class="card">
    <span class="tag">NOVA STARTER</span>
    <h1>你的想法，从这里开始。</h1>
    <p>这是一个本地虚拟文件系统中的示例页面。在编辑器里修改它，保存后预览；或者把仓库挂载到 NOVA，把改动提交到 GitHub。</p>
    <button onclick="this.textContent='已连接 · ' + new Date().toLocaleTimeString()">点我试试</button>
  </main>
</body>
</html>
`;

const GETTING_STARTED = `# 从这里开始

这是 NOVA Desk 的虚拟桌面。你正在阅读一个保存在浏览器里的真实文件。

## 30 秒上手

1. **挂载一个 GitHub 仓库**：打开「文件」→「挂载仓库」，粘贴 \`https://github.com/daomengkillerg/dsh-launcher\`，点击挂载。
2. **做一点修改**：打开仓库中的 \`README.md\`，编辑并保存，改动会先进入暂存区。
3. **提交到 GitHub**：点击编辑器里的「提交并推送」，或者切换到终端运行 \`git status\`、\`git commit -m "..."\`、\`git push\`。
4. **打开内置浏览器**：在桌面双击「NOVA 浏览器」，输入地址或搜索内容。对于禁止 iframe 嵌入的网站，可以切换到「阅读模式」。

## 小提示

- 拖动窗口到屏幕左 / 右边缘可以分屏，拖到顶部可以最大化。
- 按 \`Ctrl + Space\` 打开全局搜索，可以搜索应用、文件和操作。
- 右上角的控制中心可以快速切换主题、壁纸与性能模式。
- 所有功能都在本地运行；GitHub Token 仅保存在当前标签页，不写入任何文件。
`;

export function createInitialFiles(): Record<string, LocalFileEntry> {
  const dirs = [
    HOME_DIR,
    `${HOME_DIR}/Desktop`,
    `${HOME_DIR}/Documents`,
    `${HOME_DIR}/Downloads`,
    `${HOME_DIR}/Pictures`,
    `${HOME_DIR}/Projects`,
  ];
  const files: Record<string, LocalFileEntry> = {};
  for (const dir of dirs) files[dir] = { type: 'dir', updatedAt: now };
  const add = (path: string, content: string, offset = 0) => {
    files[path] = { type: 'file', content, updatedAt: now - offset };
  };
  add(`${HOME_DIR}/Desktop/开始使用.md`, GETTING_STARTED, 1000);
  add(`${HOME_DIR}/Documents/NOVA 使用手册.md`, MANUAL, 2000);
  add(`${HOME_DIR}/Documents/键盘快捷键.md`, SHORTCUTS, 3000);
  add(`${HOME_DIR}/Projects/hello.js`, HELLO_JS, 4000);
  add(`${HOME_DIR}/Projects/app.ts`, APP_TS, 5000);
  add(`${HOME_DIR}/Projects/landing.html`, LANDING_HTML, 6000);
  add(`${HOME_DIR}/Pictures/nova-aurora.svg`, STARTER_SVG, 7000);
  add(`${HOME_DIR}/README.md`, GETTING_STARTED, 8000);
  return files;
}

function withParentDirs(files: Record<string, LocalFileEntry>, path: string, timestamp: number): void {
  let current = dirname(path);
  const chain: string[] = [];
  while (current && current !== '/') {
    chain.push(current);
    if (files[current]) break;
    current = dirname(current);
  }
  for (const dir of chain) {
    if (!files[dir]) files[dir] = { type: 'dir', updatedAt: timestamp };
  }
}

export function listLocalEntries(files: Record<string, LocalFileEntry>, dir: string): FsEntry[] {
  const base = normalizePath(dir);
  const children = new Map<string, FsEntry>();
  for (const [path, entry] of Object.entries(files)) {
    if (path === base) continue;
    if (!path.startsWith(base === '/' ? '/' : `${base}/`)) continue;
    const relative = base === '/' ? path.slice(1) : path.slice(base.length + 1);
    if (!relative) continue;
    const [head, ...rest] = relative.split('/');
    const childPath = joinPath(base, head);
    if (rest.length > 0 || entry.type === 'dir') {
      if (!children.has(head)) {
        children.set(head, { name: head, path: childPath, provider: 'local', kind: 'dir', modified: entry.updatedAt });
      }
      if (entry.type === 'file' && rest.length === 0) children.set(head, { name: head, path: childPath, provider: 'local', kind: 'dir', modified: entry.updatedAt });
    } else if (entry.type === 'file') {
      children.set(head, {
        name: head,
        path: childPath,
        provider: 'local',
        kind: 'file',
        modified: entry.updatedAt,
        size: new TextEncoder().encode(entry.content || '').length,
      });
    }
  }
  return Array.from(children.values()).sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'dir' ? -1 : 1;
    return a.name.localeCompare(b.name, 'zh-CN', { numeric: true, sensitivity: 'base' });
  });
}

interface LocalFSState {
  files: Record<string, LocalFileEntry>;
  writeFile: (path: string, content: string) => boolean;
  mkdir: (path: string) => boolean;
  remove: (path: string) => boolean;
  rename: (oldPath: string, newPath: string) => boolean;
  resetFS: () => void;
}

export const useLocalFS = create<LocalFSState>()(
  persist(
    (set, get) => ({
      files: createInitialFiles(),

      writeFile: (rawPath, content) => {
        const path = normalizePath(rawPath);
        const state = get();
        if (path === '/' || state.files[path]?.type === 'dir') return false;
        const timestamp = Date.now();
        const files = { ...state.files };
        withParentDirs(files, path, timestamp);
        files[path] = { type: 'file', content, updatedAt: timestamp };
        set({ files });
        return true;
      },

      mkdir: (rawPath) => {
        const path = normalizePath(rawPath);
        const state = get();
        if (state.files[path]?.type === 'file') return false;
        const timestamp = Date.now();
        const files = { ...state.files };
        withParentDirs(files, `${path}/.placeholder`, timestamp);
        files[path] = { type: 'dir', updatedAt: timestamp };
        set({ files });
        return true;
      },

      remove: (rawPath) => {
        const path = normalizePath(rawPath);
        if (path === '/' || path === HOME_DIR || isWithin(path, '/')) return false;
        const state = get();
        if (!state.files[path]) return false;
        const files = { ...state.files };
        for (const key of Object.keys(files)) {
          if (isWithin(path, key)) delete files[key];
        }
        set({ files });
        return true;
      },

      rename: (oldRaw, newRaw) => {
        const oldPath = normalizePath(oldRaw);
        const newPath = normalizePath(newRaw);
        const state = get();
        if (!state.files[oldPath] || state.files[newPath] || oldPath === '/' || newPath === '/') return false;
        if (isWithin(oldPath, newPath)) return false;
        const files = { ...state.files };
        const entries = Object.entries(files).filter(([key]) => isWithin(oldPath, key));
        for (const [key, entry] of entries) delete files[key];
        const timestamp = Date.now();
        for (const [key, entry] of entries) {
          const mapped = key === oldPath ? newPath : `${newPath}${key.slice(oldPath.length)}`;
          withParentDirs(files, mapped, timestamp);
          files[mapped] = { ...entry, updatedAt: timestamp };
        }
        set({ files });
        return true;
      },

      resetFS: () => set({ files: createInitialFiles() }),
    }),
    {
      name: 'nova-local-fs-v1',
      version: 1,
    },
  ),
);

export function localFsEntryPath(dir: string, name: string): string {
  return joinPath(dir, name);
}

export function describeLocalPath(path: string): string {
  return basename(normalizePath(path)) || '/';
}
