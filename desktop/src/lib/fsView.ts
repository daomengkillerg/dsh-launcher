import type { FsEntry, LocalFileEntry, MountedRepo } from '../types';
import { listLocalEntries } from '../store/fs';
import { basename, dirname, GITHUB_MOUNT_ROOT, joinPath, mountPath, normalizePath, resolveLocation } from './path';

function sortEntries(entries: FsEntry[]): FsEntry[] {
  return entries.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'dir' ? -1 : 1;
    return a.name.localeCompare(b.name, 'zh-CN', { numeric: true, sensitivity: 'base' });
  });
}

export function listDirectory(
  rawDir: string,
  localFiles: Record<string, LocalFileEntry>,
  mounts: Record<string, MountedRepo>,
): FsEntry[] {
  const dir = normalizePath(rawDir);
  const location = resolveLocation(dir);
  if (location.kind === 'local') {
    if (dir === '/mnt') {
      return [{ name: 'github', path: GITHUB_MOUNT_ROOT, provider: 'local', kind: 'dir' }];
    }
    const local = listLocalEntries(localFiles, dir);
    if (dir === '/' && !local.some((entry) => entry.name === 'mnt')) {
      local.push({ name: 'mnt', path: '/mnt', provider: 'local', kind: 'dir' });
      return sortEntries(local);
    }
    return local;
  }
  const entries: FsEntry[] = [];
  if (location.kind === 'github-root') {
    const rest = dir.slice(GITHUB_MOUNT_ROOT.length).replace(/^\/+/, '');
    if (!rest) {
      for (const mount of Object.values(mounts)) entries.push({ name: mount.name, path: mountPath(mount.id), provider: 'github', kind: 'dir', isMount: true, repoId: mount.id });
      return sortEntries(entries);
    }
    for (const mount of Object.values(mounts)) {
      if (mount.owner === rest) entries.push({ name: mount.name, path: mountPath(mount.id), provider: 'github', kind: 'dir', isMount: true, repoId: mount.id });
    }
    return sortEntries(entries);
  }

  const mount = mounts[location.repoId];
  if (!mount) {
    return [];
  }
  const base = location.subpath.replace(/^\/+|\/+$/g, '');
  const prefix = base ? `${base}/` : '';
  const children = new Map<string, FsEntry>();
  const trackedFiles = new Set<string>();

  for (const item of mount.tree) {
    if (prefix && !item.path.startsWith(prefix)) continue;
    if (!prefix && !item.path) continue;
    const relative = item.path.slice(prefix.length);
    if (!relative) continue;
    const segments = relative.split('/');
    const head = segments[0];
    const childSub = `${prefix}${head}`;
    const childPath = mountPath(mount.id, childSub);
    if (segments.length > 1 || item.type === 'tree') {
      if (!children.has(head)) children.set(head, { name: head, path: childPath, provider: 'github', kind: 'dir', repoId: mount.id });
    } else {
      trackedFiles.add(item.path);
      children.set(head, {
        name: head,
        path: childPath,
        provider: 'github',
        kind: 'file',
        size: item.size,
        repoId: mount.id,
      });
    }
  }

  const overlay = (files: Record<string, string | null>, mode: 'pending' | 'changes') => {
    for (const [path, content] of Object.entries(files)) {
      if (prefix && !path.startsWith(prefix)) continue;
      const relative = path.slice(prefix.length);
      if (!relative) continue;
      const segments = relative.split('/');
      const head = segments[0];
      const childSub = `${prefix}${head}`;
      const childPath = mountPath(mount.id, childSub);
      if (segments.length > 1) {
        if (!children.has(head)) children.set(head, { name: head, path: childPath, provider: 'github', kind: 'dir', repoId: mount.id });
        continue;
      }
      if (content === null) {
        children.delete(head);
        continue;
      }
      const isTracked = trackedFiles.has(path);
      children.set(head, {
        name: head,
        path: childPath,
        provider: 'github',
        kind: 'file',
        size: new TextEncoder().encode(content).length,
        repoId: mount.id,
        staged: mode === 'pending' ? 'pending' : isTracked ? 'modified' : 'added',
      });
    }
  };
  if (mount.pendingCommit) overlay(mount.pendingCommit.files, 'pending');
  overlay(mount.changes, 'changes');

  for (const virtualDir of mount.virtualDirs) {
    if (prefix && !virtualDir.startsWith(prefix)) continue;
    if (virtualDir === base) continue;
    const relative = virtualDir.slice(prefix.length);
    if (!relative) continue;
    const head = relative.split('/')[0];
    if (!children.has(head)) {
      children.set(head, { name: head, path: mountPath(mount.id, `${prefix}${head}`), provider: 'github', kind: 'dir', repoId: mount.id });
    }
  }
  return sortEntries(Array.from(children.values()));
}

export function findFsEntry(
  rawPath: string,
  localFiles: Record<string, LocalFileEntry>,
  mounts: Record<string, MountedRepo>,
): FsEntry | undefined {
  const path = normalizePath(rawPath);
  if (path === '/') return { name: '/', path: '/', provider: 'local', kind: 'dir' };
  if (path === '/mnt') return { name: 'mnt', path: '/mnt', provider: 'local', kind: 'dir' };
  if (path === GITHUB_MOUNT_ROOT) return { name: 'github', path: GITHUB_MOUNT_ROOT, provider: 'github', kind: 'dir' };
  const parent = dirname(path);
  return listDirectory(parent, localFiles, mounts).find((entry) => entry.path === path);
}

export function directChildDirs(
  rawDir: string,
  localFiles: Record<string, LocalFileEntry>,
  mounts: Record<string, MountedRepo>,
): string[] {
  return listDirectory(rawDir, localFiles, mounts)
    .filter((entry) => entry.kind === 'dir')
    .map((entry) => entry.path);
}

export function homeRelativePath(dir: string): string {
  const path = normalizePath(dir);
  if (path === '/home/nova') return '~';
  if (path.startsWith('/home/nova/')) return `~/${path.slice('/home/nova/'.length)}`;
  return path;
}

export function joinRemote(repoId: string, subpath: string, name: string): string {
  return `${subpath ? `${subpath}/` : ''}${name}`;
}

export function fsEntryDisplayName(entry: FsEntry): string {
  if (entry.isMount && entry.repoId) return entry.repoId;
  return basename(entry.path) || entry.name || joinPath('');
}
