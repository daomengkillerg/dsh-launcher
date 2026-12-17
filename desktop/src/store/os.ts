import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AccentId,
  AppId,
  Bounds,
  NotificationItem,
  NotificationTone,
  Settings,
  ThemeMode,
  WallpaperId,
  WindowState,
} from '../types';
import { APP_META } from '../lib/appMeta';
import { clampToWorkArea, getMaximizedBounds, getSnapBounds, getWorkArea } from '../lib/layout';
import { uid } from '../lib/utils';

const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  wallpaper: 'aurora',
  accent: 'mint',
  performanceMode: false,
  reduceMotion: false,
  username: 'Nova',
  showSeconds: false,
  twentyFourHour: true,
};

export interface SnapPreview {
  side: 'left' | 'right' | 'maximize';
}

interface OSState {
  settings: Settings;
  windows: WindowState[];
  initialized: boolean;
  booted: boolean;
  locked: boolean;
  activeWindowId: string | null;
  nextZ: number;
  startOpen: boolean;
  quickOpen: boolean;
  paletteOpen: boolean;
  githubModalOpen: boolean;
  snapPreview: SnapPreview | null;
  notifications: NotificationItem[];

  launchApp: (appId: AppId, props?: Record<string, unknown>, options?: { forceNew?: boolean }) => string;
  closeWindow: (id: string) => void;
  focusWindow: (id: string) => void;
  minimizeWindow: (id: string) => void;
  minimizeAll: () => void;
  toggleMaximize: (id: string) => void;
  snapWindow: (id: string, side: 'left' | 'right') => void;
  setWindowBounds: (id: string, bounds: Bounds) => void;
  setWindowTitle: (id: string, title: string) => void;
  updateWindowProps: (id: string, props: Record<string, unknown>) => void;
  cycleFocus: (direction?: 1 | -1) => void;
  ensureWindowsVisible: () => void;

  setSettings: (patch: Partial<Settings>) => void;
  setTheme: (theme: ThemeMode) => void;
  setWallpaper: (wallpaper: WallpaperId) => void;
  setAccent: (accent: AccentId) => void;
  setInitialized: (value: boolean) => void;
  setBooted: (value: boolean) => void;
  lock: () => void;
  unlock: () => void;
  setStartOpen: (open: boolean) => void;
  setQuickOpen: (open: boolean) => void;
  setPaletteOpen: (open: boolean) => void;
  setGithubModalOpen: (open: boolean) => void;
  setSnapPreview: (preview: SnapPreview | null) => void;
  notify: (title: string, body?: string, tone?: NotificationTone, extra?: Partial<NotificationItem>) => string;
  dismissNotification: (id: string) => void;
}

function topVisibleWindow(windows: WindowState[], excludeId?: string): WindowState | undefined {
  return windows
    .filter((item) => !item.minimized && item.id !== excludeId)
    .sort((a, b) => b.z - a.z)[0];
}

export const useOS = create<OSState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_SETTINGS,
      windows: [],
      initialized: false,
      booted: false,
      locked: false,
      activeWindowId: null,
      nextZ: 10,
      startOpen: false,
      quickOpen: false,
      paletteOpen: false,
      githubModalOpen: false,
      snapPreview: null,
      notifications: [],

      launchApp: (appId, props, options = {}) => {
        const meta = APP_META[appId];
        const state = get();
        const existing = meta.singleton && !options.forceNew
          ? state.windows.find((item) => item.appId === appId)
          : undefined;
        if (existing) {
          const z = state.nextZ + 1;
          set({
            windows: state.windows.map((item) =>
              item.id === existing.id
                ? {
                    ...item,
                    minimized: false,
                    z,
                    props: props ? { ...(item.props || {}), ...props } : item.props,
                  }
                : item,
            ),
            nextZ: z,
            activeWindowId: existing.id,
            startOpen: false,
            quickOpen: false,
            paletteOpen: false,
          });
          return existing.id;
        }
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const mobile = vw < 720;
        const area = getWorkArea();
        const w = Math.min(meta.w, Math.max(300, vw - (mobile ? 0 : 24)));
        const h = Math.min(meta.h, Math.max(300, area.h - (mobile ? 0 : 12)));
        const cascade = (state.windows.length % 4) * 24;
        const rawX = mobile
          ? 0
          : appId === 'welcome' && vw >= 1320
            ? vw - w - 330
            : Math.round((vw - w) / 2) + cascade - 50;
        const rawY = mobile ? area.y : area.y + Math.max(0, Math.round((area.h - h) / 2) - 20 + cascade);
        const bounds = clampToWorkArea({ x: rawX, y: rawY, w, h }, meta.minW, meta.minH);
        const id = uid(appId);
        const z = state.nextZ + 1;
        const newWindow: WindowState = {
          id,
          appId,
          title: meta.title,
          ...bounds,
          minimized: false,
          maximized: mobile || (appId === 'welcome' && area.w < 760),
          z,
          props,
        };
        set({
          windows: [...state.windows, newWindow],
          nextZ: z,
          activeWindowId: id,
          startOpen: false,
          quickOpen: false,
          paletteOpen: false,
        });
        return id;
      },

      closeWindow: (id) => {
        set((state) => {
          const remaining = state.windows.filter((item) => item.id !== id);
          const isActive = state.activeWindowId === id;
          return {
            windows: remaining,
            activeWindowId: isActive ? topVisibleWindow(remaining)?.id ?? null : state.activeWindowId,
          };
        });
      },

      focusWindow: (id) => {
        const state = get();
        const target = state.windows.find((item) => item.id === id);
        if (!target) return;
        if (state.activeWindowId === id && !target.minimized) return;
        const z = state.nextZ + 1;
        set({
          windows: state.windows.map((item) => (item.id === id ? { ...item, minimized: false, z } : item)),
          nextZ: z,
          activeWindowId: id,
          startOpen: false,
          quickOpen: false,
          paletteOpen: false,
        });
      },

      minimizeWindow: (id) => {
        set((state) => {
          const windows = state.windows.map((item) => (item.id === id ? { ...item, minimized: true } : item));
          return {
            windows,
            activeWindowId: state.activeWindowId === id ? topVisibleWindow(windows)?.id ?? null : state.activeWindowId,
          };
        });
      },

      minimizeAll: () => {
        set((state) => ({
          windows: state.windows.map((item) => ({ ...item, minimized: true })),
          activeWindowId: null,
          startOpen: false,
          quickOpen: false,
        }));
      },

      toggleMaximize: (id) => {
        set((state) => ({
          windows: state.windows.map((item) => (item.id === id ? { ...item, maximized: !item.maximized } : item)),
        }));
      },

      snapWindow: (id, side) => {
        const bounds = getSnapBounds(side);
        set((state) => ({
          windows: state.windows.map((item) => (item.id === id ? { ...item, minimized: false, maximized: false, ...bounds } : item)),
          activeWindowId: id,
          snapPreview: null,
        }));
      },

      setWindowBounds: (id, bounds) => {
        set((state) => ({ windows: state.windows.map((item) => (item.id === id ? { ...item, ...bounds } : item)) }));
      },

      setWindowTitle: (id, title) => {
        set((state) => {
          const target = state.windows.find((item) => item.id === id);
          if (!target || target.title === title) return state;
          return { windows: state.windows.map((item) => (item.id === id ? { ...item, title } : item)) };
        });
      },

      updateWindowProps: (id, props) => {
        set((state) => ({
          windows: state.windows.map((item) =>
            item.id === id ? { ...item, props: { ...(item.props || {}), ...props } } : item,
          ),
        }));
      },

      cycleFocus: (direction = 1) => {
        const state = get();
        const visible = state.windows.filter((item) => !item.minimized).sort((a, b) => b.z - a.z);
        if (!visible.length) return;
        const currentIndex = visible.findIndex((item) => item.id === state.activeWindowId);
        const nextIndex = (Math.max(0, currentIndex) + direction + visible.length) % visible.length;
        get().focusWindow(visible[nextIndex].id);
      },

      ensureWindowsVisible: () => {
        set((state) => ({
          windows: state.windows.map((item) => {
            if (item.maximized) return item;
            const meta = APP_META[item.appId];
            const bounds = clampToWorkArea(item, meta.minW, meta.minH);
            return { ...item, ...bounds };
          }),
        }));
      },

      setSettings: (patch) => set((state) => ({ settings: { ...state.settings, ...patch } })),
      setTheme: (theme) => set((state) => ({ settings: { ...state.settings, theme } })),
      setWallpaper: (wallpaper) => set((state) => ({ settings: { ...state.settings, wallpaper } })),
      setAccent: (accent) => set((state) => ({ settings: { ...state.settings, accent } })),
      setInitialized: (value) => set({ initialized: value }),
      setBooted: (value) => set({ booted: value }),
      lock: () => set({ locked: true, startOpen: false, quickOpen: false, paletteOpen: false }),
      unlock: () => set({ locked: false }),
      setStartOpen: (open) => set((state) => ({ startOpen: open, quickOpen: open ? false : state.quickOpen, paletteOpen: false })),
      setQuickOpen: (open) => set((state) => ({ quickOpen: open, startOpen: open ? false : state.startOpen, paletteOpen: false })),
      setPaletteOpen: (open) => set({ paletteOpen: open, startOpen: false, quickOpen: false }),
      setGithubModalOpen: (open) => set({ githubModalOpen: open }),
      setSnapPreview: (preview) => set({ snapPreview: preview }),

      notify: (title, body, tone = 'info', extra = {}) => {
        const id = uid('toast');
        const item: NotificationItem = { id, title, body, tone, createdAt: Date.now(), ...extra };
        set((state) => ({ notifications: [...state.notifications.slice(-4), item] }));
        return id;
      },

      dismissNotification: (id) => {
        set((state) => ({ notifications: state.notifications.filter((item) => item.id !== id) }));
      },
    }),
    {
      name: 'nova-os-v1',
      version: 1,
      partialize: (state) => ({
        settings: state.settings,
        windows: state.windows
          .filter((item) => item.appId !== 'image')
          .map((item) =>
            item.appId === 'browser' || item.appId === 'dsh' || item.appId === 'files'
              ? item
              : { ...item, props: undefined },
          ),
        initialized: state.initialized,
        nextZ: state.nextZ,
      }),
      merge: (persisted, current) => {
        const saved = (persisted || {}) as Partial<OSState>;
        return {
          ...current,
          ...saved,
          settings: { ...DEFAULT_SETTINGS, ...(saved.settings || {}) },
          windows: (saved.windows || []).filter((item) => item.appId !== 'image'),
          booted: false,
          locked: false,
          activeWindowId: topVisibleWindow(saved.windows || [])?.id ?? null,
          startOpen: false,
          quickOpen: false,
          paletteOpen: false,
          githubModalOpen: false,
          snapPreview: null,
          notifications: [],
        };
      },
    },
  ),
);

export function startSnapPreview(side: 'left' | 'right' | 'maximize'): void {
  useOS.getState().setSnapPreview({ side });
}

export function maximizedPreview(): Bounds {
  return getMaximizedBounds();
}
