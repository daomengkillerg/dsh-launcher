import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';
import type { AppId } from '../types';

const LOADERS: Record<AppId, () => Promise<{ default: ComponentType<{ windowId: string }> }>> = {
  welcome: () => import('./WelcomeApp'),
  files: () => import('./FilesApp'),
  browser: () => import('./BrowserApp'),
  editor: () => import('./EditorApp'),
  terminal: () => import('./TerminalApp'),
  settings: () => import('./SettingsApp'),
  dsh: () => import('./DshApp'),
  calculator: () => import('./CalculatorApp'),
  image: () => import('./ImageApp'),
};

const COMPONENTS = Object.fromEntries(
  Object.entries(LOADERS).map(([appId, loader]) => [appId, lazy(loader)]),
) as Record<AppId, LazyExoticComponent<ComponentType<{ windowId: string }>>>;

const preloaded = new Set<AppId>();

export function preloadApp(appId: AppId): void {
  if (preloaded.has(appId)) return;
  preloaded.add(appId);
  void LOADERS[appId]().catch(() => {
    preloaded.delete(appId);
  });
}

export function AppContent({ appId, windowId }: { appId: AppId; windowId: string }) {
  const Component = COMPONENTS[appId];
  return (
    <Suspense
      fallback={(
        <div className="app-suspense" role="status">
          <span className="app-suspense__spinner" />
          <span>正在启动应用…</span>
        </div>
      )}
    >
      <Component windowId={windowId} />
    </Suspense>
  );
}
