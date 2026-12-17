export type AppId =
  | 'welcome'
  | 'files'
  | 'browser'
  | 'editor'
  | 'terminal'
  | 'settings'
  | 'dsh'
  | 'calculator'
  | 'image';

export type AccentId = 'mint' | 'violet' | 'sky' | 'coral' | 'amber';
export type WallpaperId = 'aurora' | 'dune' | 'ocean' | 'graphite' | 'dawn';
export type ThemeMode = 'dark' | 'light';

export interface Settings {
  theme: ThemeMode;
  wallpaper: WallpaperId;
  accent: AccentId;
  performanceMode: boolean;
  reduceMotion: boolean;
  username: string;
  showSeconds: boolean;
  twentyFourHour: boolean;
}

export interface WindowState {
  id: string;
  appId: AppId;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minimized: boolean;
  maximized: boolean;
  z: number;
  props?: Record<string, unknown>;
}

export type NotificationTone = 'info' | 'success' | 'warning' | 'error';

export interface NotificationItem {
  id: string;
  title: string;
  body?: string;
  tone: NotificationTone;
  createdAt: number;
  actionLabel?: string;
  action?: () => void;
}

export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type FileRef =
  | { provider: 'local'; path: string }
  | { provider: 'github'; repoId: string; path: string };

export interface LocalFileEntry {
  type: 'file' | 'dir';
  content?: string;
  updatedAt: number;
}

export interface TreeEntry {
  path: string;
  type: 'blob' | 'tree';
  sha: string;
  size?: number;
}

export interface PendingCommit {
  message: string;
  files: Record<string, string | null>;
  branch: string;
  createdAt: number;
}

export interface MountedRepo {
  id: string;
  owner: string;
  name: string;
  defaultBranch: string;
  branch: string;
  branches: string[];
  private: boolean;
  description?: string;
  stars?: number;
  htmlUrl?: string;
  tree: TreeEntry[];
  treeTruncated?: boolean;
  changes: Record<string, string | null>;
  virtualDirs: string[];
  fileCache: Record<string, string>;
  pendingCommit?: PendingCommit;
  mountedAt: number;
  refreshedAt: number;
}

export interface EditorTab {
  id: string;
  file: FileRef;
  name: string;
  content: string;
  baseline: string;
  loading: boolean;
  error?: string;
  staged?: boolean;
  savedAt?: number;
}

export interface FsEntry {
  name: string;
  path: string;
  provider: 'local' | 'github';
  kind: 'file' | 'dir';
  size?: number;
  modified?: number;
  repoId?: string;
  staged?: 'added' | 'modified' | 'deleted' | 'pending';
  isMount?: boolean;
}

export interface GitHubUser {
  login: string;
  name?: string | null;
  avatar_url?: string;
  html_url?: string;
  public_repos?: number;
}

export interface GitHubRepoInfo {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  default_branch: string;
  description?: string | null;
  stargazers_count?: number;
  html_url?: string;
  pushed_at?: string;
  permissions?: { admin?: boolean; push?: boolean; pull?: boolean };
}

export interface BrowserConfig {
  searchEngine: 'baidu' | 'bing' | 'google' | 'duckduckgo';
  proxyTemplate: string;
}

export type BrowserTabMode = 'direct' | 'reader';

export interface ReaderResult {
  html: string;
  title: string;
  text: string;
  via: string;
  url: string;
}
