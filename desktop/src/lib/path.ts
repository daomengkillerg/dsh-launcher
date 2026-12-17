import type { MountedRepo } from '../types';

export const HOME_DIR = '/home/nova';
export const GITHUB_MOUNT_ROOT = '/mnt/github';

export function normalizePath(input: string): string {
  const source = (input || '/').replace(/\\/g, '/');
  const rooted = source.startsWith('/') ? source : `/${source}`;
  const stack: string[] = [];
  for (const part of rooted.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      stack.pop();
      continue;
    }
    stack.push(part);
  }
  return `/${stack.join('/')}`;
}

export function joinPath(...parts: string[]): string {
  const joined = parts
    .filter((part) => part !== '')
    .map((part) => part.replace(/\\/g, '/').replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/');
  return normalizePath(joined);
}

export function resolvePath(cwd: string, target: string): string {
  const raw = (target || '').trim();
  if (!raw || raw === '~') return raw === '~' ? HOME_DIR : normalizePath(cwd);
  if (raw === '~' || raw.startsWith('~/')) {
    return normalizePath(`${HOME_DIR}/${raw.slice(2)}`);
  }
  if (raw.startsWith('/')) return normalizePath(raw);
  return normalizePath(`${cwd}/${raw}`);
}

export function dirname(path: string): string {
  const normalized = normalizePath(path);
  if (normalized === '/') return '/';
  const index = normalized.lastIndexOf('/');
  return index <= 0 ? '/' : normalized.slice(0, index);
}

export function basename(path: string): string {
  const normalized = normalizePath(path);
  if (normalized === '/') return '/';
  return normalized.slice(normalized.lastIndexOf('/') + 1);
}

export function extname(path: string): string {
  const name = basename(path).toLowerCase();
  const index = name.lastIndexOf('.');
  return index <= 0 ? '' : name.slice(index + 1);
}

export type PathLocation =
  | { kind: 'local'; path: string }
  | { kind: 'github-root'; path: string; owner?: string }
  | { kind: 'github'; path: string; repoId: string; owner: string; repo: string; subpath: string };

export function resolveLocation(path: string): PathLocation {
  const normalized = normalizePath(path);
  if (normalized !== GITHUB_MOUNT_ROOT && !normalized.startsWith(`${GITHUB_MOUNT_ROOT}/`)) {
    return { kind: 'local', path: normalized };
  }
  const rest = normalized.slice(GITHUB_MOUNT_ROOT.length).replace(/^\/+/, '');
  const parts = rest.split('/').filter(Boolean);
  if (parts.length < 2) {
    return { kind: 'github-root', path: normalized, owner: parts[0] };
  }
  const [owner, repo, ...sub] = parts;
  return {
    kind: 'github',
    path: normalized,
    repoId: `${owner}/${repo}`,
    owner,
    repo,
    subpath: sub.join('/'),
  };
}

export function mountPath(repoId: string, subpath = ''): string {
  const clean = subpath.replace(/^\/+/, '');
  return normalizePath(`${GITHUB_MOUNT_ROOT}/${repoId}${clean ? `/${clean}` : ''}`);
}

export function isWithin(parent: string, child: string): boolean {
  const p = normalizePath(parent);
  const c = normalizePath(child);
  return c === p || c.startsWith(`${p}/`) || p === '/';
}

/** Whether a repo is mounted is determined outside this pure helper in the UI. */
export function findMount(repoId: string, mounts: Record<string, MountedRepo>): MountedRepo | undefined {
  return mounts[repoId];
}
