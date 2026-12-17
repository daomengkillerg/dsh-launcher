import { useEffect, useState } from 'react';
import { FolderPlus, FolderGit2, Lock, MonitorDown, Palette, RefreshCw, Settings2, SquareTerminal, StickyNote } from 'lucide-react';
import { BootScreen } from './components/BootScreen';
import { CommandPalette } from './components/CommandPalette';
import { DesktopIcons } from './components/DesktopIcons';
import { DesktopWidgets } from './components/DesktopWidgets';
import { Dock } from './components/Dock';
import { GitHubModal } from './components/GitHubModal';
import { LockScreen } from './components/LockScreen';
import { QuickSettings } from './components/QuickSettings';
import { StartMenu } from './components/StartMenu';
import { Toasts } from './components/Toasts';
import { TopBar } from './components/TopBar';
import { Wallpaper } from './components/Wallpaper';
import { WindowManager } from './components/WindowManager';
import { HOME_DIR, joinPath } from './lib/path';
import { isEditableTarget } from './lib/utils';
import { useOS } from './store/os';
import { useGitHub } from './store/github';
import { useLocalFS } from './store/fs';
import { openEditorFile } from './lib/openFile';
import { preloadApp } from './apps/registry';

interface DesktopMenuState {
  x: number;
  y: number;
}

export default function App() {
  const settings = useOS((state) => state.settings);
  const booted = useOS((state) => state.booted);
  const locked = useOS((state) => state.locked);
  const [showBoot, setShowBoot] = useState(true);
  const [menu, setMenu] = useState<DesktopMenuState | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.accent = settings.accent;
    document.documentElement.dataset.performance = settings.performanceMode || settings.reduceMotion ? 'true' : 'false';
    document.documentElement.style.colorScheme = settings.theme;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', settings.theme === 'dark' ? '#070b16' : '#e8edf7');
  }, [settings.theme, settings.accent, settings.performanceMode, settings.reduceMotion]);

  useEffect(() => {
    const state = useOS.getState();
    state.ensureWindowsVisible();
    void useGitHub.getState().refreshAuth();
    const timer = window.setTimeout(() => {
      useOS.getState().setBooted(true);
      const latest = useOS.getState();
      if (!latest.initialized) {
        latest.setInitialized(true);
        if (latest.windows.length === 0) latest.launchApp('welcome');
      }
    }, 1050);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!booted) return;
    const timer = window.setTimeout(() => setShowBoot(false), 520);
    return () => window.clearTimeout(timer);
  }, [booted]);

  useEffect(() => {
    if (!booted) return;
    const timer = window.setTimeout(() => {
      preloadApp('calculator');
      preloadApp('dsh');
      preloadApp('files');
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [booted]);

  useEffect(() => {
    let frame = 0;
    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => useOS.getState().ensureWindowsVisible());
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const state = useOS.getState();
      if (event.key === 'Escape') {
        if (state.snapPreview) {
          state.setSnapPreview(null);
          return;
        }
        if (document.querySelector('.modal-backdrop')) return;
        if (state.paletteOpen) state.setPaletteOpen(false);
        else if (state.startOpen) state.setStartOpen(false);
        else if (state.quickOpen) state.setQuickOpen(false);
        setMenu(null);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.code === 'Space') {
        event.preventDefault();
        state.setPaletteOpen(!state.paletteOpen);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.altKey && event.key.toLowerCase() === 't') {
        event.preventDefault();
        state.launchApp('terminal');
        return;
      }
      if (event.altKey && event.key === 'Tab' && !isEditableTarget(event.target)) {
        const visible = state.windows.filter((item) => !item.minimized);
        if (visible.length > 1) {
          event.preventDefault();
          state.cycleFocus(event.shiftKey ? -1 : 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const offline = () => useOS.getState().notify('网络已断开', '本地文件和应用仍可使用，GitHub 与网页加载会暂时不可用。', 'warning');
    const online = () => useOS.getState().notify('网络已恢复', 'GitHub 与浏览器已重新可用。', 'success');
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', online);
    };
  }, []);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('blur', close);
    };
  }, [menu]);

  const createNote = () => {
    const fs = useLocalFS.getState();
    const stamp = new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).replace(/[\/:\s]/g, '-');
    let path = joinPath(HOME_DIR, 'Desktop', `灵感笔记-${stamp}.md`);
    let suffix = 2;
    while (fs.files[path]) {
      path = joinPath(HOME_DIR, 'Desktop', `灵感笔记-${stamp}-${suffix}.md`);
      suffix += 1;
    }
    fs.writeFile(path, `# 灵感笔记\n\n记录于 ${new Date().toLocaleString('zh-CN')}\n\n- \n`);
    setMenu(null);
    void openEditorFile({ provider: 'local', path });
  };

  const menuItems = [
    { label: '新建 Markdown 笔记', icon: <StickyNote size={15} />, action: createNote },
    { label: '新建文件夹', icon: <FolderPlus size={15} />, action: () => {
      const fs = useLocalFS.getState();
      let path = joinPath(HOME_DIR, 'Desktop', '新建文件夹');
      let n = 2;
      while (fs.files[path]) { path = joinPath(HOME_DIR, 'Desktop', `新建文件夹 ${n}`); n += 1; }
      fs.mkdir(path);
      useOS.getState().notify('已创建文件夹', path.replace(HOME_DIR, '~'), 'success');
    } },
    { divider: true },
    { label: '挂载 GitHub 仓库', icon: <FolderGit2 size={15} />, action: () => useOS.getState().launchApp('files', { openMount: true, navToken: Date.now() }) },
    { label: '打开终端', icon: <SquareTerminal size={15} />, action: () => useOS.getState().launchApp('terminal') },
    { label: '更换壁纸', icon: <Palette size={15} />, action: () => useOS.getState().launchApp('settings', { section: 'appearance', navToken: Date.now() }) },
    { label: '系统设置', icon: <Settings2 size={15} />, action: () => useOS.getState().launchApp('settings') },
    { divider: true },
    { label: '刷新工作区', icon: <RefreshCw size={15} />, action: () => {
      useOS.getState().ensureWindowsVisible();
      useOS.getState().notify('工作区已刷新', '窗口布局已重新对齐到当前屏幕。', 'info');
    } },
    { label: '显示桌面', icon: <MonitorDown size={15} />, action: () => useOS.getState().minimizeAll() },
    { label: '锁定桌面', icon: <Lock size={15} />, action: () => useOS.getState().lock() },
  ];

  return (
    <div className={`nova-root nova-root--${settings.theme}`} data-theme={settings.theme} data-accent={settings.accent} data-wallpaper={settings.wallpaper}>
      <div className="desktop-stage">
        <Wallpaper id={settings.wallpaper} animate={!settings.performanceMode && !settings.reduceMotion} />
        <div className="desktop-vignette" />
        <div
          className="desktop-hit-area"
          onContextMenu={(event) => {
            event.preventDefault();
            const width = 236;
            const height = 372;
            setMenu({
              x: Math.max(8, Math.min(event.clientX, window.innerWidth - width - 8)),
              y: Math.max(46, Math.min(event.clientY, window.innerHeight - height - 8)),
            });
          }}
          onDoubleClick={(event) => {
            if (event.target === event.currentTarget) useOS.getState().launchApp('files');
          }}
        />
        <DesktopIcons />
        <DesktopWidgets />
      </div>

      <WindowManager />

      {menu && (
        <div
          className="context-menu"
          style={{ left: menu.x, top: menu.y }}
          role="menu"
          onPointerDown={(event) => event.stopPropagation()}
        >
          {menuItems.map((item, index) =>
            'divider' in item && item.divider ? (
              <div key={`divider-${index}`} className="context-menu__divider" />
            ) : (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                className="context-menu__item"
                onClick={() => {
                  setMenu(null);
                  item.action?.();
                }}
              >
                <span>{item.icon}</span>
                {item.label}
              </button>
            ),
          )}
        </div>
      )}

      <TopBar />
      <Dock />
      <StartMenu />
      <QuickSettings />
      <CommandPalette />
      <GitHubModal />
      <Toasts />
      {locked && <LockScreen />}
      {showBoot && <BootScreen leaving={booted} />}
    </div>
  );
}
