import { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Search, Settings as SettingsIcon, X } from 'lucide-react';
import type { AppId } from '../types';
import { APP_META } from '../lib/appMeta';
import { basename, dirname, mountPath } from '../lib/path';
import { openPath } from '../lib/openFile';
import { useOS } from '../store/os';
import { useLocalFS } from '../store/fs';
import { useGitHub } from '../store/github';
import { AppIcon } from './AppIcon';
import { FileIcon } from './FileIcon';

const PINNED_APPS: AppId[] = ['welcome', 'files', 'browser', 'editor', 'terminal', 'dsh', 'calculator', 'settings'];

interface SearchItem {
  key: string;
  label: string;
  sublabel: string;
  kind: 'app' | 'local' | 'github';
  appId?: AppId;
  path?: string;
}

export function StartMenu() {
  const open = useOS((state) => state.startOpen);
  const setStartOpen = useOS((state) => state.setStartOpen);
  const launchApp = useOS((state) => state.launchApp);
  const lock = useOS((state) => state.lock);
  const settings = useOS((state) => state.settings);
  const localFiles = useLocalFS((state) => state.files);
  const mounts = useGitHub((state) => state.mounts);
  const auth = useGitHub((state) => state.auth);
  const [query, setQuery] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 50);
    const handlePointer = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (target.closest('.brand-button')) return;
      setStartOpen(false);
    };
    window.addEventListener('pointerdown', handlePointer, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', handlePointer, true);
    };
  }, [open, setStartOpen]);

  const recentLocal = useMemo(() => {
    return Object.entries(localFiles)
      .filter(([, entry]) => entry.type === 'file')
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
      .slice(0, 6)
      .map(([path, entry]) => ({ path, name: basename(path), updatedAt: entry.updatedAt }));
  }, [localFiles]);

  const results = useMemo<SearchItem[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const apps: SearchItem[] = PINNED_APPS
      .filter((appId) => APP_META[appId].title.toLowerCase().includes(q) || appId.includes(q))
      .map((appId) => ({ key: `app:${appId}`, label: APP_META[appId].title, sublabel: '应用程序', kind: 'app', appId }));
    const locals: SearchItem[] = Object.entries(localFiles)
      .filter(([path, entry]) => entry.type === 'file' && (basename(path).toLowerCase().includes(q) || path.toLowerCase().includes(q)))
      .slice(0, 5)
      .map(([path]) => ({ key: `local:${path}`, label: basename(path), sublabel: dirname(path), kind: 'local', path }));
    const repos: SearchItem[] = [];
    for (const mount of Object.values(mounts)) {
      for (const item of mount.tree) {
        if (item.type !== 'blob') continue;
        if (!item.path.toLowerCase().includes(q)) continue;
        repos.push({
          key: `github:${mount.id}:${item.path}`,
          label: basename(item.path),
          sublabel: `${mount.id}/${dirname(item.path).replace(/^\//, '')}`,
          kind: 'github',
          path: mountPath(mount.id, item.path),
        });
        if (repos.length >= 5) break;
      }
      if (repos.length >= 5) break;
    }
    return [...apps, ...locals, ...repos].slice(0, 12);
  }, [query, localFiles, mounts]);

  if (!open) return null;

  const activateResult = (item: SearchItem) => {
    setStartOpen(false);
    if (item.kind === 'app' && item.appId) launchApp(item.appId);
    else if (item.path) void openPath(item.path);
  };

  const initials = (settings.username || 'N').trim().slice(0, 1).toUpperCase();

  return (
    <div className="start-menu" ref={panelRef} role="dialog" aria-label="开始菜单">
      <div className="start-search">
        <Search size={16} />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && results[0]) activateResult(results[0]);
            if (event.key === 'Escape') setStartOpen(false);
          }}
          placeholder="搜索应用、文件和命令…"
          aria-label="搜索应用、文件和命令"
          spellCheck={false}
        />
        {query && (
          <button type="button" className="clear-input" onClick={() => setQuery('')} aria-label="清空搜索">
            <X size={14} />
          </button>
        )}
        <kbd>Ctrl Space</kbd>
      </div>

      {query.trim() ? (
        <div className="start-results">
          <div className="start-section-label">搜索结果 <span>{results.length}</span></div>
          {results.length === 0 ? (
            <div className="start-empty">
              <Search size={24} />
              <p>没有找到与 “{query.trim()}” 匹配的内容</p>
              <small>试试应用名称、文件名或路径的一部分</small>
            </div>
          ) : (
            results.map((item) => (
              <button key={item.key} type="button" className="start-result" onClick={() => activateResult(item)}>
                {item.kind === 'app' && item.appId ? (
                  <AppIcon appId={item.appId} size={32} />
                ) : (
                  <FileIcon name={item.label} size={19} />
                )}
                <span className="start-result__text">
                  <strong>{item.label}</strong>
                  <small>{item.sublabel}</small>
                </span>
                <span className="start-result__kind">
                  {item.kind === 'app' ? '应用' : item.kind === 'github' ? 'GitHub' : '本地文件'}
                </span>
              </button>
            ))
          )}
        </div>
      ) : (
        <>
          <div className="start-section-label">已固定 <span>{PINNED_APPS.length}</span></div>
          <div className="start-app-grid">
            {PINNED_APPS.map((appId) => (
              <button key={appId} type="button" className="start-app" onClick={() => launchApp(appId)}>
                <AppIcon appId={appId} size={42} />
                <span>{APP_META[appId].title.replace('NOVA 浏览器', '浏览器').replace('欢迎使用 NOVA', '欢迎')}</span>
              </button>
            ))}
          </div>
          <div className="start-section-label start-section-label--recent">最近文件 <span>{recentLocal.length}</span></div>
          <div className="start-recent">
            {recentLocal.map((file) => (
              <button
                key={file.path}
                type="button"
                className="start-recent-item"
                onClick={() => {
                  setStartOpen(false);
                  void openPath(file.path);
                }}
              >
                <FileIcon name={file.name} size={18} />
                <span className="start-recent-item__text">
                  <strong>{file.name}</strong>
                  <small>{dirname(file.path).replace('/home/nova', '~')}</small>
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      <footer className="start-footer">
        <div className="start-user">
          <span className="user-avatar">{initials}</span>
          <span>
            <strong>{settings.username}</strong>
            <small>{auth.connected ? `GitHub · @${auth.login}` : '本地工作区'}</small>
          </span>
        </div>
        <div className="start-footer__actions">
          <button
            type="button"
            className="icon-button"
            onClick={() => {
              setStartOpen(false);
              launchApp('settings');
            }}
            title="系统设置"
            aria-label="系统设置"
          >
            <SettingsIcon size={16} />
          </button>
          <button type="button" className="icon-button" onClick={lock} title="锁定桌面" aria-label="锁定桌面">
            <Lock size={16} />
          </button>
        </div>
      </footer>
    </div>
  );
}
