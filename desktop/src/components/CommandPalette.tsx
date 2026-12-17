import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  FolderGit2,
  FolderOpen,
  Globe2,
  Keyboard,
  Lock,
  MonitorDown,
  Moon,
  Palette,
  Search,
  SquareTerminal,
} from 'lucide-react';
import type { AppId } from '../types';
import { APP_META } from '../lib/appMeta';
import { basename, dirname, mountPath } from '../lib/path';
import { openPath } from '../lib/openFile';
import { useOS } from '../store/os';
import { useLocalFS } from '../store/fs';
import { useGitHub } from '../store/github';
import { AppIcon } from './AppIcon';
import { FileIcon } from './FileIcon';
import { WALLPAPERS } from './Wallpaper';
import { preloadApp } from '../apps/registry';

const PALETTE_APPS: AppId[] = ['welcome', 'files', 'browser', 'editor', 'terminal', 'dsh', 'calculator', 'settings'];

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  hint: string;
  icon: ReactNode;
  keywords?: string;
  appId?: AppId;
  run: () => void;
}

export function CommandPalette() {
  const open = useOS((state) => state.paletteOpen);
  const setPaletteOpen = useOS((state) => state.setPaletteOpen);
  const launchApp = useOS((state) => state.launchApp);
  const settings = useOS((state) => state.settings);
  const setSettings = useOS((state) => state.setSettings);
  const setWallpaper = useOS((state) => state.setWallpaper);
  const lock = useOS((state) => state.lock);
  const minimizeAll = useOS((state) => state.minimizeAll);
  const localFiles = useLocalFS((state) => state.files);
  const mounts = useGitHub((state) => state.mounts);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
      return;
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 30);
    return () => clearTimeout(timer);
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const appItems: PaletteItem[] = PALETTE_APPS.map((appId) => ({
      id: `app:${appId}`,
      group: '应用',
      label: APP_META[appId].title,
      hint: '打开应用',
      keywords: appId,
      appId,
      icon: <AppIcon appId={appId} size={30} />,
      run: () => launchApp(appId),
    }));

    const localItems: PaletteItem[] = Object.entries(localFiles)
      .filter(([, entry]) => entry.type === 'file')
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
      .slice(0, 30)
      .map(([path]) => ({
        id: `local:${path}`,
        group: '文件',
        label: basename(path),
        hint: dirname(path).replace('/home/nova', '~'),
        keywords: path,
        icon: <FileIcon name={path} size={19} />,
        run: () => void openPath(path),
      }));

    const repoItems: PaletteItem[] = [];
    for (const mount of Object.values(mounts)) {
      for (const item of mount.tree) {
        if (item.type !== 'blob') continue;
        repoItems.push({
          id: `github:${mount.id}:${item.path}`,
          group: 'GitHub 文件',
          label: basename(item.path),
          hint: `${mount.id}/${item.path}`,
          keywords: `${mount.id} ${item.path}`,
          icon: <FileIcon name={item.path} size={19} />,
          run: () => void openPath(mountPath(mount.id, item.path)),
        });
        if (repoItems.length >= 60) break;
      }
      if (repoItems.length >= 60) break;
    }

    const nextWallpaper = WALLPAPERS[(WALLPAPERS.findIndex((item) => item.id === settings.wallpaper) + 1) % WALLPAPERS.length];
    const actionItems: PaletteItem[] = [
      {
        id: 'action:mount',
        group: '操作',
        label: '挂载 GitHub 仓库',
        hint: '文件',
        keywords: 'github mount repo 克隆',
        icon: <span className="palette-action-icon"><FolderGit2 size={17} /></span>,
        run: () => launchApp('files', { openMount: true, navToken: Date.now() }),
      },
      {
        id: 'action:terminal',
        group: '操作',
        label: '打开终端',
        hint: 'Ctrl + Alt + T',
        keywords: 'terminal shell cmd',
        icon: <span className="palette-action-icon"><SquareTerminal size={17} /></span>,
        run: () => launchApp('terminal'),
      },
      {
        id: 'action:theme',
        group: '操作',
        label: settings.theme === 'dark' ? '切换到浅色外观' : '切换到深色外观',
        hint: '外观',
        keywords: 'theme dark light 主题 浅色 深色',
        icon: <span className="palette-action-icon"><Moon size={17} /></span>,
        run: () => setSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' }),
      },
      {
        id: 'action:wallpaper',
        group: '操作',
        label: `切换壁纸：${nextWallpaper.name}`,
        hint: '个性化',
        keywords: 'wallpaper 壁纸 背景',
        icon: <span className="palette-action-icon"><Palette size={17} /></span>,
        run: () => setWallpaper(nextWallpaper.id),
      },
      {
        id: 'action:desktop',
        group: '操作',
        label: '显示桌面',
        hint: '最小化所有窗口',
        keywords: 'desktop minimize 桌面',
        icon: <span className="palette-action-icon"><MonitorDown size={17} /></span>,
        run: () => minimizeAll(),
      },
      {
        id: 'action:lock',
        group: '操作',
        label: '锁定桌面',
        hint: '离开工作区',
        keywords: 'lock 锁屏',
        icon: <span className="palette-action-icon"><Lock size={17} /></span>,
        run: () => lock(),
      },
    ];
    return [...appItems, ...actionItems, ...localItems, ...repoItems];
  }, [launchApp, localFiles, mounts, setSettings, setWallpaper, settings.theme, settings.wallpaper, lock, minimizeAll]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return items.filter((item) => item.group === '应用' || item.group === '操作').slice(0, 14);
    }
    const terms = q.split(/\s+/).filter(Boolean);
    return items
      .filter((item) => {
        const haystack = `${item.label} ${item.hint} ${item.keywords || ''} ${item.group}`.toLowerCase();
        return terms.every((term) => haystack.includes(term));
      })
      .slice(0, 18);
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    const active = filtered[activeIndex];
    if (active?.appId) preloadApp(active.appId);
  }, [filtered, activeIndex]);

  useEffect(() => {
    if (!open) return;
    const active = listRef.current?.querySelector<HTMLElement>('.palette-item.is-active');
    active?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  if (!open) return null;

  const execute = (item: PaletteItem | undefined) => {
    if (!item) return;
    setPaletteOpen(false);
    item.run();
  };

  let lastGroup = '';

  return (
    <div
      className="palette-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setPaletteOpen(false);
      }}
    >
      <section className="palette" role="dialog" aria-label="全局搜索">
        <div className="palette-input-row">
          <Search size={18} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActiveIndex((index) => Math.min(filtered.length - 1, index + 1));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActiveIndex((index) => Math.max(0, index - 1));
              } else if (event.key === 'Enter') {
                event.preventDefault();
                execute(filtered[activeIndex]);
              } else if (event.key === 'Escape') {
                setPaletteOpen(false);
              }
            }}
            placeholder="搜索应用、文件或执行一个操作…"
            aria-label="全局搜索"
            spellCheck={false}
          />
          <kbd>Esc</kbd>
        </div>
        <div className="palette-results" ref={listRef}>
          {filtered.length === 0 ? (
            <div className="palette-empty">
              <Search size={26} />
              <strong>没有找到结果</strong>
              <p>换个关键词试试，例如 “终端”、“挂载”、“主题” 或文件名。</p>
            </div>
          ) : (
            filtered.map((item, index) => {
              const showGroup = item.group !== lastGroup;
              lastGroup = item.group;
              return (
                <div key={item.id}>
                  {showGroup && <div className="palette-group">{item.group}</div>}
                  <button
                    type="button"
                    className={`palette-item ${index === activeIndex ? 'is-active' : ''}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => execute(item)}
                  >
                    <span className="palette-item__icon">{item.icon}</span>
                    <span className="palette-item__text">
                      <strong>{item.label}</strong>
                      <small>{item.hint}</small>
                    </span>
                    <span className="palette-item__enter">↵</span>
                  </button>
                </div>
              );
            })
          )}
        </div>
        <footer className="palette-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
          <span><kbd>↵</kbd> 打开</span>
          <span><Keyboard size={13} /> Ctrl + Space 随时唤起</span>
        </footer>
      </section>
    </div>
  );
}
