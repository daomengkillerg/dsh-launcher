import { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import '@xterm/xterm/css/xterm.css';
import type { FileRef, FsEntry, MountedRepo } from '../types';
import {
  basename,
  dirname,
  extname,
  GITHUB_MOUNT_ROOT,
  HOME_DIR,
  joinPath,
  mountPath,
  normalizePath,
  resolveLocation,
  resolvePath,
} from '../lib/path';
import { findFsEntry, listDirectory } from '../lib/fsView';
import { formatBytes, formatRelativeTime } from '../lib/utils';
import { compactDiff, computeLineDiff } from '../lib/diff';
import { fetchBlobText, githubRequest } from '../lib/github';
import { openEditorFile, openPath } from '../lib/openFile';
import { useOS } from '../store/os';
import { useLocalFS } from '../store/fs';
import { useGitHub, buildRepoStats } from '../store/github';
import { useEditor } from '../store/editor';

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[38;2;255;123;138m',
  green: '\x1b[38;2;112;230;176m',
  yellow: '\x1b[38;2;255;212;121m',
  blue: '\x1b[38;2;124;169;255m',
  magenta: '\x1b[38;2;197;155;255m',
  cyan: '\x1b[38;2;103;217;235m',
  gray: '\x1b[90m',
  white: '\x1b[97m',
};

const HISTORY_KEY = 'nova.terminal.history.v1';
const TERM_HISTORY_LIMIT = 200;

const COMMANDS = [
  'help', 'clear', 'pwd', 'ls', 'cd', 'cat', 'echo', 'touch', 'mkdir', 'rm', 'cp', 'mv', 'open', 'code', 'edit',
  'browser', 'web', 'mount', 'unmount', 'repos', 'git', 'theme', 'date', 'whoami', 'uname', 'neofetch', 'df', 'history', 'about', 'exit',
];

function terminalTheme(theme: 'dark' | 'light') {
  if (theme === 'dark') {
    return {
      background: '#0b1120', foreground: '#dce6f6', cursor: '#6ee7c8', cursorAccent: '#0b1120',
      selectionBackground: 'rgba(95,160,255,.30)', selectionInactiveBackground: 'rgba(95,160,255,.16)',
      black: '#0b1120', red: '#ff7b8a', green: '#70e6b0', yellow: '#ffd479', blue: '#7ca9ff',
      magenta: '#c59bff', cyan: '#67d9eb', white: '#dfe8f7', brightBlack: '#5d6b84', brightRed: '#ff9aa6',
      brightGreen: '#8bf0c4', brightYellow: '#ffe19d', brightBlue: '#9bc0ff', brightMagenta: '#d6b5ff',
      brightCyan: '#8be9f6', brightWhite: '#ffffff',
    };
  }
  return {
    background: '#fbfcff', foreground: '#1a2438', cursor: '#16836c', cursorAccent: '#fbfcff',
    selectionBackground: 'rgba(46,120,220,.20)', selectionInactiveBackground: 'rgba(46,120,220,.10)',
    black: '#1a2438', red: '#c43b4c', green: '#147b56', yellow: '#966100', blue: '#255fb3',
    magenta: '#7b45b5', cyan: '#106b82', white: '#d5dbe6', brightBlack: '#758299', brightRed: '#d35362',
    brightGreen: '#1b9168', brightYellow: '#ad7505', brightBlue: '#3476cb', brightMagenta: '#9057c9',
    brightCyan: '#1c8098', brightWhite: '#0d1525',
  };
}

function displayCwd(cwd: string): string {
  if (cwd === HOME_DIR) return '~';
  if (cwd.startsWith(`${HOME_DIR}/`)) return `~${cwd.slice(HOME_DIR.length)}`;
  return cwd;
}

function stripTerminalControls(value: string): string {
  return value.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\x1b/g, '\\x1b').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
}

function tokenize(line: string): string[] {
  const result: string[] = [];
  const re = /"((?:\\.|[^"\\])*)"|'([^']*)'|([^\s]+)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(line))) {
    if (match[1] !== undefined) result.push(match[1].replace(/\\(["\\])/g, '$1'));
    else if (match[2] !== undefined) result.push(match[2]);
    else result.push(match[3]);
  }
  return result;
}

function splitChain(line: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let escaped = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\' && quote === '"') {
      current += ch;
      escaped = true;
      continue;
    }
    if (quote) {
      current += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '&' && line[i + 1] === '&') {
      parts.push(current.trim());
      current = '';
      i += 1;
      continue;
    }
    current += ch;
  }
  parts.push(current.trim());
  return parts.filter(Boolean);
}

function cellWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) || 0;
    width += code > 0x2e80 && code < 0xfe10 ? 2 : 1;
  }
  return width;
}

function padCell(text: string, width: number): string {
  return text + ' '.repeat(Math.max(0, width - cellWidth(text)));
}

function findRepoContext(cwd: string): { loc: Extract<ReturnType<typeof resolveLocation>, { kind: 'github' }>; mount: MountedRepo } | null {
  const loc = resolveLocation(cwd);
  if (loc.kind !== 'github') return null;
  const mount = useGitHub.getState().mounts[loc.repoId];
  return mount ? { loc, mount } : null;
}

export default function TerminalApp({ windowId }: { windowId: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const theme = useOS((state) => state.settings.theme);
  const activeWindowId = useOS((state) => state.activeWindowId);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'bar',
      cursorWidth: 1.5,
      fontSize: 13.5,
      lineHeight: 1.25,
      letterSpacing: 0.15,
      fontFamily: '"JetBrains Mono", "Cascadia Code", "SFMono-Regular", Consolas, monospace',
      scrollback: 2500,
      theme: terminalTheme(useOS.getState().settings.theme),
      allowTransparency: false,
      macOptionIsMeta: true,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.loadAddon(new WebLinksAddon((event, uri) => {
      event.preventDefault();
      window.open(uri, '_blank', 'noopener,noreferrer');
    }));
    term.open(host);
    fitRef.current = fit;
    termRef.current = term;
    const safeFit = () => {
      if (!host.isConnected || host.clientWidth < 30 || host.clientHeight < 20) return;
      try { fit.fit(); } catch { /* ignore */ }
    };
    requestAnimationFrame(() => {
      safeFit();
      term.focus();
    });

    const cwdRef = { current: HOME_DIR as string };
    let input = '';
    let busy = false;
    let history: string[] = [];
    let historyIndex = 0;
    let draft = '';
    try {
      const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
      if (Array.isArray(saved)) history = saved.filter((item): item is string => typeof item === 'string').slice(-TERM_HISTORY_LIMIT);
    } catch { history = []; }
    historyIndex = history.length;

    const out = (text = '') => term.write(text.replace(/\r?\n/g, '\r\n'));
    const promptText = () => `${C.bold}${C.cyan}nova${C.reset}${C.gray}@${C.reset}${C.blue}desk${C.reset} ${C.magenta}${displayCwd(cwdRef.current)}${C.reset} ${C.white}$${C.reset} `;
    const writePrompt = (leadingNewline = true) => {
      if (leadingNewline) out('\n');
      term.write(promptText());
    };
    const redraw = () => {
      term.write('\r\x1b[2K');
      term.write(promptText());
      term.write(input);
    };
    const succeed = (text: string) => { out(`${C.green}✓${C.reset} ${text}`); return true; };
    const fail = (text: string) => { out(`${C.red}错误：${text}${C.reset}`); return false; };
    const info = (text: string) => out(`${C.gray}${text}${C.reset}`);

    const fsSnapshot = () => ({ files: useLocalFS.getState().files, mounts: useGitHub.getState().mounts });

    const resolveAny = (token: string) => resolvePath(cwdRef.current, token);

    const directoryExists = (path: string): boolean => {
      const normalized = normalizePath(path);
      if (normalized === '/' || normalized === '/mnt' || normalized === GITHUB_MOUNT_ROOT) return true;
      const { files, mounts } = fsSnapshot();
      const entry = findFsEntry(normalized, files, mounts);
      return entry?.kind === 'dir';
    };

    const readAnyFile = async (path: string): Promise<string> => {
      const loc = resolveLocation(path);
      if (loc.kind === 'local') {
        const entry = useLocalFS.getState().files[loc.path];
        if (!entry) throw new Error(`没有那个文件或目录：${displayCwd(path)}`);
        if (entry.type === 'dir') throw new Error(`是一个目录：${displayCwd(path)}`);
        return entry.content || '';
      }
      if (loc.kind === 'github') {
        if (!loc.subpath) throw new Error('这是一个仓库目录，不是文件');
        return useGitHub.getState().readText(loc.repoId, loc.subpath);
      }
      throw new Error(`无法作为文件读取：${path}`);
    };

    const writeAnyFile = (path: string, content: string): boolean => {
      const loc = resolveLocation(path);
      if (loc.kind === 'local') {
        const ok = useLocalFS.getState().writeFile(loc.path, content);
        if (!ok) throw new Error('目标路径是一个目录，无法写入');
        return ok;
      }
      if (loc.kind === 'github') {
        if (!loc.repoId || !loc.subpath) throw new Error('不能在仓库根目录写入文件');
        if (!useGitHub.getState().mounts[loc.repoId]) throw new Error(`仓库 ${loc.repoId} 尚未挂载`);
        useGitHub.getState().stageFile(loc.repoId, loc.subpath, content);
        return true;
      }
      throw new Error('无法写入该路径');
    };

    const runGit = async (args: string[]): Promise<boolean> => {
      const ctx = findRepoContext(cwdRef.current);
      if (!ctx) return fail('当前目录不在已挂载的 GitHub 仓库中。先用 cd /mnt/github/owner/repo 或 git 仓库内执行。');
      const { mount } = ctx;
      const sub = args[0] || 'status';
      const gh = useGitHub.getState();
      if (sub === 'status') {
        out(`${C.bold}On branch ${mount.branch}${C.reset}`);
        if (mount.pendingCommit) {
          out(`${C.yellow}待推送提交：${mount.pendingCommit.message}${C.reset} ${C.gray}(${Object.keys(mount.pendingCommit.files).length} 个文件，执行 git push)${C.reset}`);
        }
        const entries = Object.entries(mount.changes);
        if (!entries.length) {
          out(mount.pendingCommit ? '没有新的暂存改动。' : 'nothing to commit, working tree clean');
          return true;
        }
        out('Changes to be committed:');
        for (const [path, content] of entries) {
          const tracked = mount.tree.some((item) => item.type === 'blob' && item.path === path);
          const letter = content === null ? 'D' : tracked ? 'M' : 'A';
          const color = letter === 'D' ? C.red : letter === 'A' ? C.green : C.yellow;
          out(`  ${color}${letter} ${path}${C.reset}`);
        }
        out(`${C.gray}使用 git diff 查看差异，git commit -m "说明" 创建提交，git push 推送。${C.reset}`);
        return true;
      }
      if (sub === 'diff' || sub === 'show') {
        const statOnly = args.includes('--stat');
        const filter = args.slice(1).find((arg) => !arg.startsWith('-'));
        const entries = Object.entries(mount.changes).filter(([path]) => !filter || path.includes(filter));
        if (!entries.length) {
          out('没有暂存改动。' + (mount.pendingCommit ? '（待推送提交已通过 git commit 创建，执行 git push）' : ''));
          return true;
        }
        let totalAdd = 0;
        let totalDel = 0;
        for (const [path, content] of entries.slice(0, 12)) {
          const treeEntry = mount.tree.find((item) => item.type === 'blob' && item.path === path);
          const before = treeEntry ? await fetchBlobText(mount.owner, mount.name, treeEntry.sha) : '';
          const after = content === null ? '' : content;
          const diff = computeLineDiff(before, after);
          totalAdd += diff.additions;
          totalDel += diff.deletions;
          if (statOnly) {
            out(` ${padCell(path, 44)} ${C.green}+${diff.additions}${C.reset} ${C.red}-${diff.deletions}${C.reset}`);
          } else {
            out(`${C.bold}diff --git a/${path} b/${path}${C.reset}`);
            if (!treeEntry) out(`${C.green}new file mode 100644${C.reset}`);
            if (content === null) out(`${C.red}deleted file mode 100644${C.reset}`);
            for (const line of compactDiff(diff.lines).slice(0, 240)) {
              if (line.type === 'add') out(`${C.green}+${stripTerminalControls(line.text)}${C.reset}`);
              else if (line.type === 'del') out(`${C.red}-${stripTerminalControls(line.text)}${C.reset}`);
              else out(`${C.gray} ${stripTerminalControls(line.text)}${C.reset}`);
            }
            if (diff.truncated) info('（文件较大，已按整文件替换方式显示差异）');
          }
        }
        if (entries.length > 12) info(`仅显示前 12 个文件，共 ${entries.length} 个改动。`);
        out(`${C.gray}${entries.length} files changed, ${totalAdd} insertions(+), ${totalDel} deletions(-)${C.reset}`);
        return true;
      }
      if (sub === 'add') {
        info('NOVA 在保存或新建文件时会自动暂存，无需执行 git add。');
        return true;
      }
      if (sub === 'commit') {
        const mIndex = args.findIndex((arg) => arg === '-m' || arg === '--message');
        let message = mIndex >= 0 ? args[mIndex + 1] || '' : '';
        if (!message && mIndex >= 0) message = args.slice(mIndex + 2).join(' ');
        if (!message.trim()) return fail('用法：git commit -m "提交说明"');
        const count = Object.keys(mount.changes).length;
        if (!count) return fail('没有可提交的暂存改动。先保存或新建文件。');
        try {
          gh.prepareCommit(mount.id, message.trim());
          useEditor.getState().syncStagedFlags(mount.id);
          out(`[${mount.branch} 待推送] ${message.trim()}`);
          out(` ${count} files changed · 执行 ${C.cyan}git push${C.reset} 写入 GitHub`);
          return true;
        } catch (error) {
          return fail(error instanceof Error ? error.message : String(error));
        }
      }
      if (sub === 'push') {
        if (!mount.pendingCommit) {
          if (Object.keys(mount.changes).length) return fail('还有未提交的暂存改动，请先执行 git commit -m "说明"。');
          return fail('没有待推送的提交。');
        }
        out('正在推送到 GitHub…');
        try {
          const result = await gh.pushPendingCommit(mount.id);
          useEditor.getState().syncStagedFlags(mount.id);
          out(`${C.green}✓ ${result.fileCount} 个文件已推送到 ${result.branch}${result.createdBranch ? '（新分支）' : ''}${C.reset}`);
          out(`  commit ${result.sha}`);
          out(`  ${C.cyan}${result.url}${C.reset}`);
          return true;
        } catch (error) {
          return fail(error instanceof Error ? error.message : String(error));
        }
      }
      if (sub === 'log') {
        out('正在读取最近提交…');
        try {
          type CommitItem = { sha: string; html_url: string; commit: { message: string; author: { name: string; date: string } } };
          const commits = await githubRequest<CommitItem[]>(
            `/repos/${encodeURIComponent(mount.owner)}/${encodeURIComponent(mount.name)}/commits?sha=${encodeURIComponent(mount.branch)}&per_page=8`,
          );
          if (!commits.length) info('这个分支还没有提交。');
          for (const item of commits) {
            const title = item.commit.message.split('\n')[0];
            const when = new Date(item.commit.author.date).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
            out(`${C.yellow}${item.sha.slice(0, 7)}${C.reset} ${stripTerminalControls(title)} ${C.gray}— ${item.commit.author.name}, ${when}${C.reset}`);
          }
          return true;
        } catch (error) {
          return fail(error instanceof Error ? error.message : String(error));
        }
      }
      if (sub === 'branch') {
        const branches = Array.from(new Set([mount.branch, ...mount.branches]));
        for (const branch of branches) out(`${branch === mount.branch ? `${C.green}* ${branch}${C.reset}` : `  ${branch}`}`);
        return true;
      }
      if (sub === 'switch' || sub === 'checkout') {
        const target = args[1];
        if (!target) return fail('用法：git switch <分支名>');
        if (target === mount.branch) return succeed(`已经在分支 ${target} 上。`);
        if (Object.keys(mount.changes).length || mount.pendingCommit) {
          return fail('有未提交的改动或待推送提交。请先提交并 push，或使用 git discard 丢弃改动。');
        }
        if (!mount.branches.includes(target)) return fail(`本地未找到分支 ${target}。先执行 git pull 刷新分支列表。`);
        await gh.switchBranch(mount.id, target);
        return succeed(`已切换到分支 ${target}`);
      }
      if (sub === 'pull' || sub === 'fetch') {
        out('正在从 GitHub 刷新仓库…');
        await gh.refreshRepo(mount.id);
        return succeed(`已刷新 ${mount.id} · ${mount.branch}`);
      }
      if (sub === 'discard') {
        gh.discardChange(mount.id);
        gh.discardPendingCommit(mount.id);
        useEditor.getState().syncStagedFlags(mount.id);
        return succeed('已丢弃该仓库的全部暂存改动与待推送提交。');
      }
      if (sub === 'remote') {
        out(`origin  https://github.com/${mount.owner}/${mount.name}.git (fetch)`);
        out(`origin  https://github.com/${mount.owner}/${mount.name}.git (push)`);
        return true;
      }
      return fail(`不支持的 git 子命令：${sub}。可用：status / diff / add / commit / push / log / branch / switch / pull / discard / remote`);
    };

    const runSingle = async (raw: string): Promise<boolean> => {
      let argv = tokenize(raw);
      if (!argv.length) return true;
      const cmd = argv[0];
      const args = argv.slice(1);
      if (cmd === 'll' || cmd === 'dir') { argv = ['ls', ...args]; }
      else if (cmd === 'cls') { argv = ['clear']; }
      const actual = argv[0];
      const cmdArgs = argv.slice(1);

      switch (actual) {
        case 'help': {
          out(`${C.bold}${C.cyan}NOVA Shell${C.reset} ${C.gray}· 直接操作本地虚拟文件系统与 GitHub 挂载点${C.reset}`);
          out('');
          const rows: Array<[string, string]> = [
            ['ls [路径]', '列出目录内容（加 -l 查看大小与状态）'],
            ['cd [路径]', '切换目录；支持 ~、..、绝对路径与 /mnt/github/owner/repo'],
            ['pwd', '显示当前路径'],
            ['cat <文件...>', '输出文件内容'],
            ['echo <文本> [> 文件]', '输出文本，或用 > / >> 重定向写入'],
            ['touch / mkdir / rm', '新建文件 / 本地新建目录 / 删除（目录需 -r）'],
            ['cp / mv <源> <目标>', '复制 / 移动文件，跨本地与 GitHub 同样适用'],
            ['open [路径]', '用 NOVA 应用打开文件、目录或网址'],
            ['code <文件>', '在代码编辑器中打开文件'],
            ['browser [地址]', '在内置浏览器中打开网页'],
            ['mount [owner/repo] [分支]', '不带参数打开挂载窗口；带参数直接挂载并进入'],
            ['repos / unmount [仓库]', '查看或卸载已挂载仓库'],
            ['git <子命令>', 'status · diff · add · commit -m · push · log · branch · switch · pull'],
            ['theme [dark|light]', '切换桌面主题'],
            ['neofetch / df / history', '系统信息 / 存储用量 / 命令历史'],
          ];
          for (const [usage, desc] of rows) out(`  ${C.yellow}${padCell(usage, 34)}${C.reset} ${desc}`);
          out('');
          info('支持 && 串联命令，例如：git commit -m "docs: update" && git push');
          return true;
        }
        case 'clear': {
          term.clear();
          term.write('\x1b[2J\x1b[H');
          return true;
        }
        case 'pwd':
          out(cwdRef.current);
          return true;
        case 'ls': {
          const long = cmdArgs.includes('-l') || cmdArgs.includes('-la') || cmdArgs.includes('-al');
          const targetArg = cmdArgs.find((arg) => !arg.startsWith('-'));
          const target = targetArg ? resolveAny(targetArg) : cwdRef.current;
          const { files, mounts } = fsSnapshot();
          if (!targetArg && target === GITHUB_MOUNT_ROOT) {
            const repoEntries = listDirectory(target, files, mounts);
            if (!repoEntries.length) { info('还没有挂载仓库。运行 mount owner/repo 或输入 mount 打开图形窗口。'); return true; }
          }
          const entry = findFsEntry(target, files, mounts);
          if (!entry && target !== GITHUB_MOUNT_ROOT && target !== '/mnt' && target !== '/') return fail(`没有那个文件或目录：${displayCwd(target)}`);
          if (entry?.kind === 'file') {
            out(`${C.white}${basename(target)}${C.reset}`);
            return true;
          }
          const entries = listDirectory(target, files, mounts);
          if (!entries.length) {
            info('（空目录）');
            return true;
          }
          if (long) {
            for (const item of entries) {
              const size = item.kind === 'dir' ? '     -' : padCell(formatBytes(item.size), 10);
              const stage = item.staged === 'modified' ? `${C.yellow} M${C.reset}` : item.staged === 'added' ? `${C.green} A${C.reset}` : item.staged === 'pending' ? `${C.cyan} P${C.reset}` : '  ';
              const label = item.kind === 'dir' ? `${C.blue}${item.name}/${C.reset}` : `${C.white}${item.name}${C.reset}`;
              out(`${item.kind === 'dir' ? `${C.blue}d${C.reset}` : `${C.gray}-${C.reset}`} ${size}${stage}  ${label}`);
              if (item.isMount && item.repoId) info(`                ${mounts[item.repoId]?.branch || ''}`);
            }
            return true;
          }
          const cols = Math.max(1, Math.floor((term.cols || 80) / 24));
          const rows = Math.ceil(entries.length / cols);
          const widths = new Map<string, number>();
          for (const item of entries) {
            const plain = item.kind === 'dir' ? `${item.name}/` : item.name;
            widths.set(item.name, Math.max(widths.get(item.name) || 0, cellWidth(plain)));
          }
          for (let r = 0; r < rows; r += 1) {
            let line = '';
            for (let c = 0; c < cols; c += 1) {
              const item = entries[r + c * rows];
              if (!item) continue;
              const plain = item.kind === 'dir' ? `${item.name}/` : `${item.name}${item.staged === 'modified' ? '*' : item.staged === 'added' ? '+' : ''}`;
              const color = item.kind === 'dir' ? C.blue : item.staged === 'modified' ? C.yellow : item.staged === 'added' ? C.green : item.staged === 'pending' ? C.cyan : C.white;
              const width = Math.max(22, widths.get(item.name) || plain.length);
              line += `${color}${padCell(plain, width)}${C.reset}`;
            }
            out(line.trimEnd());
          }
          return true;
        }
        case 'cd': {
          const target = resolveAny(cmdArgs[0] || '~');
          if (!directoryExists(target)) {
            const loc = resolveLocation(target);
            const hint = loc.kind === 'github' && !useGitHub.getState().mounts[loc.repoId] ? `（仓库 ${loc.repoId} 尚未挂载）` : '';
            return fail(`没有那个目录：${displayCwd(target)}${hint}`);
          }
          cwdRef.current = target;
          return true;
        }
        case 'cat': {
          if (!cmdArgs.length) return fail('用法：cat <文件...>');
          for (const arg of cmdArgs) {
            const path = resolveAny(arg);
            const content = await readAnyFile(path);
            out(stripTerminalControls(content));
            if (content && !content.endsWith('\n')) out('');
          }
          return true;
        }
        case 'echo': {
          const rest = cmdArgs;
          const redirectIndex = rest.findIndex((item) => item === '>' || item === '>>');
          const append = redirectIndex >= 0 && rest[redirectIndex] === '>>';
          const text = (redirectIndex >= 0 ? rest.slice(0, redirectIndex) : rest).join(' ');
          if (redirectIndex >= 0) {
            const targetName = rest[redirectIndex + 1];
            if (!targetName) return fail('重定向缺少目标文件');
            const target = resolveAny(targetName);
            let previous = '';
            if (append) {
              try { previous = await readAnyFile(target); } catch { previous = ''; }
            }
            writeAnyFile(target, `${previous}${text}\n`);
            const loc = resolveLocation(target);
            return succeed(loc.kind === 'github' ? `已写入并暂存 ${displayCwd(target)}` : `已写入 ${displayCwd(target)}`);
          }
          out(text);
          return true;
        }
        case 'touch': {
          if (!cmdArgs.length) return fail('用法：touch <文件...>');
          for (const arg of cmdArgs) {
            const path = resolveAny(arg);
            const loc = resolveLocation(path);
            if (loc.kind === 'local') {
              const existing = useLocalFS.getState().files[loc.path];
              if (existing?.type === 'dir') return fail(`${displayCwd(path)} 是一个目录`);
              useLocalFS.getState().writeFile(loc.path, existing?.content || '');
            } else if (loc.kind === 'github') {
              const mount = useGitHub.getState().mounts[loc.repoId];
              if (!mount) return fail(`仓库 ${loc.repoId} 尚未挂载`);
              if (Object.prototype.hasOwnProperty.call(mount.changes, loc.subpath) || mount.tree.some((item) => item.path === loc.subpath)) {
                info(`GitHub 文件的时间戳由提交记录管理：${loc.subpath}`);
              } else {
                useGitHub.getState().stageFile(loc.repoId, loc.subpath, '');
                succeed(`已新建并暂存 ${loc.subpath}`);
              }
            } else return fail('无法在这个位置创建文件');
          }
          return true;
        }
        case 'mkdir': {
          if (!cmdArgs.length) return fail('用法：mkdir <目录...>');
          if (resolveLocation(cwdRef.current).kind === 'github' || resolveLocation(resolveAny(cmdArgs[0])).kind === 'github') {
            return fail('Git 不跟踪空目录，GitHub 仓库中请直接新建文件（文件名可包含 /）。');
          }
          for (const arg of cmdArgs) {
            const target = resolveAny(arg);
            if (useLocalFS.getState().files[target]?.type === 'file') return fail(`已存在同名文件：${displayCwd(target)}`);
            useLocalFS.getState().mkdir(target);
          }
          return true;
        }
        case 'rm': {
          const recursive = cmdArgs.some((arg) => arg === '-r' || arg === '-rf' || arg === '-fr' || arg === '-R');
          const force = cmdArgs.some((arg) => arg === '-f' || arg === '-rf' || arg === '-fr');
          const targets = cmdArgs.filter((arg) => !arg.startsWith('-'));
          if (!targets.length) return fail('用法：rm [-r] <路径...>');
          for (const arg of targets) {
            const target = resolveAny(arg);
            if (target === HOME_DIR || target === '/' || target === GITHUB_MOUNT_ROOT) return fail('拒绝删除受保护的系统目录');
            const loc = resolveLocation(target);
            if (loc.kind === 'github') {
              const mount = useGitHub.getState().mounts[loc.repoId];
              if (!mount) { if (force) continue; return fail(`仓库 ${loc.repoId} 尚未挂载`); }
              if (!loc.subpath) return fail('不能在仓库根目录执行 rm，请使用 unmount 卸载仓库');
              const { files, mounts } = fsSnapshot();
              const entry = findFsEntry(target, files, mounts);
              if (!entry) { if (force) continue; return fail(`没有那个文件或目录：${displayCwd(target)}`); }
              const isDir = entry.kind === 'dir' || mount.tree.some((item) => item.type === 'blob' && item.path.startsWith(`${loc.subpath}/`));
              if (isDir && !recursive) return fail(`${displayCwd(target)} 是一个目录，请使用 rm -r`);
              useGitHub.getState().stageDelete(loc.repoId, [loc.subpath]);
              succeed(`已暂存删除 ${loc.subpath}（提交后生效）`);
            } else if (loc.kind === 'local') {
              const entry = useLocalFS.getState().files[loc.path];
              if (!entry) { if (force) continue; return fail(`没有那个文件或目录：${displayCwd(target)}`); }
              if (entry.type === 'dir' && !recursive) return fail(`${displayCwd(target)} 是一个目录，请使用 rm -r`);
              if (loc.path.startsWith(HOME_DIR) === false && !force) return fail('该路径受保护，请使用 rm -rf 明确确认');
              useLocalFS.getState().remove(loc.path);
              if (cwdRef.current === loc.path || cwdRef.current.startsWith(`${loc.path}/`)) cwdRef.current = dirname(loc.path);
            } else return fail('无法删除这个路径');
          }
          return true;
        }
        case 'cp':
        case 'mv': {
          if (cmdArgs.length < 2) return fail(`用法：${actual} <源> <目标>`);
          const source = resolveAny(cmdArgs[0]);
          let target = resolveAny(cmdArgs[1]);
          const { files, mounts } = fsSnapshot();
          const targetEntry = findFsEntry(target, files, mounts);
          if (targetEntry?.kind === 'dir') target = joinPath(target, basename(source));
          if (source === target) return fail('源路径与目标路径相同');
          const content = await readAnyFile(source);
          writeAnyFile(target, content);
          if (actual === 'mv') {
            const loc = resolveLocation(source);
            if (loc.kind === 'local') useLocalFS.getState().remove(loc.path);
            else if (loc.kind === 'github' && loc.subpath) useGitHub.getState().stageDelete(loc.repoId, [loc.subpath]);
          }
          const targetLoc = resolveLocation(target);
          return succeed(`${actual === 'mv' ? '已移动' : '已复制'}到 ${displayCwd(target)}${targetLoc.kind === 'github' ? '（已暂存）' : ''}`);
        }
        case 'open': {
          const arg = cmdArgs[0];
          if (arg && /^https?:\/\//i.test(arg)) {
            useOS.getState().launchApp('browser', { initialUrl: arg, navToken: Date.now() });
            return succeed(`正在内置浏览器中打开 ${arg}`);
          }
          const target = arg ? resolveAny(arg) : cwdRef.current;
          const { files, mounts } = fsSnapshot();
          const entry = findFsEntry(target, files, mounts);
          if (!entry) return fail(`没有那个文件或目录：${displayCwd(target)}`);
          await openPath(target);
          return true;
        }
        case 'code':
        case 'edit': {
          if (!cmdArgs.length) return fail(`用法：${actual} <文件>`);
          const target = resolveAny(cmdArgs[0]);
          const { files, mounts } = fsSnapshot();
          const entry = findFsEntry(target, files, mounts);
          if (!entry) return fail(`没有那个文件或目录：${displayCwd(target)}`);
          if (entry.kind === 'dir') return fail('代码编辑器只能打开文件');
          const loc = resolveLocation(target);
          let file: FileRef | null = null;
          if (loc.kind === 'local') file = { provider: 'local', path: loc.path };
          if (loc.kind === 'github') file = { provider: 'github', repoId: loc.repoId, path: loc.subpath };
          if (!file) return fail('无法解析该文件');
          await openEditorFile(file);
          return true;
        }
        case 'browser':
        case 'web': {
          const url = cmdArgs[0] || 'nova://start';
          useOS.getState().launchApp('browser', { initialUrl: url, navToken: Date.now() });
          return succeed(`正在内置浏览器中打开 ${url}`);
        }
        case 'mount': {
          if (!cmdArgs.length) {
            useOS.getState().launchApp('files', { openMount: true, navToken: Date.now() });
            return succeed('已打开图形挂载窗口。');
          }
          out(`正在挂载 ${cmdArgs[0]}…`);
          try {
            const mounted = await useGitHub.getState().mountRepo(cmdArgs[0], cmdArgs[1]);
            cwdRef.current = mountPath(mounted.id);
            return succeed(`已挂载 ${mounted.id} · ${mounted.branch}，当前目录已切换到 ${mountPath(mounted.id)}`);
          } catch (error) {
            return fail(error instanceof Error ? error.message : String(error));
          }
        }
        case 'unmount': {
          let repoId = cmdArgs[0];
          if (!repoId) {
            const loc = resolveLocation(cwdRef.current);
            if (loc.kind !== 'github') return fail('当前目录不在仓库中，请指定 owner/repo');
            repoId = loc.repoId;
          }
          if (!useGitHub.getState().mounts[repoId]) return fail(`仓库 ${repoId} 尚未挂载`);
          useGitHub.getState().unmountRepo(repoId);
          if (cwdRef.current === mountPath(repoId) || cwdRef.current.startsWith(`${mountPath(repoId)}/`)) cwdRef.current = HOME_DIR;
          return succeed(`已卸载 ${repoId}`);
        }
        case 'repos': {
          const mounts = Object.values(useGitHub.getState().mounts);
          if (!mounts.length) { info('还没有挂载仓库。运行 mount owner/repo 或输入 mount 打开图形窗口。'); return true; }
          for (const mount of mounts) {
            const stats = buildRepoStats(mount);
            out(`${C.blue}${mount.id}${C.reset} ${C.gray}·${C.reset} ${mount.branch} ${mount.private ? '· 私有' : '· 公开'} ${C.gray}· ${stats.files} 个文件 · ${stats.changed} 项暂存${mount.pendingCommit ? ' · 有待推送提交' : ''}${C.reset}`);
            out(`  ${C.gray}${mountPath(mount.id)}${C.reset}`);
          }
          return true;
        }
        case 'git':
          return runGit(cmdArgs);
        case 'theme': {
          const target = cmdArgs[0];
          if (!target) {
            out(`当前主题：${useOS.getState().settings.theme === 'dark' ? '深色 (dark)' : '浅色 (light)'}`);
            info('用法：theme dark | theme light');
            return true;
          }
          if (target !== 'dark' && target !== 'light') return fail('可用主题：dark、light');
          useOS.getState().setSettings({ theme: target });
          return succeed(`主题已切换为 ${target === 'dark' ? '深色' : '浅色'}`);
        }
        case 'date':
          out(new Date().toLocaleString('zh-CN', { dateStyle: 'full', timeStyle: 'medium' }));
          return true;
        case 'whoami':
          out(useOS.getState().settings.username);
          return true;
        case 'uname':
          out(`NOVA Desk 1.0.0 ${navigator.platform || 'Browser'} ${navigator.userAgent.includes('Edg') ? 'Edge' : navigator.userAgent.includes('Chrome') ? 'Chromium' : 'Web'}`);
          return true;
        case 'neofetch': {
          const settings = useOS.getState().settings;
          const uptime = Math.floor(performance.now() / 1000);
          const minutes = Math.floor(uptime / 60);
          const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
          const mounts = Object.keys(useGitHub.getState().mounts).length;
          const art = [
            `${C.cyan}      ✦      ${C.reset}`,
            `${C.blue}   ╭────────╮  ${C.reset}`,
            `${C.blue}   │ N O V A│  ${C.reset}`,
            `${C.blue}   ╰────────╯  ${C.reset}`,
            `${C.magenta}     ╱    ╲    ${C.reset}`,
            `${C.magenta}    ╱  ⌁⌁  ╲   ${C.reset}`,
          ];
          const infoLines = [
            `${C.cyan}${C.bold}${settings.username}@nova-desk${C.reset}`,
            `${C.gray}────────────────────────${C.reset}`,
            `${C.bold}OS${C.reset}        NOVA Desk 1.0.0`,
            `${C.bold}Host${C.reset}      ${navigator.platform || 'Browser'}`,
            `${C.bold}Uptime${C.reset}    ${minutes} min`,
            `${C.bold}Shell${C.reset}     nova-sh`,
            `${C.bold}Display${C.reset}   ${window.innerWidth}×${window.innerHeight}`,
            `${C.bold}Theme${C.reset}     ${settings.theme} / ${settings.accent}`,
            `${C.bold}Terminal${C.reset}  xterm.js`,
            `${C.bold}Mounts${C.reset}    ${mounts} GitHub repos`,
            ...(memory ? [`${C.bold}JS Heap${C.reset}   ${formatBytes(memory.usedJSHeapSize)}`] : []),
          ];
          for (let i = 0; i < Math.max(art.length, infoLines.length); i += 1) out(`${art[i] || '              '}  ${infoLines[i] || ''}`);
          return true;
        }
        case 'df': {
          const files = useLocalFS.getState().files;
          const localFiles = Object.values(files).filter((item) => item.type === 'file');
          out(`${C.bold}Filesystem              Size     Used  Mounted on${C.reset}`);
          out(`${padCell('nova-local', 24)} ${padCell('5 GB', 8)} ${padCell(formatBytes(localFiles.reduce((sum, item) => sum + new Blob([item.content || '']).size, 0)), 8)} ~`);
          for (const mount of Object.values(useGitHub.getState().mounts)) {
            const stats = buildRepoStats(mount);
            const size = mount.tree.reduce((sum, item) => sum + (item.size || 0), 0);
            out(`${padCell('github:' + mount.name, 24)} ${padCell(formatBytes(size), 8)} ${padCell(`${stats.files} files`, 8)} /mnt/github/${mount.id}`);
          }
          return true;
        }
        case 'history': {
          history.forEach((item, index) => out(`${C.gray}${String(index + 1).padStart(4)}${C.reset}  ${stripTerminalControls(item)}`));
          return true;
        }
        case 'about':
        case 'version':
          out(`${C.cyan}${C.bold}NOVA Desk 1.0.0${C.reset} · 浏览器里的桌面级工作台`);
          out('纯静态 · React + CodeMirror + xterm.js + GitHub REST API');
          return true;
        case 'exit':
          info('这是 NOVA 的图形桌面，不需要退出终端。点击窗口右上角关闭按钮即可。');
          return true;
        default:
          return fail(`未找到命令：${cmd}。输入 help 查看全部命令。`);
      }
    };

    const runLine = async (line: string): Promise<boolean> => {
      const segments = splitChain(line);
      let success = true;
      for (const segment of segments) {
        try {
          const ok = await runSingle(segment);
          if (!ok) { success = false; break; }
        } catch (error) {
          fail(error instanceof Error ? error.message : String(error));
          success = false;
          break;
        }
      }
      return success;
    };

    const submit = async () => {
      const line = input;
      input = '';
      if (line.trim()) {
        if (history[history.length - 1] !== line) history.push(line);
        history = history.slice(-TERM_HISTORY_LIMIT);
        historyIndex = history.length;
        draft = '';
        try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); } catch { /* ignore */ }
      }
      busy = true;
      await runLine(line);
      busy = false;
      writePrompt(true);
    };

    const eraseInputChars = (text: string) => {
      for (const ch of text) {
        const code = ch.codePointAt(0) || 0;
        const cells = code > 0x2e80 && code < 0xfe10 ? 2 : 1;
        for (let i = 0; i < cells; i += 1) term.write('\b \b');
      }
    };

    const complete = () => {
      const tokens = input.split(' ');
      const isFirst = tokens.length === 1;
      const prefix = isFirst ? tokens[0] : tokens[tokens.length - 1];
      let candidates: string[] = [];
      if (isFirst) {
        candidates = COMMANDS.filter((command) => command.startsWith(prefix));
      } else {
        const base = prefix.includes('/') ? prefix.slice(0, prefix.lastIndexOf('/') + 1) : '';
        const namePrefix = prefix.slice(base.lastIndexOf('/') + 1);
        const dir = resolvePath(cwdRef.current, base || '.');
        const { files, mounts } = fsSnapshot();
        const items = listDirectory(dir, files, mounts);
        candidates = items
          .filter((item) => item.name.startsWith(namePrefix))
          .map((item) => `${item.name}${item.kind === 'dir' ? '/' : ''}`);
      }
      if (!candidates.length) return;
      if (candidates.length === 1) {
        const completed = candidates[0];
        if (isFirst) {
          input = completed + ' ';
          term.write(completed + ' ');
        } else {
          const base = prefix.includes('/') ? prefix.slice(0, prefix.lastIndexOf('/') + 1) : '';
          const suffix = completed.endsWith('/') ? '' : ' ';
          const replacement = base + completed;
          input = input.slice(0, input.length - prefix.length) + replacement + suffix;
          redraw();
        }
      } else {
        out(`\n${candidates.join('    ')}`);
        redraw();
      }
    };

    const displayHistory = (index: number) => {
      input = index >= history.length ? draft : history[index];
      redraw();
    };

    const dataDisposable = term.onData((data) => {
      if (busy) return;
      if (data === '\x03') {
        term.write('^C');
        input = '';
        writePrompt(true);
        return;
      }
      if (data === '\x0c') {
        term.write('\x1b[2J\x1b[H');
        term.write(promptText());
        term.write(input);
        return;
      }
      if (data === '\r' || data === '\n') {
        term.write('\r\n');
        void submit();
        return;
      }
      if (data === '\x7f' || data === '\b') {
        if (!input) return;
        const last = Array.from(input).pop() || '';
        input = input.slice(0, -last.length);
        eraseInputChars(last);
        return;
      }
      if (data === '\t') {
        complete();
        return;
      }
      if (data === '\x1b[A') {
        if (historyIndex > 0) {
          if (historyIndex === history.length) draft = input;
          historyIndex -= 1;
          displayHistory(historyIndex);
        }
        return;
      }
      if (data === '\x1b[B') {
        if (historyIndex < history.length) {
          historyIndex += 1;
          displayHistory(historyIndex);
        }
        return;
      }
      if (data.startsWith('\x1b')) return;
      if (data.includes('\r') || data.includes('\n')) {
        const parts = data.split(/\r\n|\r|\n/);
        const first = stripTerminalControls(parts[0] || '').replace(/\t/g, '  ');
        if (first) {
          input += first;
          term.write(first);
        }
        void (async () => {
          await Promise.resolve();
          if (busy) return;
          term.write('\r\n');
          await submit();
          for (let i = 1; i < parts.length; i += 1) {
            const part = stripTerminalControls(parts[i] || '').replace(/\t/g, '  ');
            if (part) {
              input += part;
              term.write(part);
            }
            if (i < parts.length - 1) {
              term.write('\r\n');
              await submit();
            }
          }
        })();
        return;
      }
      const clean = stripTerminalControls(data).replace(/\t/g, '  ').replace(/[\r\n]/g, '');
      if (clean) {
        input += clean;
        term.write(clean);
      }
    });

    const banner = [
      `${C.cyan}${C.bold}  ███╗   ██╗ ██████╗ ██╗   ██╗ █████╗ ${C.reset}`,
      `${C.blue}${C.bold}  ████╗  ██║██╔═══██╗██║   ██║██╔══██╗${C.reset}`,
      `${C.magenta}${C.bold}  ██╔██╗ ██║██║   ██║██║   ██║███████║${C.reset}`,
      `${C.blue}${C.bold}  ██║╚██╗██║██║   ██║╚██╗ ██╔╝██╔══██║${C.reset}`,
      `${C.cyan}${C.bold}  ██║ ╚████║╚██████╔╝ ╚████╔╝ ██║  ██║${C.reset}`,
      `${C.gray}                         NOVA Desk · Terminal v1.0${C.reset}`,
      '',
      `  输入 ${C.yellow}help${C.reset} 查看命令，${C.yellow}Tab${C.reset} 补全路径，${C.yellow}↑ ↓${C.reset} 浏览历史。`,
      `  文件系统共用 · GitHub 挂载点位于 ${C.cyan}/mnt/github/${C.reset}`,
      '',
    ];
    for (const line of banner) out(line);
    writePrompt(false);

    const resizeObserver = new ResizeObserver(() => {
      requestAnimationFrame(safeFit);
    });
    resizeObserver.observe(host);

    return () => {
      dataDisposable.dispose();
      resizeObserver.disconnect();
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (termRef.current) termRef.current.options.theme = terminalTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (activeWindowId !== windowId) return;
    const timer = requestAnimationFrame(() => {
      try { fitRef.current?.fit(); } catch { /* ignore */ }
      termRef.current?.focus();
    });
    return () => cancelAnimationFrame(timer);
  }, [activeWindowId, windowId]);

  return (
    <div className="terminal-app" onClick={() => termRef.current?.focus()}>
      <div className="terminal-host" ref={hostRef} />
    </div>
  );
}
