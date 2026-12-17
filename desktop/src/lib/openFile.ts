import type { FileRef, MountedRepo } from '../types';
import { basename, dirname, mountPath, normalizePath, resolveLocation } from './path';
import { isImageFile, isTextFile, mimeForPath } from './fileTypes';
import { findFsEntry } from './fsView';
import { useOS } from '../store/os';
import { useLocalFS } from '../store/fs';
import { useEditor } from '../store/editor';
import { useGitHub } from '../store/github';

export function fileRefForPath(path: string, mounts?: Record<string, MountedRepo>): FileRef | null {
  const normalized = normalizePath(path);
  const location = resolveLocation(normalized);
  if (location.kind === 'local') return { provider: 'local', path: normalized };
  if (location.kind === 'github') {
    const activeMounts = mounts || useGitHub.getState().mounts;
    if (!activeMounts[location.repoId]) return null;
    if (!location.subpath) return null;
    return { provider: 'github', repoId: location.repoId, path: location.subpath };
  }
  return null;
}

export async function resolveImageSource(file: FileRef, path: string): Promise<string> {
  const mime = mimeForPath(path);
  if (file.provider === 'local') {
    const entry = useLocalFS.getState().files[file.path];
    if (!entry || entry.type !== 'file') throw new Error('图片不存在');
    const content = entry.content || '';
    if (/^data:/i.test(content) || /^https?:\/\//i.test(content)) return content;
    if (mime === 'image/svg+xml') return `data:${mime};charset=utf-8,${encodeURIComponent(content)}`;
    if (/^[A-Za-z0-9+/=\s]+$/.test(content) && content.length > 80) return `data:${mime};base64,${content.replace(/\s+/g, '')}`;
    return `data:${mime};base64,${btoa(unescape(encodeURIComponent(content)))}`;
  }
  const mount = useGitHub.getState().mounts[file.repoId];
  if (!mount) throw new Error('仓库未挂载');
  const staged = Object.prototype.hasOwnProperty.call(mount.changes, file.path) ? mount.changes[file.path] : undefined;
  if (typeof staged === 'string') {
    if (/^data:/i.test(staged) || /^https?:\/\//i.test(staged)) return staged;
    if (mime === 'image/svg+xml') return `data:${mime};charset=utf-8,${encodeURIComponent(staged)}`;
    return `data:${mime};base64,${staged}`;
  }
  const base64 = await useGitHub.getState().readBlobBase64(file.repoId, file.path);
  return `data:${mime};base64,${base64}`;
}

export async function openEditorFile(rawFile: FileRef): Promise<void> {
  const file: FileRef = rawFile.provider === 'local'
    ? { provider: 'local', path: normalizePath(rawFile.path) }
    : { provider: 'github', repoId: rawFile.repoId, path: rawFile.path.replace(/^\/+/, '') };
  useOS.getState().launchApp('editor');
  await useEditor.getState().openFile(file);
}

export async function openFile(rawFile: FileRef): Promise<void> {
  const path = rawFile.path;
  const name = basename(path);
  if (isImageFile(path)) {
    try {
      const src = await resolveImageSource(rawFile, path);
      useOS.getState().launchApp('image', { file: rawFile, name, src, mime: mimeForPath(path) });
    } catch (error) {
      useOS.getState().notify('无法打开图片', error instanceof Error ? error.message : String(error), 'error');
    }
    return;
  }
  if (isTextFile(path)) {
    await openEditorFile(rawFile);
    return;
  }
  useOS.getState().notify('暂不支持预览此类型', `${name} 不是文本或图片文件。`, 'warning');
}

export async function openPath(rawPath: string): Promise<void> {
  const path = normalizePath(rawPath);
  const fs = useLocalFS.getState();
  const gh = useGitHub.getState();
  const entry = findFsEntry(path, fs.files, gh.mounts);
  if (!entry) {
    useOS.getState().notify('找不到文件', path, 'warning');
    return;
  }
  if (entry.kind === 'dir') {
    useOS.getState().launchApp('files', { pendingPath: path, navToken: Date.now() });
    return;
  }
  const ref = fileRefForPath(path, gh.mounts);
  if (!ref) {
    useOS.getState().notify('仓库尚未挂载', '请先打开“文件”并挂载对应 GitHub 仓库。', 'warning');
    return;
  }
  await openFile(ref);
}

export function revealInFiles(file: FileRef): void {
  const path = file.provider === 'local' ? file.path : mountPath(file.repoId, file.path);
  useOS.getState().launchApp('files', { pendingPath: dirname(path), navToken: Date.now(), selectPath: path });
}

export function repoFileRef(repoId: string, subpath: string): FileRef {
  return { provider: 'github', repoId, path: subpath };
}
