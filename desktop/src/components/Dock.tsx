import { LayoutGrid } from 'lucide-react';
import type { AppId } from '../types';
import { APP_META } from '../lib/appMeta';
import { useOS } from '../store/os';
import { AppIcon } from './AppIcon';
import { preloadApp } from '../apps/registry';

const DOCK_APPS: AppId[] = ['files', 'browser', 'editor', 'terminal', 'dsh', 'calculator', 'settings'];

export function Dock() {
  const windows = useOS((state) => state.windows);
  const activeWindowId = useOS((state) => state.activeWindowId);
  const launchApp = useOS((state) => state.launchApp);
  const focusWindow = useOS((state) => state.focusWindow);
  const minimizeWindow = useOS((state) => state.minimizeWindow);
  const minimizeAll = useOS((state) => state.minimizeAll);

  const handleClick = (appId: AppId) => {
    const existing = windows.find((item) => item.appId === appId);
    if (!existing) {
      launchApp(appId);
      return;
    }
    if (existing.minimized) {
      focusWindow(existing.id);
      return;
    }
    if (existing.id === activeWindowId) {
      minimizeWindow(existing.id);
      return;
    }
    focusWindow(existing.id);
  };

  return (
    <nav className="dock-wrap" aria-label="应用程序坞">
      <div className="dock">
        {DOCK_APPS.map((appId) => {
          const appWindows = windows.filter((item) => item.appId === appId);
          const running = appWindows.length > 0;
          const active = appWindows.some((item) => item.id === activeWindowId && !item.minimized);
          return (
            <button
              key={appId}
              type="button"
              className={`dock-item ${running ? 'is-running' : ''} ${active ? 'is-active' : ''}`}
              onClick={() => handleClick(appId)}
              onPointerEnter={() => preloadApp(appId)}
              onFocus={() => preloadApp(appId)}
              data-tip={APP_META[appId].title}
              aria-label={`${APP_META[appId].title}${running ? '（正在运行）' : ''}`}
            >
              <AppIcon appId={appId} size={46} />
              <span className="dock-item__indicator" />
            </button>
          );
        })}
        <span className="dock__divider" />
        <button
          type="button"
          className="dock-item dock-item--utility"
          onClick={minimizeAll}
          data-tip="显示桌面"
          aria-label="显示桌面"
        >
          <span className="dock-utility-icon"><LayoutGrid size={21} /></span>
        </button>
      </div>
    </nav>
  );
}
