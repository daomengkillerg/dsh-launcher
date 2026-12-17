import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CommitResult } from '../lib/github';
import {
  clearGitHubToken,
  commitFiles,
  fetchBlobBase64,
  fetchBlobText,
  fetchBranches,
  fetchCurrentUser,
  fetchRepository,
  fetchTree,
  getGitHubToken,
  GitHubError,
  initGitHubToken,
  parseRepoInput,
  setGitHubToken,
} from '../lib/github';
import type { GitHubUser, MountedRepo, TreeEntry } from '../types';
import { useOS } from './os';

initGitHubToken();

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function ownerAndRepo(id: string): { owner: string; repo: string } {
  const parsed = parseRepoInput(id);
  return { owner: parsed.owner, repo: parsed.repo };
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export interface GitHubAuthState {
  token: string;
  login: string;
  name: string;
  avatarUrl: string;
  connected: boolean;
  loading: boolean;
  error?: string;
}

interface GitHubStore {
  auth: GitHubAuthState;
  mounts: Record<string, MountedRepo>;
  connect: (token: string) => Promise<GitHubUser>;
  disconnect: () => void;
  refreshAuth: () => Promise<void>;
  mountRepo: (input: string, branch?: string) => Promise<MountedRepo>;
  refreshRepo: (id: string, branch?: string) => Promise<void>;
  refreshBranches: (id: string) => Promise<void>;
  switchBranch: (id: string, branch: string) => Promise<void>;
  unmountRepo: (id: string) => void;
  stageFile: (id: string, path: string, content: string) => void;
  stageDelete: (id: string, paths: string[]) => void;
  discardChange: (id: string, path?: string) => void;
  prepareCommit: (id: string, message: string) => void;
  discardPendingCommit: (id: string) => void;
  pushPendingCommit: (id: string) => Promise<CommitResult>;
  commitChanges: (
    id: string,
    message: string,
    options?: { branch?: string; createBranch?: boolean },
  ) => Promise<CommitResult>;
  readText: (id: string, path: string) => Promise<string>;
  readBlobBase64: (id: string, path: string) => Promise<string>;
}

const EMPTY_AUTH: GitHubAuthState = {
  token: '',
  login: '',
  name: '',
  avatarUrl: '',
  connected: false,
  loading: false,
};

export const useGitHub = create<GitHubStore>()(
  persist(
    (set, get) => {
      const applyCommitSuccess = async (
        id: string,
        committedFiles: Record<string, string | null>,
        message: string,
        result: CommitResult,
        options: { clearPending?: boolean } = {},
      ): Promise<void> => {
        const mount = get().mounts[id];
        if (!mount) return;
        const remainingChanges = { ...mount.changes };
        for (const [path, content] of Object.entries(committedFiles)) {
          if (remainingChanges[path] === content) delete remainingChanges[path];
        }
        const fileCache = { ...mount.fileCache };
        for (const [path, content] of Object.entries(committedFiles)) {
          if (content === null) delete fileCache[path];
          else fileCache[path] = content;
        }
        const pendingCommit = options.clearPending ? undefined : mount.pendingCommit;
        set((state) => ({
          mounts: {
            ...state.mounts,
            [id]: {
              ...mount,
              branch: result.branch,
              branches: mount.branches.includes(result.branch)
                ? mount.branches
                : [...mount.branches, result.branch],
              changes: remainingChanges,
              fileCache,
              pendingCommit,
              refreshedAt: Date.now(),
            },
          },
        }));
        try {
          const [{ owner, repo }, branches] = await Promise.all([
            Promise.resolve(ownerAndRepo(id)),
            fetchBranches(mount.owner, mount.name).catch(() => []),
          ]);
          const { tree, truncated } = await fetchTree(owner, repo, result.branch);
          const latest = get().mounts[id];
          if (!latest) return;
          set((state) => ({
            mounts: {
              ...state.mounts,
              [id]: {
                ...latest,
                branch: result.branch,
                branches: branches.length ? branches.map((item) => item.name) : latest.branches,
                tree,
                treeTruncated: truncated,
                refreshedAt: Date.now(),
              },
            },
          }));
        } catch {
          // The commit is already on GitHub; keep local state and let the user refresh the tree manually.
        }
        useOS.getState().notify(
          options.clearPending ? '提交已推送到 GitHub' : '改动已提交到 GitHub',
          `${mount.owner}/${mount.name} · ${result.branch} · ${message.slice(0, 72)}`,
          'success',
        );
      };

      return {
        auth: { ...EMPTY_AUTH, token: getGitHubToken() },
        mounts: {},

        connect: async (inputToken) => {
          const token = inputToken.trim();
          if (!token) throw new Error('请输入 GitHub Token（Personal Access Token）');
          setGitHubToken(token);
          set((state) => ({ auth: { ...state.auth, token, loading: true, error: undefined } }));
          try {
            const user = await fetchCurrentUser();
            set({
              auth: {
                token,
                login: user.login,
                name: user.name || user.login,
                avatarUrl: user.avatar_url || '',
                connected: true,
                loading: false,
              },
            });
            useOS.getState().notify('GitHub 已连接', `欢迎，${user.name || user.login}。现在可以挂载私有仓库并提交改动。`, 'success');
            return user;
          } catch (error) {
            clearGitHubToken();
            const message = errorText(error);
            set({ auth: { ...EMPTY_AUTH, error: message } });
            throw new Error(message);
          }
        },

        disconnect: () => {
          clearGitHubToken();
          set({ auth: { ...EMPTY_AUTH } });
          useOS.getState().notify('已断开 GitHub', '会话令牌已从当前标签页清除。公开仓库仍可只读挂载。', 'info');
        },

        refreshAuth: async () => {
          const token = getGitHubToken();
          if (!token) {
            set({ auth: { ...EMPTY_AUTH } });
            return;
          }
          set((state) => ({ auth: { ...state.auth, token, loading: true, error: undefined } }));
          try {
            const user = await fetchCurrentUser();
            set({
              auth: {
                token,
                login: user.login,
                name: user.name || user.login,
                avatarUrl: user.avatar_url || '',
                connected: true,
                loading: false,
              },
            });
          } catch (error) {
            if (error instanceof GitHubError && error.status === 401) clearGitHubToken();
            set({
              auth: {
                ...EMPTY_AUTH,
                error: errorText(error),
              },
            });
          }
        },

        mountRepo: async (input, branchInput) => {
          const parsed = parseRepoInput(input);
          try {
            const info = await fetchRepository(parsed.owner, parsed.repo);
            const branch = (branchInput || '').trim() || info.default_branch;
            const [{ tree, truncated }, branches] = await Promise.all([
              fetchTree(parsed.owner, parsed.repo, branch),
              fetchBranches(parsed.owner, parsed.repo).catch(() => []),
            ]);
            const id = parsed.fullName;
            const existing = get().mounts[id];
            const sameBranch = existing?.branch === branch;
            const mounted: MountedRepo = {
              id,
              owner: parsed.owner,
              name: parsed.repo,
              defaultBranch: info.default_branch,
              branch,
              branches: branches.length
                ? branches.map((item) => item.name)
                : existing?.branches || [branch],
              private: info.private,
              description: info.description || undefined,
              stars: info.stargazers_count,
              htmlUrl: info.html_url,
              tree,
              treeTruncated: truncated,
              changes: sameBranch && existing ? existing.changes : {},
              virtualDirs: sameBranch && existing ? existing.virtualDirs : [],
              fileCache: sameBranch && existing ? existing.fileCache : {},
              pendingCommit: sameBranch && existing ? existing.pendingCommit : undefined,
              mountedAt: existing?.mountedAt || Date.now(),
              refreshedAt: Date.now(),
            };
            set((state) => ({ mounts: { ...state.mounts, [id]: mounted } }));
            useOS.getState().notify(
              existing ? '仓库已刷新' : '仓库已挂载',
              `${parsed.fullName} · ${branch} · ${tree.filter((item) => item.type === 'blob').length} 个文件`,
              'success',
            );
            return mounted;
          } catch (error) {
            if (error instanceof GitHubError && error.status === 404) {
              throw new Error('找不到该仓库，或它是私有仓库。请先连接有权限的 GitHub 账户，再重试挂载。');
            }
            throw error;
          }
        },

        refreshRepo: async (id, branchInput) => {
          const existing = get().mounts[id];
          if (!existing) throw new Error('该仓库尚未挂载');
          const branch = (branchInput || existing.branch || existing.defaultBranch).trim();
          try {
            const [{ tree, truncated }, branches] = await Promise.all([
              fetchTree(existing.owner, existing.name, branch),
              fetchBranches(existing.owner, existing.name).catch(() => []),
            ]);
            const sameBranch = branch === existing.branch;
            set((state) => ({
              mounts: {
                ...state.mounts,
                [id]: {
                  ...existing,
                  branch,
                  branches: branches.length ? branches.map((item) => item.name) : existing.branches,
                  tree,
                  treeTruncated: truncated,
                  changes: sameBranch ? existing.changes : {},
                  virtualDirs: sameBranch ? existing.virtualDirs : [],
                  fileCache: sameBranch ? existing.fileCache : {},
                  pendingCommit: sameBranch ? existing.pendingCommit : undefined,
                  refreshedAt: Date.now(),
                },
              },
            }));
            if (sameBranch) {
              useOS.getState().notify('仓库已刷新', `${existing.id} · ${branch}`, 'success');
            } else {
              useOS.getState().notify('已切换分支', `${existing.id} · ${branch}（未提交的暂存改动已清空）`, 'info');
            }
          } catch (error) {
            throw new Error(errorText(error));
          }
        },

        refreshBranches: async (id) => {
          const existing = get().mounts[id];
          if (!existing) return;
          const branches = await fetchBranches(existing.owner, existing.name);
          set((state) => ({
            mounts: {
              ...state.mounts,
              [id]: { ...existing, branches: branches.map((item) => item.name) },
            },
          }));
        },

        switchBranch: async (id, branch) => {
          await get().refreshRepo(id, branch);
        },

        unmountRepo: (id) => {
          const existing = get().mounts[id];
          if (!existing) return;
          set((state) => {
            const mounts = { ...state.mounts };
            delete mounts[id];
            return { mounts };
          });
          useOS.getState().notify('已卸载仓库', `${id} 已从文件系统移除，本地缓存随之清除。`, 'info');
        },

        stageFile: (id, path, content) => {
          const mount = get().mounts[id];
          if (!mount) throw new Error('仓库未挂载');
          const clean = path.replace(/^\/+/, '');
          set((state) => ({
            mounts: {
              ...state.mounts,
              [id]: { ...mount, changes: { ...mount.changes, [clean]: content } },
            },
          }));
        },

        stageDelete: (id, paths) => {
          const mount = get().mounts[id];
          if (!mount) return;
          const tracked = new Set(mount.tree.filter((item) => item.type === 'blob').map((item) => item.path));
          const changes = { ...mount.changes };
          for (const raw of paths) {
            const target = raw.replace(/^\/+/, '');
            if (!target) continue;
            for (const existing of tracked) {
              if (existing === target || existing.startsWith(`${target}/`)) changes[existing] = null;
            }
            for (const key of Object.keys(changes)) {
              if (key !== target && !key.startsWith(`${target}/`)) continue;
              if (!tracked.has(key)) delete changes[key];
            }
          }
          const virtualDirs = mount.virtualDirs.filter(
            (dir) => !paths.some((raw) => {
              const target = raw.replace(/^\/+/, '');
              return dir === target || dir.startsWith(`${target}/`);
            }),
          );
          set((state) => ({
            mounts: {
              ...state.mounts,
              [id]: { ...mount, changes, virtualDirs },
            },
          }));
        },

        discardChange: (id, path) => {
          const mount = get().mounts[id];
          if (!mount) return;
          if (path === undefined) {
            set((state) => ({ mounts: { ...state.mounts, [id]: { ...mount, changes: {} } } }));
            return;
          }
          const changes = { ...mount.changes };
          delete changes[path.replace(/^\/+/, '')];
          set((state) => ({ mounts: { ...state.mounts, [id]: { ...mount, changes } } }));
        },

        prepareCommit: (id, message) => {
          const mount = get().mounts[id];
          if (!mount) throw new Error('仓库未挂载');
          if (!message.trim()) throw new Error('提交说明不能为空');
          if (!Object.keys(mount.changes).length) throw new Error('没有待提交的改动');
          if (mount.pendingCommit) throw new Error('已有待推送提交，请先执行 git push 或丢弃它');
          set((state) => ({
            mounts: {
              ...state.mounts,
              [id]: {
                ...mount,
                pendingCommit: {
                  message: message.trim(),
                  files: { ...mount.changes },
                  branch: mount.branch,
                  createdAt: Date.now(),
                },
                changes: {},
              },
            },
          }));
        },

        discardPendingCommit: (id) => {
          const mount = get().mounts[id];
          if (!mount?.pendingCommit) return;
          const pending = mount.pendingCommit;
          set((state) => ({
            mounts: {
              ...state.mounts,
              [id]: {
                ...mount,
                changes: { ...pending.files, ...mount.changes },
                pendingCommit: undefined,
              },
            },
          }));
        },

        pushPendingCommit: async (id) => {
          const mount = get().mounts[id];
          if (!mount?.pendingCommit) throw new Error('没有待推送的提交，请先执行 git commit -m "说明"');
          const pending = mount.pendingCommit;
          const result = await commitFiles({
            owner: mount.owner,
            repo: mount.name,
            currentBranch: mount.branch,
            targetBranch: pending.branch,
            message: pending.message,
            files: pending.files,
          });
          await applyCommitSuccess(id, pending.files, pending.message, result, { clearPending: true });
          return result;
        },

        commitChanges: async (id, message, options = {}) => {
          const mount = get().mounts[id];
          if (!mount) throw new Error('仓库未挂载');
          if (!Object.keys(mount.changes).length) throw new Error('没有可提交的改动');
          const filesSnapshot = { ...mount.changes };
          const targetBranch = (options.branch || mount.branch).trim();
          try {
            const result = await commitFiles({
              owner: mount.owner,
              repo: mount.name,
              currentBranch: mount.branch,
              targetBranch,
              createBranch: options.createBranch,
              message,
              files: filesSnapshot,
            });
            await applyCommitSuccess(id, filesSnapshot, message, result);
            return result;
          } catch (error) {
            if (error instanceof GitHubError && error.status === 409) {
              throw new Error('远端分支刚刚有新提交，请刷新仓库后重试。');
            }
            if (error instanceof GitHubError && (error.status === 403 || error.status === 404)) {
              throw new Error(`${error.message}（请确认 Token 对 ${mount.owner}/${mount.name} 具有 Contents 读写权限）`);
            }
            throw error;
          }
        },

        readText: async (id, rawPath) => {
          const mount = get().mounts[id];
          if (!mount) throw new Error('仓库未挂载');
          const path = rawPath.replace(/^\/+/, '');
          if (Object.prototype.hasOwnProperty.call(mount.changes, path)) {
            const staged = mount.changes[path];
            if (staged === null) throw new Error('该文件已被标记为删除');
            return staged;
          }
          if (Object.prototype.hasOwnProperty.call(mount.fileCache, path)) return mount.fileCache[path];
          const entry = mount.tree.find((item) => item.type === 'blob' && item.path === path);
          if (!entry) throw new Error(`文件不存在：${path}`);
          const text = await fetchBlobText(mount.owner, mount.name, entry.sha);
          const latest = get().mounts[id];
          if (latest && latest.tree === mount.tree) {
            set((state) => ({
              mounts: {
                ...state.mounts,
                [id]: { ...latest, fileCache: { ...latest.fileCache, [path]: text } },
              },
            }));
          }
          return text;
        },

        readBlobBase64: async (id, rawPath) => {
          const mount = get().mounts[id];
          if (!mount) throw new Error('仓库未挂载');
          const path = rawPath.replace(/^\/+/, '');
          if (Object.prototype.hasOwnProperty.call(mount.changes, path)) {
            const staged = mount.changes[path];
            if (staged === null) throw new Error('该文件已被标记为删除');
            return encodeBase64Utf8(staged);
          }
          const entry = mount.tree.find((item) => item.type === 'blob' && item.path === path);
          if (!entry) throw new Error(`文件不存在：${path}`);
          return fetchBlobBase64(mount.owner, mount.name, entry.sha);
        },
      };
    },
    {
      name: 'nova-github-mounts-v1',
      version: 1,
      partialize: (state) => ({ mounts: state.mounts }),
    },
  ),
);

export function buildRepoStats(mount: MountedRepo): { files: number; changed: number; pending: number; dirs: number } {
  const blobs = mount.tree.filter((item) => item.type === 'blob');
  return {
    files: blobs.length,
    changed: Object.keys(mount.changes).length,
    pending: mount.pendingCommit ? Object.keys(mount.pendingCommit.files).length : 0,
    dirs: mount.tree.filter((item) => item.type === 'tree').length,
  };
}

export function fileSha(mount: MountedRepo, path: string): TreeEntry | undefined {
  return mount.tree.find((item) => item.type === 'blob' && item.path === path);
}
