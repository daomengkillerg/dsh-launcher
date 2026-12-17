import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CloudDownload,
  Download,
  FilePlus2,
  Folder,
  FolderGit2,
  FolderPlus,
  GitCommitHorizontal,
  HardDrive,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  List,
  LoaderCircle,
  MoreHorizontal,
  PackageOpen,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { FileRef, FsEntry } from '../types';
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
} from '../lib/path';
import { categoryLabel, fileCategory, isImageFile, isTextFile } from '../lib/fileTypes';
import { joinRemote, listDirectory } from '../lib/fsView';
import { fileRefForPath, openEditorFile, openFile, resolveImageSource } from '../lib/openFile';
import { cn, downloadText, downloadUrl, formatBytes, formatRelativeTime, uid } from '../lib/utils';
import { useOS } from '../store/os';
import { useLocalFS } from '../store/fs';
import { useGitHub, buildRepoStats } from '../store/github';
import { useEditor } from '../store/editor';
import { Modal } from '../components/Modal';
import { FileIcon } from '../components/FileIcon';
import { GithubIcon as Github } from '../components/GithubIcon';
import { openPath } from '../lib/openFile';

const QUICK_LINKS = [
  { label: '主目录', path: HOME_DIR, icon: <Home size={16} /> },
  { label: '桌面', path: joinPath(HOME_DIR, 'Desktop'), icon: <LayoutGrid size={16} /> },
  { label: '文档', path: joinPath(HOME_DIR, 'Documents'), icon: <FilePlus2 size={16} /> },
  { label: '下载', path: joinPath(HOME_DIR, 'Downloads'), icon: <Download size={16} /> },
  { label: '图片', path: joinPath(HOME_DIR, 'Pictures'), icon: <ImageIcon size={16} /> },
  { label: '项目', path: joinPath(HOME_DIR, 'Projects'), icon: <PackageOpen size={16} /> },
];

interface Breadcrumb {
  label: string;
  path: string;
}

function buildBreadcrumbs(path: string): Breadcrumb[] {
  const normalized = normalizePath(path);
  if (normalized === GITHUB_MOUNT_ROOT || normalized.startsWith(`${GITHUB_MOUNT_ROOT}/`)) {
    const crumbs: Breadcrumb[] = [{ label: 'GitHub', path: GITHUB_MOUNT_ROOT }];
    const rest = normalized.slice(GITHUB_MOUNT_ROOT.length).split('/').filter(Boolean);
    let acc = GITHUB_MOUNT_ROOT;
    for (const part of rest) {
      acc = joinPath(acc, part);
      crumbs.push({ label: part, path: acc });
    }
    return crumbs;
  }
  if (normalized === HOME_DIR || normalized.startsWith(`${HOME_DIR}/`)) {
    const crumbs: Breadcrumb[] = [{ label: '主目录', path: HOME_DIR }];
    const rest = normalized.slice(HOME_DIR.length).split('/').filter(Boolean);
    let acc = HOME_DIR;
    for (const part of rest) {
      acc = joinPath(acc, part);
      crumbs.push({ label: part, path: acc });
    }
    return crumbs;
  }
  const crumbs: Breadcrumb[] = [{ label: '计算机', path: '/' }];
  const rest = normalized.split('/').filter(Boolean);
  let acc = '';
  for (const part of rest) {
    acc = `${acc}/${part}`;
    crumbs.push({ label: part, path: acc });
  }
  return crumbs;
}

function stagedLetter(value: 'added' | 'modified' | 'deleted' | 'pending' | undefined): string {
  if (value === 'added') return 'A';
  if (value === 'modified') return 'M';
  if (value === 'deleted') return 'D';
  if (value === 'pending') return 'P';
  return '';
}

function stagedLabel(value: 'added' | 'modified' | 'deleted' | 'pending' | undefined): string {
  if (value === 'added') return '新增';
  if (value === 'modified') return '已修改';
  if (value === 'deleted') return '待删除';
  if (value === 'pending') return '待推送';
  return '';
}

function parentDirectories(file: File): string {
  return file.webkitRelativePath ? dirname(`/${file.webkitRelativePath}`) : '/';
}

export default function FilesApp({ windowId }: { windowId: string }) {
  const winProps = useOS((state) => state.windows.find((item) => item.id === windowId)?.props);
  const setWindowTitle = useOS((state) => state.setWindowTitle);
  const updateWindowProps = useOS((state) => state.updateWindowProps);
  const notify = useOS((state) => state.notify);
  const auth = useGitHub((state) => state.auth);
  const mounts = useGitHub((state) => state.mounts);
  const mountRepo = useGitHub((state) => state.mountRepo);
  const refreshRepo = useGitHub((state) => state.refreshRepo);
  const switchBranch = useGitHub((state) => state.switchBranch);
  const unmountRepo = useGitHub((state) => state.unmountRepo);
  const stageFile = useGitHub((state) => state.stageFile);
  const stageDelete = useGitHub((state) => state.stageDelete);
  const discardChange = useGitHub((state) => state.discardChange);
  const commitChanges = useGitHub((state) => state.commitChanges);
  const localFiles = useLocalFS((state) => state.files);
  const writeLocalFile = useLocalFS((state) => state.writeFile);
  const mkdirLocal = useLocalFS((state) => state.mkdir);
  const removeLocal = useLocalFS((state) => state.remove);
  const syncStagedFlags = useEditor((state) => state.syncStagedFlags);

  const initialPath = typeof winProps?.pendingPath === 'string' ? normalizePath(winProps.pendingPath) : HOME_DIR;
  const [cwd, setCwd] = useState(initialPath);
  const [backStack, setBackStack] = useState<string[]>([]);
  const [forwardStack, setForwardStack] = useState<string[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(typeof winProps?.selectPath === 'string' ? winProps.selectPath : null);
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(() => (localStorage.getItem('nova.files.view') === 'grid' ? 'grid' : 'list'));
  const [rowMenu, setRowMenu] = useState<{ entry: FsEntry; x: number; y: number } | null>(null);
  const [mountOpen, setMountOpen] = useState(false);
  const [mountInput, setMountInput] = useState('');
  const [mountBranch, setMountBranch] = useState('');
  const [mountBusy, setMountBusy] = useState(false);
  const [mountError, setMountError] = useState('');
  const [createKind, setCreateKind] = useState<'file' | 'dir' | null>(null);
  const [createName, setCreateName] = useState('');
  const [createError, setCreateError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<FsEntry | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [commitRepoId, setCommitRepoId] = useState<string | null>(null);
  const [commitMessage, setCommitMessage] = useState('');
  const [commitBranch, setCommitBranch] = useState('');
  const [createCommitBranch, setCreateCommitBranch] = useState(false);
  const [commitBusy, setCommitBusy] = useState(false);
  const [commitError, setCommitError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const lastNavToken = useRef<unknown>(winProps?.navToken);
  const lastOpenMountToken = useRef<unknown>(undefined);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const navigate = useCallback((path: string, options: { record?: boolean; keepQuery?: boolean } = {}) => {
    const target = normalizePath(path);
    if (target !== cwd) {
      if (options.record !== false) {
        setBackStack((stack) => [...stack.slice(-30), cwd]);
        setForwardStack([]);
      }
      setCwd(target);
    }
    setSelectedPath(null);
    if (!options.keepQuery) setQuery('');
    setRowMenu(null);
  }, [cwd]);

  useEffect(() => {
    const token = winProps?.navToken;
    if (typeof winProps?.pendingPath === 'string' && token !== lastNavToken.current) {
      lastNavToken.current = token;
      navigate(winProps.pendingPath);
      if (typeof winProps.selectPath === 'string') setSelectedPath(winProps.selectPath);
    }
    if (winProps?.openMount) {
      const openToken = token ?? 'open';
      if (lastOpenMountToken.current !== openToken) {
        lastOpenMountToken.current = openToken;
        setMountOpen(true);
        updateWindowProps(windowId, { openMount: false });
      }
    }
  }, [winProps?.navToken, winProps?.pendingPath, winProps?.selectPath, winProps?.openMount, navigate, updateWindowProps, windowId]);

  useEffect(() => {
    const label = cwd === HOME_DIR ? '文件 — 主目录' : `${basename(cwd)} — 文件`;
    setWindowTitle(windowId, label);
  }, [cwd, setWindowTitle, windowId]);

  useEffect(() => {
    if (!rowMenu) return;
    const close = () => setRowMenu(null);
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('blur', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('blur', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [rowMenu]);

  const location = resolveLocation(cwd);
  const repoId = location.kind === 'github' ? location.repoId : null;
  const currentMount = repoId ? mounts[repoId] : undefined;
  const repoMissing = location.kind === 'github' && !currentMount;
  const isGithubRoot = location.kind === 'github-root';
  const isGithub = location.kind === 'github';
  const entries = useMemo(() => listDirectory(cwd, localFiles, mounts), [cwd, localFiles, mounts]);

  const displayEntries = useMemo<FsEntry[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    const direct = entries.filter((entry) => entry.name.toLowerCase().includes(q));
    if (direct.length > 0) return direct;
    if (currentMount) {
      const prefix = location.kind === 'github' ? location.subpath.replace(/^\/+|\/+$/g, '') : '';
      return currentMount.tree
        .filter((item) => item.type === 'blob' && (!prefix || item.path.startsWith(`${prefix}/`)) && item.path.toLowerCase().includes(q))
        .slice(0, 80)
        .map<FsEntry>((item) => ({
          name: basename(item.path),
          path: mountPath(currentMount.id, item.path),
          provider: 'github',
          kind: 'file',
          size: item.size,
          repoId: currentMount.id,
          staged: currentMount.changes[item.path] !== undefined ? (currentMount.changes[item.path] === null ? 'deleted' : 'modified') : undefined,
        }));
    }
    return Object.entries(localFiles)
      .filter(([path, entry]) => entry.type === 'file' && path.startsWith(`${cwd === '/' ? '' : cwd}/`) && path.toLowerCase().includes(q))
      .slice(0, 80)
      .map<FsEntry>(([path, entry]) => ({
        name: basename(path),
        path,
        provider: 'local' as const,
        kind: 'file' as const,
        size: new TextEncoder().encode(entry.content || '').length,
        modified: entry.updatedAt,
      }));
  }, [query, entries, currentMount, location, cwd, localFiles]);

  const crumbs = useMemo(() => buildBreadcrumbs(cwd), [cwd]);
  const stats = currentMount ? buildRepoStats(currentMount) : null;

  const goBack = () => {
    if (!backStack.length) return;
    const previous = backStack[backStack.length - 1];
    setBackStack(backStack.slice(0, -1));
    setForwardStack([cwd, ...forwardStack]);
    setCwd(previous);
    setSelectedPath(null);
    setQuery('');
  };
  const goForward = () => {
    if (!forwardStack.length) return;
    const next = forwardStack[0];
    setForwardStack(forwardStack.slice(1));
    setBackStack([...backStack, cwd]);
    setCwd(next);
    setSelectedPath(null);
    setQuery('');
  };

  const setView = (mode: 'list' | 'grid') => {
    setViewMode(mode);
    try { localStorage.setItem('nova.files.view', mode); } catch { /* ignore */ }
  };

  const openEntry = (entry: FsEntry) => {
    if (entry.kind === 'dir') {
      navigate(entry.path);
      return;
    }
    const ref = fileRefForPath(entry.path, mounts);
    if (!ref) {
      notify('仓库尚未挂载', '请先挂载对应 GitHub 仓库。', 'warning');
      return;
    }
    void openFile(ref);
  };

  const downloadEntry = async (entry: FsEntry) => {
    setRowMenu(null);
    if (entry.kind !== 'file') return;
    const ref = fileRefForPath(entry.path, mounts);
    if (!ref) return;
    try {
      if (isImageFile(entry.path) && !isTextFile(entry.path)) {
        const src = await resolveImageSource(ref, entry.path);
        downloadUrl(entry.name, src);
        return;
      }
      if (isImageFile(entry.path)) {
        const src = await resolveImageSource(ref, entry.path);
        downloadUrl(entry.name, src);
        return;
      }
      if (isTextFile(entry.path)) {
        let text = '';
        if (ref.provider === 'local') text = localFiles[ref.path]?.content || '';
        else text = await useGitHub.getState().readText(ref.repoId, ref.path);
        downloadText(entry.name, text);
        return;
      }
      notify('暂不支持下载此类型', `${entry.name} 不是文本或图片文件。`, 'warning');
    } catch (error) {
      notify('下载失败', error instanceof Error ? error.message : String(error), 'error');
    }
  };

  const openMountDialog = (prefill = '') => {
    setMountInput(prefill);
    setMountBranch('');
    setMountError('');
    setMountOpen(true);
  };

  const handleMount = async () => {
    if (!mountInput.trim() || mountBusy) return;
    setMountBusy(true);
    setMountError('');
    try {
      const mounted = await mountRepo(mountInput, mountBranch);
      setMountOpen(false);
      setMountInput('');
      setMountBranch('');
      navigate(mountPath(mounted.id));
    } catch (error) {
      setMountError(error instanceof Error ? error.message : String(error));
    } finally {
      setMountBusy(false);
    }
  };

  const refreshCurrent = async () => {
    if (!currentMount || refreshing) return;
    setRefreshing(true);
    try {
      await refreshRepo(currentMount.id);
    } catch (error) {
      notify('刷新失败', error instanceof Error ? error.message : String(error), 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const changeBranch = async (branch: string) => {
    if (!currentMount || branch === currentMount.branch) return;
    if (Object.keys(currentMount.changes).length || currentMount.pendingCommit) {
      if (!window.confirm('切换分支会清空未提交的暂存改动（待推送提交也会被丢弃）。确定切换吗？')) return;
    }
    try {
      await switchBranch(currentMount.id, branch);
      setSelectedPath(null);
      syncStagedFlags(currentMount.id);
    } catch (error) {
      notify('切换分支失败', error instanceof Error ? error.message : String(error), 'error');
    }
  };

  const openCreateDialog = (kind: 'file' | 'dir') => {
    if (isGithub && !currentMount) return;
    if (isGithubRoot) {
      notify('请先进入一个仓库', '空目录不会被 Git 跟踪，请进入具体仓库后再新建文件。', 'info');
      return;
    }
    if (kind === 'dir' && isGithub) {
      notify('Git 不跟踪空目录', '请直接新建文件，文件名中可以包含 / 来创建子目录。', 'info');
      return;
    }
    setCreateKind(kind);
    setCreateName(kind === 'dir' ? '新建文件夹' : '未命名.md');
    setCreateError('');
  };

  const createItem = () => {
    if (!createKind) return;
    const name = createName.trim();
    if (!name) {
      setCreateError('名称不能为空');
      return;
    }
    if (name.includes('/') || name.includes('\\') || name === '.' || name === '..') {
      setCreateError('名称中不能包含斜杠，也不能是 . 或 ..');
      return;
    }
    if (isGithub && currentMount && location.kind === 'github') {
      if (createKind === 'dir') {
        setCreateError('Git 仓库不支持直接提交空目录，请新建文件。');
        return;
      }
      const remotePath = joinRemote(currentMount.id, location.subpath, name);
      if (currentMount.tree.some((item) => item.path === remotePath)) {
        setCreateError('同名文件已存在');
        return;
      }
      if (Object.prototype.hasOwnProperty.call(currentMount.changes, remotePath)) {
        setCreateError('同名文件已存在');
        return;
      }
      stageFile(currentMount.id, remotePath, '');
      setCreateKind(null);
      notify('文件已创建并暂存', `${remotePath} · 提交后写入 GitHub`, 'success');
      void openEditorFile({ provider: 'github', repoId: currentMount.id, path: remotePath });
      return;
    }
    const target = joinPath(cwd, name);
    if (localFiles[target]) {
      setCreateError('同名文件或文件夹已存在');
      return;
    }
    if (createKind === 'dir') {
      mkdirLocal(target);
      setCreateKind(null);
      navigate(target);
    } else {
      writeLocalFile(target, '');
      setCreateKind(null);
      void openEditorFile({ provider: 'local', path: target });
    }
  };

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    if (isGithub || isGithubRoot || repoMissing) {
      notify('上传仅支持本地文件夹', 'GitHub 仓库请使用“新建文件”或通过 git 提交。', 'info');
      return;
    }
    setUploading(true);
    let done = 0;
    for (const file of files) {
      try {
        const relativeDir = parentDirectories(file);
        const targetDir = relativeDir === '/' ? cwd : joinPath(cwd, relativeDir);
        let target = joinPath(targetDir, file.name);
        const ext = extname(target);
        const stem = ext ? basename(target).slice(0, -(ext.length + 1)) : basename(target);
        let counter = 2;
        while (localFiles[target] || useLocalFS.getState().files[target]) {
          target = joinPath(targetDir, `${stem} (${counter})${ext ? `.${ext}` : ''}`);
          counter += 1;
        }
        let content = '';
        if (file.type.startsWith('image/') || !isTextFile(file.name)) {
          content = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(reader.error || new Error('读取失败'));
            reader.readAsDataURL(file);
          });
        } else {
          content = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(reader.error || new Error('读取失败'));
            reader.readAsText(file);
          });
        }
        writeLocalFile(target, content);
        done += 1;
      } catch (error) {
        notify('部分文件导入失败', `${file.name}：${error instanceof Error ? error.message : String(error)}`, 'error');
      }
    }
    setUploading(false);
    if (done > 0) notify('已导入到当前文件夹', `成功导入 ${done} 个文件。`, 'success');
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.isMount && deleteTarget.repoId) {
      const mount = mounts[deleteTarget.repoId];
      if (mount && Object.keys(mount.changes).length && !window.confirm('该仓库还有未提交的暂存改动，卸载会丢失它们。确定继续吗？')) return;
      unmountRepo(deleteTarget.repoId);
      setDeleteTarget(null);
      return;
    }
    if (deleteTarget.provider === 'local') {
      removeLocal(deleteTarget.path);
      if (cwd === deleteTarget.path || cwd.startsWith(`${deleteTarget.path}/`)) navigate(dirname(deleteTarget.path));
      setSelectedPath(null);
      setDeleteTarget(null);
      notify('已删除', `${deleteTarget.name} 已从本地工作区移除。`, 'success');
      return;
    }
    const loc = resolveLocation(deleteTarget.path);
    if (loc.kind !== 'github') return;
    try {
      stageDelete(loc.repoId, [loc.subpath]);
      if (cwd === deleteTarget.path || cwd.startsWith(`${deleteTarget.path}/`)) navigate(dirname(deleteTarget.path));
      setSelectedPath(null);
      setDeleteTarget(null);
      notify('已标记为删除', `提交到 ${loc.repoId} 后远端文件才会被删除。`, 'success');
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : String(error));
    }
  };

  const openCommitDialog = () => {
    if (!currentMount) return;
    setCommitRepoId(currentMount.id);
    setCommitMessage('');
    setCommitBranch(currentMount.branch);
    setCreateCommitBranch(false);
    setCommitError('');
  };

  const submitCommit = async () => {
    if (!commitRepoId || commitBusy) return;
    if (!commitMessage.trim()) {
      setCommitError('请填写提交说明。');
      return;
    }
    setCommitBusy(true);
    setCommitError('');
    try {
      const mount = useGitHub.getState().mounts[commitRepoId];
      const targetBranch = commitBranch.trim() || mount?.branch || 'main';
      const changingBranch = !!mount && targetBranch !== mount.branch;
      if (changingBranch && !createCommitBranch && mount?.branches.includes(targetBranch)) {
        // Existing branch is valid and will receive the commit directly.
      }
      await commitChanges(commitRepoId, commitMessage.trim(), {
        branch: targetBranch,
        createBranch: changingBranch ? createCommitBranch : false,
      });
      syncStagedFlags(commitRepoId);
      setCommitRepoId(null);
    } catch (error) {
      setCommitError(error instanceof Error ? error.message : String(error));
    } finally {
      setCommitBusy(false);
    }
  };

  const commitMount = commitRepoId ? mounts[commitRepoId] : undefined;
  const changedFiles = commitMount
    ? Object.entries(commitMount.changes).map(([path, content]) => {
        const isTracked = commitMount.tree.some((item) => item.type === 'blob' && item.path === path);
        return { path, status: content === null ? 'D' : isTracked ? 'M' : 'A', content };
      })
    : [];
  const mountTargetLabel = location.kind === 'github' && !currentMount ? location.repoId : localeRepoLabel(location);
  const hasStagedChange = (path: string) => {
    const loc = resolveLocation(path);
    if (loc.kind !== 'github') return false;
    const mount = mounts[loc.repoId];
    return !!mount && Object.prototype.hasOwnProperty.call(mount.changes, loc.subpath);
  };

  return (
    <div className="files-app">
      <aside className="files-sidebar">
        <div className="files-sidebar__brand">
          <span className="files-sidebar__brand-icon"><HardDrive size={16} /></span>
          <div><strong>文件</strong><small>NOVA 工作区</small></div>
        </div>
        <div className="files-sidebar__scroll">
          <div className="files-sidebar__label">快速访问</div>
          <nav className="files-sidebar__nav">
            {QUICK_LINKS.map((item) => (
              <button
                key={item.path}
                type="button"
                className={cn('files-sidebar__item', cwd === item.path && 'is-active')}
                onClick={() => navigate(item.path)}
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
          <div className="files-sidebar__label files-sidebar__label--mount">
            <span>GitHub 仓库</span>
            <span className="files-sidebar__count">{Object.keys(mounts).length}</span>
          </div>
          <div className="files-sidebar__repos">
            {Object.values(mounts).length === 0 ? (
              <p className="files-sidebar__empty">还没有挂载仓库。公开仓库无需登录即可挂载。</p>
            ) : (
              Object.values(mounts).map((mount) => {
                const repoStats = buildRepoStats(mount);
                const active = cwd === mountPath(mount.id) || cwd.startsWith(`${mountPath(mount.id)}/`) || (repoId === mount.id);
                return (
                  <button
                    key={mount.id}
                    type="button"
                    className={cn('files-sidebar__repo', active && 'is-active')}
                    onClick={() => navigate(mountPath(mount.id))}
                    title={`${mount.id} · ${mount.branch}`}
                  >
                    <span className="files-sidebar__repo-icon"><FolderGit2 size={16} /></span>
                    <span className="files-sidebar__repo-text">
                      <strong>{mount.name}</strong>
                      <small>{mount.owner} · {mount.branch}</small>
                    </span>
                    {(repoStats.changed > 0 || repoStats.pending > 0) && (
                      <span className="files-sidebar__repo-dot" title="有暂存改动" />
                    )}
                  </button>
                );
              })
            )}
            <button type="button" className="files-sidebar__add" onClick={() => openMountDialog()}>
              <Plus size={15} /> 挂载仓库
            </button>
          </div>
        </div>
        <div className="files-sidebar__foot">
          {auth.connected ? (
            <>
              <span className="gh-avatar gh-avatar--xs">{auth.avatarUrl ? <img src={auth.avatarUrl} alt="" referrerPolicy="no-referrer" /> : <Github size={13} />}</span>
              <span>已连接 <strong>@{auth.login}</strong></span>
            </>
          ) : (
            <>
              <Github size={14} />
              <button type="button" onClick={() => useOS.getState().setGithubModalOpen(true)}>连接 GitHub 解锁写入</button>
            </>
          )}
        </div>
      </aside>

      <section className="files-main">
        <div className="files-toolbar">
          <div className="files-toolbar__nav">
            <button type="button" className="tool-button" onClick={goBack} disabled={!backStack.length} title="后退" aria-label="后退"><ArrowLeft size={16} /></button>
            <button type="button" className="tool-button" onClick={goForward} disabled={!forwardStack.length} title="前进" aria-label="前进"><ArrowRight size={16} /></button>
            <button type="button" className="tool-button" onClick={() => navigate(HOME_DIR)} title="主目录" aria-label="主目录"><Home size={16} /></button>
          </div>
          <div className="files-breadcrumbs" aria-label="当前路径">
            {crumbs.map((crumb, index) => (
              <span key={crumb.path} className="files-crumb-wrap">
                {index > 0 && <ChevronRight size={13} className="files-crumb-sep" />}
                <button
                  type="button"
                  className={cn('files-crumb', index === crumbs.length - 1 && 'is-current')}
                  onClick={() => navigate(crumb.path)}
                >
                  {index === 0 && (crumb.label === '主目录' ? <Home size={13} /> : crumb.label === 'GitHub' ? <Github size={13} /> : <HardDrive size={13} />)}
                  {crumb.label}
                </button>
              </span>
            ))}
          </div>
          <div className="files-search">
            <Search size={14} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="筛选当前目录…"
              aria-label="筛选文件"
              spellCheck={false}
            />
            {query && <button type="button" onClick={() => setQuery('')} aria-label="清除筛选"><X size={13} /></button>}
          </div>
          <div className="files-toolbar__actions">
            <button type="button" className="btn btn--primary btn--sm files-mount-btn" onClick={() => openMountDialog(mountTargetLabel && repoMissing ? mountTargetLabel : '')}>
              <FolderGit2 size={14} /> 挂载仓库
            </button>
          </div>
        </div>

        <div className="files-commandbar">
          <div className="files-commandbar__left">
            <button type="button" className="files-command-btn" onClick={() => openCreateDialog('file')} disabled={(isGithub && !currentMount) || isGithubRoot}>
              <FilePlus2 size={15} /> 新建文件
            </button>
            <button type="button" className="files-command-btn" onClick={() => openCreateDialog('dir')} disabled={(isGithub && !currentMount) || isGithubRoot} title={isGithub ? 'Git 不跟踪空目录' : '新建文件夹'}>
              <FolderPlus size={15} /> 新建文件夹
            </button>
            <button type="button" className="files-command-btn" onClick={() => fileInputRef.current?.click()} disabled={isGithub || isGithubRoot || uploading || repoMissing}>
              {uploading ? <LoaderCircle size={15} className="is-spinning" /> : <Upload size={15} />} 上传
            </button>
            <input ref={fileInputRef} type="file" multiple hidden onChange={(event) => void handleUpload(event)} />
            {currentMount && (
              <button type="button" className="files-command-btn" onClick={() => void refreshCurrent()} disabled={refreshing}>
                <RefreshCw size={15} className={refreshing ? 'is-spinning' : ''} /> 刷新
              </button>
            )}
            {selectedPath && (
              <button type="button" className="files-command-btn files-command-btn--danger" onClick={() => setDeleteTarget(displayEntries.find((entry) => entry.path === selectedPath) || entries.find((entry) => entry.path === selectedPath) || null)}>
                <Trash2 size={15} /> 删除
              </button>
            )}
          </div>
          <div className="files-commandbar__right">
            <div className="view-switch" role="group" aria-label="视图方式">
              <button type="button" className={viewMode === 'list' ? 'is-active' : ''} onClick={() => setView('list')} title="列表视图" aria-label="列表视图"><List size={15} /></button>
              <button type="button" className={viewMode === 'grid' ? 'is-active' : ''} onClick={() => setView('grid')} title="网格视图" aria-label="网格视图"><LayoutGrid size={15} /></button>
            </div>
          </div>
        </div>

        {currentMount && stats && (
          <div className="repo-bar">
            <span className="repo-bar__badge"><Github size={14} /> {currentMount.private ? '私有仓库' : '公开仓库'}</span>
            <div className="repo-bar__branch">
              <span className="repo-bar__branch-icon"><GitCommitHorizontal size={14} /></span>
              <select
                value={currentMount.branch}
                onChange={(event) => void changeBranch(event.target.value)}
                aria-label="切换分支"
                title="切换分支"
              >
                {Array.from(new Set([currentMount.branch, ...currentMount.branches])).map((branch) => <option key={branch} value={branch}>{branch}</option>)}
              </select>
              <ChevronDown size={13} />
            </div>
            <span className="repo-bar__stat">{stats.files} 个文件</span>
            {stats.pending > 0 && <span className="repo-bar__stat repo-bar__stat--pending">{stats.pending} 项待推送</span>}
            {stats.changed > 0 ? (
              <>
                <span className="repo-bar__stat repo-bar__stat--changed">{stats.changed} 项暂存改动</span>
                <button type="button" className="repo-bar__discard" onClick={() => {
                  if (window.confirm(`确定丢弃 ${currentMount.id} 的全部 ${stats.changed} 项暂存改动吗？`)) {
                    discardChange(currentMount.id);
                    syncStagedFlags(currentMount.id);
                    notify('已丢弃暂存改动', '文件已恢复到上次读取到的版本。', 'info');
                  }
                }}>全部丢弃</button>
                <button type="button" className="btn btn--primary btn--sm repo-bar__commit" onClick={openCommitDialog}>
                  <GitCommitHorizontal size={14} /> 提交改动
                </button>
              </>
            ) : (
              <span className="repo-bar__stat repo-bar__stat--clean"><Check size={13} /> 工作区干净</span>
            )}
            {currentMount.treeTruncated && <span className="repo-bar__warn" title="GitHub 返回的递归树被截断，超大仓库可能只显示部分文件"><CircleAlert size={13} /> 文件树已截断</span>}
          </div>
        )}

        <div className="files-body">
          {repoMissing ? (
            <div className="files-empty-state files-empty-state--missing">
              <span className="files-empty-state__icon"><FolderGit2 size={34} /></span>
              <h3>仓库 {mountTargetLabel} 尚未挂载</h3>
              <p>它可能已被卸载，或者来自旧的工作区缓存。重新挂载后即可继续浏览。</p>
              <button type="button" className="btn btn--primary" onClick={() => openMountDialog(mountTargetLabel)}>
                <FolderGit2 size={15} /> 挂载 {mountTargetLabel}
              </button>
            </div>
          ) : displayEntries.length === 0 ? (
            <div className="files-empty-state">
              <span className="files-empty-state__icon">
                {query ? <Search size={32} /> : currentMount ? <FolderGit2 size={32} /> : <Folder size={32} />}
              </span>
              <h3>{query ? `没有找到包含 “${query.trim()}” 的项目` : isGithub && !currentMount ? '选择一个 GitHub 仓库' : '这个文件夹是空的'}</h3>
              <p>
                {query
                  ? '试试更短的关键词，或清空筛选查看当前目录。'
                  : isGithubRoot
                    ? '在左侧选择一个已挂载仓库，或挂载新的公开 / 私有仓库。'
                    : '新建一个文件，或者从电脑上传内容到这里。'}
              </p>
              <div className="files-empty-state__actions">
                {query ? (
                  <button type="button" className="btn btn--ghost" onClick={() => setQuery('')}>清空筛选</button>
                ) : isGithubRoot ? (
                  <button type="button" className="btn btn--primary" onClick={() => openMountDialog()}><FolderGit2 size={15} /> 挂载仓库</button>
                ) : (
                  <>
                    <button type="button" className="btn btn--primary" onClick={() => openCreateDialog('file')}><FilePlus2 size={15} /> 新建文件</button>
                    {!isGithub && <button type="button" className="btn btn--ghost" onClick={() => fileInputRef.current?.click()}><Upload size={15} /> 上传文件</button>}
                  </>
                )}
              </div>
            </div>
          ) : viewMode === 'list' ? (
            <div
              className="files-table"
              role="grid"
              tabIndex={-1}
              onKeyDown={(event) => {
                const selected = displayEntries.find((entry) => entry.path === selectedPath);
                if (!selected) return;
                if (event.key === 'Enter') {
                  event.preventDefault();
                  openEntry(selected);
                }
                if (event.key === 'Delete' || (event.key === 'Backspace' && (event.ctrlKey || event.metaKey))) {
                  event.preventDefault();
                  setDeleteTarget(selected);
                }
              }}
            >
              <div className="files-table__head">
                <span>名称</span><span>大小</span><span>修改时间 / 状态</span><span />
              </div>
              <div className="files-table__rows">
                {displayEntries.map((entry) => {
                  const selected = entry.path === selectedPath;
                  return (
                    <div
                      key={entry.path}
                      role="row"
                      className={cn('files-row', selected && 'is-selected')}
                      onClick={() => setSelectedPath(entry.path)}
                      onDoubleClick={() => openEntry(entry)}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        setSelectedPath(entry.path);
                        setRowMenu({ entry, x: Math.min(event.clientX, window.innerWidth - 190), y: Math.min(event.clientY, window.innerHeight - 200) });
                      }}
                    >
                      <span className="files-row__name">
                        <FileIcon name={entry.name} kind={entry.kind} open={entry.kind === 'dir' && cwd === entry.path} isMount={entry.isMount} size={20} />
                        <span className="files-row__name-text">
                          <strong>{entry.name}</strong>
                          <small>{entry.isMount ? 'GitHub 挂载点' : entry.kind === 'dir' ? '文件夹' : categoryLabel(fileCategory(entry.name))}</small>
                        </span>
                        {entry.staged && <span className={`stage-badge stage-badge--${entry.staged}`}>{stagedLetter(entry.staged)} {stagedLabel(entry.staged)}</span>}
                      </span>
                      <span className="files-row__size">{entry.kind === 'dir' ? '—' : formatBytes(entry.size)}</span>
                      <span className="files-row__meta">
                        {entry.provider === 'local'
                          ? (entry.modified ? formatRelativeTime(entry.modified) : '—')
                          : entry.staged
                            ? stagedLabel(entry.staged)
                            : entry.isMount ? '已挂载' : 'GitHub'}
                      </span>
                      <button
                        type="button"
                        className="row-more"
                        title="更多操作"
                        aria-label={`${entry.name} 的更多操作`}
                        onClick={(event) => {
                          event.stopPropagation();
                          const rect = event.currentTarget.getBoundingClientRect();
                          setRowMenu({ entry, x: Math.min(rect.right - 170, window.innerWidth - 190), y: Math.min(rect.bottom + 4, window.innerHeight - 210) });
                        }}
                      >
                        <MoreHorizontal size={16} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="files-grid">
              {displayEntries.map((entry) => (
                <button
                  key={entry.path}
                  type="button"
                  className={cn('files-card', entry.path === selectedPath && 'is-selected')}
                  onClick={() => setSelectedPath(entry.path)}
                  onDoubleClick={() => openEntry(entry)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setSelectedPath(entry.path);
                    setRowMenu({ entry, x: event.clientX, y: event.clientY });
                  }}
                >
                  <span className="files-card__more-wrap">
                    <span
                      className="row-more"
                      role="button"
                      tabIndex={0}
                      aria-label={`${entry.name} 的更多操作`}
                      onClick={(event) => {
                        event.stopPropagation();
                        const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
                        setRowMenu({ entry, x: Math.min(rect.right - 170, window.innerWidth - 190), y: Math.min(rect.bottom + 4, window.innerHeight - 210) });
                      }}
                    >
                      <MoreHorizontal size={16} />
                    </span>
                  </span>
                  <span className="files-card__art">
                    <FileIcon name={entry.name} kind={entry.kind} isMount={entry.isMount} size={42} />
                  </span>
                  <span className="files-card__name">{entry.name}</span>
                  <span className="files-card__meta">
                    {entry.isMount ? 'GitHub 仓库' : entry.kind === 'dir' ? '文件夹' : formatBytes(entry.size)}
                    {entry.staged ? ` · ${stagedLabel(entry.staged)}` : ''}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <footer className="files-statusbar">
          <span>{query ? `${displayEntries.length} 个匹配项` : `${displayEntries.length} 个项目`}</span>
          {selectedPath && <span>已选择：{basename(selectedPath)}</span>}
          <span className="files-statusbar__spacer" />
          {currentMount && (
            <>
              <span>{currentMount.owner}/{currentMount.name}</span>
              <span>·</span>
              <span>{currentMount.branch}</span>
            </>
          )}
          {!currentMount && <span>双击打开 · 右键更多操作</span>}
        </footer>
      </section>

      {rowMenu && (
        <div
          className="row-menu"
          style={{ left: rowMenu.x, top: rowMenu.y }}
          role="menu"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <button type="button" role="menuitem" onClick={() => { const entry = rowMenu.entry; setRowMenu(null); openEntry(entry); }}>
            {rowMenu.entry.kind === 'dir' ? <FolderGit2 size={15} /> : <Pencil size={15} />} 打开
          </button>
          {rowMenu.entry.kind === 'file' && (
            <button type="button" role="menuitem" onClick={() => void downloadEntry(rowMenu.entry)}>
              <Download size={15} /> 下载到本机
            </button>
          )}
          {rowMenu.entry.provider === 'github' && !rowMenu.entry.isMount && hasStagedChange(rowMenu.entry.path) && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const entry = rowMenu.entry;
                const loc = resolveLocation(entry.path);
                setRowMenu(null);
                if (loc.kind === 'github') {
                  discardChange(loc.repoId, loc.subpath);
                  syncStagedFlags(loc.repoId);
                  notify('已丢弃暂存改动', `${loc.subpath} 已还原。`, 'info');
                }
              }}
            >
              <RefreshCw size={15} /> 丢弃此项改动
            </button>
          )}
          <div className="row-menu__divider" />
          <button type="button" role="menuitem" className="row-menu__danger" onClick={() => { const entry = rowMenu.entry; setRowMenu(null); setDeleteTarget(entry); }}>
            <Trash2 size={15} /> {rowMenu.entry.isMount ? '卸载仓库' : '删除'}
          </button>
        </div>
      )}

      <Modal
        open={mountOpen}
        onClose={() => { if (!mountBusy) setMountOpen(false); }}
        title="挂载 GitHub 仓库"
        subtitle="将仓库映射为 /mnt/github/owner/repo 下的本地磁盘"
        icon={<FolderGit2 size={21} />}
        size="sm"
        footer={(
          <div className="modal-actions-row modal-actions-row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setMountOpen(false)} disabled={mountBusy}>取消</button>
            <button type="button" className="btn btn--primary" onClick={() => void handleMount()} disabled={mountBusy || !mountInput.trim()}>
              {mountBusy ? <LoaderCircle size={15} className="is-spinning" /> : <FolderGit2 size={15} />}
              {mountBusy ? '正在读取仓库…' : '挂载仓库'}
            </button>
          </div>
        )}
      >
        <div className="mount-form">
          <label className="field">
            <span>仓库地址或 owner/repo</span>
            <input
              value={mountInput}
              onChange={(event) => setMountInput(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') void handleMount(); }}
              placeholder="例如：daomengkillerg/dsh-launcher"
              spellCheck={false}
              autoFocus
            />
          </label>
          <label className="field">
            <span>分支 <em>留空使用默认分支</em></span>
            <input value={mountBranch} onChange={(event) => setMountBranch(event.target.value)} placeholder="main" spellCheck={false} />
          </label>
          <div className="mount-quick-row">
            <button type="button" onClick={() => { setMountInput('daomengkillerg/dsh-launcher'); setMountBranch(''); }}>本仓库：daomengkillerg/dsh-launcher</button>
          </div>
          {mountError && <div className="form-error" role="alert"><CircleAlert size={14} /> {mountError}</div>}
          <div className="notice-box">
            {auth.connected ? <Github size={16} /> : <CloudDownload size={16} />}
            <p>
              {auth.connected
                ? `已连接 @${auth.login}，可挂载有权限的公开或私有仓库。`
                : '当前为访客模式：公开仓库可直接挂载；私有仓库请先点击左下角连接 GitHub。'}
            </p>
          </div>
          <div className="mount-feature-list">
            <span><Check size={13} /> 分支切换</span>
            <span><Check size={13} /> 在线编辑</span>
            <span><Check size={13} /> 暂存后提交</span>
            <span><Check size={13} /> 支持私有仓库</span>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!createKind}
        onClose={() => setCreateKind(null)}
        title={createKind === 'dir' ? '新建文件夹' : '新建文件'}
        subtitle={isGithub ? '文件会立即进入暂存区，提交后写入 GitHub' : `创建位置：${cwd.replace(HOME_DIR, '~')}`}
        icon={createKind === 'dir' ? <FolderPlus size={20} /> : <FilePlus2 size={20} />}
        size="sm"
        footer={(
          <div className="modal-actions-row modal-actions-row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setCreateKind(null)}>取消</button>
            <button type="button" className="btn btn--primary" onClick={createItem}>{createKind === 'dir' ? '创建文件夹' : '创建并打开'}</button>
          </div>
        )}
      >
        <label className="field">
          <span>{createKind === 'dir' ? '文件夹名称' : '文件名（可包含扩展名）'}</span>
          <input
            value={createName}
            onChange={(event) => { setCreateName(event.target.value); setCreateError(''); }}
            onKeyDown={(event) => { if (event.key === 'Enter') createItem(); }}
            placeholder={createKind === 'dir' ? '新建文件夹' : 'example.md'}
            autoFocus
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
        {createError && <div className="form-error" role="alert"><CircleAlert size={14} /> {createError}</div>}
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => { setDeleteTarget(null); setDeleteError(''); }}
        title={deleteTarget?.isMount ? '卸载 GitHub 仓库' : deleteTarget?.provider === 'github' ? '标记为删除' : '删除本地项目'}
        subtitle={deleteTarget?.name}
        icon={<Trash2 size={20} />}
        size="sm"
        footer={(
          <div className="modal-actions-row modal-actions-row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setDeleteTarget(null)}>取消</button>
            <button type="button" className="btn btn--danger" onClick={confirmDelete}>
              {deleteTarget?.isMount ? '卸载仓库' : deleteTarget?.provider === 'github' ? '标记删除并暂存' : '确认删除'}
            </button>
          </div>
        )}
      >
        <p className="modal-copy">
          {deleteTarget?.isMount
            ? '卸载会从文件系统移除该挂载点并清除本地缓存，但不会删除 GitHub 上的任何内容。未提交的暂存改动会丢失。'
            : deleteTarget?.provider === 'github'
              ? '该文件会在本地立即隐藏，并向暂存区写入一条删除记录。只有执行“提交改动”后，GitHub 上的文件才会被删除。'
              : '该项目会从 NOVA 的本地虚拟文件系统中永久移除。此操作不会影响真实的电脑磁盘，但无法撤销。'}
        </p>
        {deleteError && <div className="form-error" role="alert"><CircleAlert size={14} /> {deleteError}</div>}
      </Modal>

      <Modal
        open={!!commitRepoId}
        onClose={() => { if (!commitBusy) setCommitRepoId(null); }}
        title="提交改动到 GitHub"
        subtitle={commitMount ? `${commitMount.owner}/${commitMount.name} · ${changedFiles.length} 项改动` : ''}
        icon={<GitCommitHorizontal size={21} />}
        size="md"
        footer={(
          <div className="modal-actions-row modal-actions-row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setCommitRepoId(null)} disabled={commitBusy}>取消</button>
            <button type="button" className="btn btn--primary" onClick={() => void submitCommit()} disabled={commitBusy || !commitMessage.trim()}>
              {commitBusy ? <LoaderCircle size={15} className="is-spinning" /> : <GitCommitHorizontal size={15} />}
              {commitBusy ? '正在写入 GitHub…' : '提交并推送'}
            </button>
          </div>
        )}
      >
        <div className="commit-form">
          <label className="field">
            <span>提交说明 <em>必填</em></span>
            <input
              value={commitMessage}
              onChange={(event) => { setCommitMessage(event.target.value); setCommitError(''); }}
              onKeyDown={(event) => { if (event.key === 'Enter' && commitMessage.trim()) void submitCommit(); }}
              placeholder="例如：docs: 更新项目说明"
              autoFocus
              spellCheck={false}
            />
          </label>
          <div className="commit-branch-row">
            <label className="field">
              <span>目标分支</span>
              <input value={commitBranch} onChange={(event) => { setCommitBranch(event.target.value); setCommitError(''); }} spellCheck={false} />
            </label>
            <label className={`check-field ${createCommitBranch ? 'is-checked' : ''}`}>
              <input type="checkbox" checked={createCommitBranch} onChange={(event) => setCreateCommitBranch(event.target.checked)} />
              <span><strong>分支不存在时创建</strong><small>新分支将从当前分支最新提交分出</small></span>
            </label>
          </div>
          <div className="commit-file-list">
            <div className="commit-file-list__head"><span>改动文件</span><span>{changedFiles.length} 项</span></div>
            <div className="commit-file-list__scroll">
              {changedFiles.map((file) => (
                <div key={file.path} className="commit-file-row">
                  <span className={`commit-status commit-status--${file.status}`}>{file.status}</span>
                  <span className="commit-file-row__path">{file.path}</span>
                  <span>{file.status === 'D' ? '删除' : file.status === 'A' ? '新增' : '修改'}</span>
                </div>
              ))}
            </div>
          </div>
          {commitError && <div className="form-error" role="alert"><CircleAlert size={14} /> {commitError}</div>}
          <div className="notice-box">
            <ShieldCheck size={16} />
            <p>提交会通过 GitHub Git Data API 直接创建 commit 并更新目标分支；分支保护规则可能导致提交被拒绝。</p>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function localeRepoLabel(location: ReturnType<typeof resolveLocation>): string {
  if (location.kind === 'github') return location.repoId;
  if (location.kind === 'github-root') return location.owner || '';
  return '';
}
