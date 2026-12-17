import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { EditorTab, FileRef } from '../types';
import { basename, normalizePath } from '../lib/path';
import { uid } from '../lib/utils';
import { useLocalFS } from './fs';
import { useGitHub } from './github';

function normalizeFile(file: FileRef): FileRef {
  if (file.provider === 'local') return { provider: 'local', path: normalizePath(file.path) };
  return { provider: 'github', repoId: file.repoId, path: file.path.replace(/^\/+/, '') };
}

function tabKey(file: FileRef): string {
  return file.provider === 'local' ? `local:${file.path}` : `github:${file.repoId}:${file.path}`;
}

async function loadFileContent(file: FileRef): Promise<string> {
  if (file.provider === 'local') {
    const entry = useLocalFS.getState().files[file.path];
    if (!entry || entry.type !== 'file') throw new Error('文件不存在或无法读取');
    return entry.content || '';
  }
  return useGitHub.getState().readText(file.repoId, file.path);
}

interface EditorStore {
  tabs: EditorTab[];
  activeTabId: string | null;
  openFile: (input: FileRef) => Promise<string>;
  closeTab: (id: string) => void;
  setActiveTab: (id: string) => void;
  updateContent: (id: string, content: string) => void;
  saveTab: (id: string) => Promise<boolean>;
  reloadTab: (id: string) => Promise<void>;
  syncStagedFlags: (repoId: string) => void;
}

export const useEditor = create<EditorStore>()(
  persist(
    (set, get) => ({
      tabs: [],
      activeTabId: null,

      openFile: async (rawFile) => {
        const file = normalizeFile(rawFile);
        const key = tabKey(file);
        const existing = get().tabs.find((tab) => tabKey(tab.file) === key);
        if (existing) {
          set({ activeTabId: existing.id });
          if (existing.error) void get().reloadTab(existing.id);
          return existing.id;
        }
        const id = uid('tab');
        const tab: EditorTab = {
          id,
          file,
          name: basename(file.path),
          content: '',
          baseline: '',
          loading: true,
        };
        set((state) => ({ tabs: [...state.tabs, tab], activeTabId: id }));
        try {
          const content = await loadFileContent(file);
          set((state) => ({
            tabs: state.tabs.map((item) =>
              item.id === id ? { ...item, content, baseline: content, loading: false, error: undefined } : item,
            ),
          }));
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          set((state) => ({
            tabs: state.tabs.map((item) =>
              item.id === id ? { ...item, loading: false, error: message } : item,
            ),
          }));
        }
        return id;
      },

      closeTab: (id) => {
        set((state) => {
          const index = state.tabs.findIndex((tab) => tab.id === id);
          const tabs = state.tabs.filter((tab) => tab.id !== id);
          let activeTabId = state.activeTabId;
          if (state.activeTabId === id) {
            activeTabId = tabs[Math.min(index, tabs.length - 1)]?.id ?? null;
          }
          return { tabs, activeTabId };
        });
      },

      setActiveTab: (id) => set({ activeTabId: id }),

      updateContent: (id, content) => {
        set((state) => ({
          tabs: state.tabs.map((tab) => (tab.id === id ? { ...tab, content } : tab)),
        }));
      },

      saveTab: async (id) => {
        const tab = get().tabs.find((item) => item.id === id);
        if (!tab || tab.loading || tab.error) return false;
        try {
          if (tab.file.provider === 'local') {
            const ok = useLocalFS.getState().writeFile(tab.file.path, tab.content);
            if (!ok) throw new Error('无法写入该路径（它可能是一个文件夹）');
            set((state) => ({
              tabs: state.tabs.map((item) =>
                item.id === id
                  ? { ...item, baseline: item.content, savedAt: Date.now(), staged: false, error: undefined }
                  : item,
              ),
            }));
          } else {
            useGitHub.getState().stageFile(tab.file.repoId, tab.file.path, tab.content);
            set((state) => ({
              tabs: state.tabs.map((item) =>
                item.id === id
                  ? { ...item, baseline: item.content, savedAt: Date.now(), staged: true, error: undefined }
                  : item,
              ),
            }));
          }
          return true;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          set((state) => ({
            tabs: state.tabs.map((item) => (item.id === id ? { ...item, error: message } : item)),
          }));
          return false;
        }
      },

      reloadTab: async (id) => {
        const tab = get().tabs.find((item) => item.id === id);
        if (!tab) return;
        set((state) => ({
          tabs: state.tabs.map((item) => (item.id === id ? { ...item, loading: true, error: undefined } : item)),
        }));
        try {
          const content = await loadFileContent(tab.file);
          const staged = tab.file.provider === 'github'
            ? Object.prototype.hasOwnProperty.call(useGitHub.getState().mounts[tab.file.repoId]?.changes || {}, tab.file.path)
            : false;
          set((state) => ({
            tabs: state.tabs.map((item) =>
              item.id === id
                ? { ...item, content, baseline: content, loading: false, error: undefined, staged }
                : item,
            ),
          }));
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          set((state) => ({
            tabs: state.tabs.map((item) => (item.id === id ? { ...item, loading: false, error: message } : item)),
          }));
        }
      },

      syncStagedFlags: (repoId) => {
        const mount = useGitHub.getState().mounts[repoId];
        if (!mount) return;
        set((state) => ({
          tabs: state.tabs.map((tab) => {
            if (tab.file.provider !== 'github' || tab.file.repoId !== repoId) return tab;
            const staged = Object.prototype.hasOwnProperty.call(mount.changes, tab.file.path);
            return { ...tab, staged };
          }),
        }));
      },
    }),
    {
      name: 'nova-editor-v1',
      version: 1,
      partialize: (state) => ({ tabs: state.tabs, activeTabId: state.activeTabId }),
      merge: (persisted, current) => {
        const saved = (persisted || {}) as Partial<EditorStore>;
        const tabs = (saved.tabs || []).map((tab) => ({
          ...tab,
          loading: false,
          error: tab.loading ? '上次加载已中断，请重新打开文件' : tab.error,
        }));
        return {
          ...current,
          tabs,
          activeTabId: tabs.some((tab) => tab.id === saved.activeTabId) ? saved.activeTabId || null : tabs[0]?.id || null,
        };
      },
    },
  ),
);

export function activeEditorTab(): EditorTab | undefined {
  const state = useEditor.getState();
  return state.tabs.find((tab) => tab.id === state.activeTabId);
}
