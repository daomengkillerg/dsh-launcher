import { useState } from 'react';
import type { AppId } from '../types';
import { APP_META } from '../lib/appMeta';
import { useOS } from '../store/os';
import { AppIcon } from './AppIcon';

const DESKTOP_APPS: AppId[] = ['files', 'browser', 'terminal', 'editor', 'dsh', 'settings'];

export function DesktopIcons() {
  const launchApp = useOS((state) => state.launchApp);
  const [selected, setSelected] = useState<AppId | null>(null);

  const open = (appId: AppId) => {
    launchApp(appId);
    setSelected(null);
  };

  return (
    <div className="desktop-icons" role="list" aria-label="桌面快捷方式">
      {DESKTOP_APPS.map((appId) => (
        <button
          key={appId}
          type="button"
          role="listitem"
          className={`desktop-icon ${selected === appId ? 'is-selected' : ''}`}
          onClick={() => setSelected(appId)}
          onDoubleClick={() => open(appId)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') open(appId);
          }}
          onPointerUp={(event) => {
            if (event.pointerType === 'touch') open(appId);
          }}
          title={`${APP_META[appId].title}（双击打开）`}
        >
          <span className="desktop-icon__art">
            <AppIcon appId={appId} size={49} />
          </span>
          <span className="desktop-icon__label">{APP_META[appId].title}</span>
        </button>
      ))}
    </div>
  );
}
