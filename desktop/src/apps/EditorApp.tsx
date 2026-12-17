import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  CircleAlert,
  Code2,
  Download,
  Eye,
  FileCode2,
  FilePlus2,
  FolderOpen,
  GitCommitHorizontal,
  GitCompareArrows,
  LoaderCircle,
  RefreshCw,
  Save,
  SplitSquareHorizontal,
  WrapText,
  X,
} from 'lucide-react';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { oneDark } from '@codemirror/theme-one-dark';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import type { EditorTab, FileRef } from '../types';
import { languageForFile, languageLabel } from '../lib/fileTypes';
import { basename, extname, HOME_DIR, joinPath } from '../lib/path';
import { downloadText, formatClock } from '../lib/utils';
import { openEditorFile, revealInFiles } from '../lib/openFile';
import { useOS } from '../store/os';
import { useEditor } from '../store/editor';
import { useGitHub } from '../store/github';
import { useLocalFS } from '../store/fs';
import { Modal } from '../components/Modal';
import { FileIcon } from '../components/FileIcon';

type ViewMode = 'code' | 'split' | 'preview';

async function loadLanguageExtension(language: ReturnType<typeof languageForFile>): Promise<Extension | null> {
  switch (language) {
    case 'javascript': {
      const { javascript } = await import('@codemirror/lang-javascript');
      return javascript({ jsx: true });
    }
    case 'typescript': {
      const { javascript } = await import('@codemirror/lang-javascript');
      return javascript({ jsx: true, typescript: true });
    }
    case 'json': {
      const { json } = await import('@codemirror/lang-json');
      return json();
    }
    case 'html': {
      const { html } = await import('@codemirror/lang-html');
      return html({ matchClosingTags: true, autoCloseTags: true });
    }
    case 'css': {
      const { css } = await import('@codemirror/lang-css');
      return css();
    }
    case 'markdown': {
      const { markdown } = await import('@codemirror/lang-markdown');
      return markdown();
    }
    case 'python': {
      const { python } = await import('@codemirror/lang-python');
      return python();
    }
    case 'xml': {
      const { xml } = await import('@codemirror/lang-xml');
      return xml();
    }
    case 'yaml': {
      const { yaml } = await import('@codemirror/lang-yaml');
      return yaml();
    }
    default:
      return null;
  }
}

function editorBaseTheme(dark: boolean): Extension {
  return EditorView.theme(
    {
      '&': {
        height: '100%',
        fontSize: '13.5px',
        backgroundColor: 'transparent',
        color: dark ? '#e8eefb' : '#1a2438',
      },
      '.cm-scroller': {
        fontFamily: '"JetBrains Mono", "Cascadia Code", "SFMono-Regular", Consolas, monospace',
        lineHeight: '1.65',
        overflow: 'auto',
      },
      '.cm-content': { padding: '14px 0 40px', caretColor: dark ? '#7deccf' : '#167d68' },
      '.cm-line': { padding: '0 14px 0 8px' },
      '.cm-gutters': {
        backgroundColor: 'transparent',
        borderRight: dark ? '1px solid rgba(255,255,255,.065)' : '1px solid rgba(18,30,54,.08)',
        color: dark ? '#596a88' : '#94a0b6',
        paddingLeft: '6px',
      },
      '.cm-activeLine': { backgroundColor: dark ? 'rgba(255,255,255,.035)' : 'rgba(19,48,91,.045)' },
      '.cm-activeLineGutter': { backgroundColor: 'transparent', color: dark ? '#c5d0e6' : '#283650' },
      '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
        backgroundColor: dark ? 'rgba(103,180,255,.26) !important' : 'rgba(55,130,230,.18) !important',
      },
      '.cm-cursor, .cm-dropCursor': { borderLeftColor: dark ? '#7deccf' : '#167d68', borderLeftWidth: '1.5px' },
      '.cm-matchingBracket': { backgroundColor: dark ? 'rgba(124,168,255,.22)' : 'rgba(50,120,220,.16)', outline: 'none' },
      '.cm-tooltip': {
        backgroundColor: dark ? '#151e31' : '#ffffff',
        border: dark ? '1px solid rgba(255,255,255,.11)' : '1px solid rgba(18,30,54,.12)',
        borderRadius: '10px',
        boxShadow: '0 14px 36px rgba(0,0,0,.3)',
      },
      '.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: dark ? 'rgba(92,150,255,.22)' : 'rgba(62,126,225,.12)', color: 'inherit' },
      '.cm-panels': { backgroundColor: dark ? '#11192a' : '#f4f7fc', color: 'inherit' },
      '.cm-searchMatch': { backgroundColor: dark ? 'rgba(255,196,100,.24)' : 'rgba(255,196,100,.42)', outline: '1px solid rgba(255,196,100,.35)' },
      '.cm-foldPlaceholder': { backgroundColor: dark ? 'rgba(255,255,255,.09)' : 'rgba(0,0,0,.06)', border: 'none', color: 'inherit', padding: '0 6px', borderRadius: '5px' },
    },
    { dark },
  );
}

interface EditorCanvasProps {
  value: string;
  language: ReturnType<typeof languageForFile>;
  theme: 'dark' | 'light';
  wrap: boolean;
  onChange: (value: string) => void;
  onSave: () => void;
  onCursor: (line: number, column: number) => void;
}

function EditorCanvas({ value, language, theme, wrap, onChange, onSave, onCursor }: EditorCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSave);
  const onCursorRef = useRef(onCursor);
  const languageCompartment = useRef(new Compartment()).current;
  const themeCompartment = useRef(new Compartment()).current;
  const wrapCompartment = useRef(new Compartment()).current;
  onChangeRef.current = onChange;
  onSaveRef.current = onSave;
  onCursorRef.current = onCursor;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        keymap.of([
          {
            key: 'Mod-s',
            preventDefault: true,
            run: () => {
              onSaveRef.current();
              return true;
            },
          },
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChangeRef.current(update.state.doc.toString());
          if (update.docChanged || update.selectionSet) {
            const head = update.state.selection.main.head;
            const line = update.state.doc.lineAt(head);
            onCursorRef.current(line.number, head - line.from + 1);
          }
        }),
        languageCompartment.of([]),
        themeCompartment.of(theme === 'dark' ? [oneDark, editorBaseTheme(true)] : [editorBaseTheme(false)]),
        wrapCompartment.of(wrap ? EditorView.lineWrapping : []),
      ],
    });
    const view = new EditorView({ state, parent: host });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // The editor is created once per mounted tab; value/theme/language are synchronized by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadLanguageExtension(language).then((extension) => {
      if (cancelled || !viewRef.current) return;
      viewRef.current.dispatch({ effects: languageCompartment.reconfigure(extension || []) });
    });
    return () => { cancelled = true; };
  }, [language, languageCompartment]);

  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: themeCompartment.reconfigure(theme === 'dark' ? [oneDark, editorBaseTheme(true)] : [editorBaseTheme(false)]),
    });
  }, [theme, themeCompartment]);

  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({ effects: wrapCompartment.reconfigure(wrap ? EditorView.lineWrapping : []) });
  }, [wrap, wrapCompartment]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({ changes: { from: 0, to: current.length, insert: value } });
    }
  }, [value]);

  return <div className="editor-canvas" ref={hostRef} />;
}

function renderMarkdown(source: string): string {
  const parsed = marked.parse(source, { gfm: true, breaks: true });
  const raw = typeof parsed === 'string' ? parsed : '';
  return DOMPurify.sanitize(raw, { USE_PROFILES: { html: true }, ADD_ATTR: ['target'] });
}

export default function EditorApp({ windowId }: { windowId: string }) {
  const tabs = useEditor((state) => state.tabs);
  const activeTabId = useEditor((state) => state.activeTabId);
  const setActiveTab = useEditor((state) => state.setActiveTab);
  const updateContent = useEditor((state) => state.updateContent);
  const saveTab = useEditor((state) => state.saveTab);
  const closeTab = useEditor((state) => state.closeTab);
  const reloadTab = useEditor((state) => state.reloadTab);
  const syncStagedFlags = useEditor((state) => state.syncStagedFlags);
  const theme = useOS((state) => state.settings.theme);
  const setWindowTitle = useOS((state) => state.setWindowTitle);
  const launchApp = useOS((state) => state.launchApp);
  const notify = useOS((state) => state.notify);
  const mounts = useGitHub((state) => state.mounts);
  const commitChanges = useGitHub((state) => state.commitChanges);
  const localFiles = useLocalFS((state) => state.files);
  const writeLocalFile = useLocalFS((state) => state.writeFile);
  const activeTab = tabs.find((tab) => tab.id === activeTabId);
  const [viewMode, setViewMode] = useState<ViewMode>('code');
  const [wrap, setWrap] = useState(true);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [closingTab, setClosingTab] = useState<EditorTab | null>(null);
  const [commitOpen, setCommitOpen] = useState(false);
  const [commitMessage, setCommitMessage] = useState('');
  const [commitBranch, setCommitBranch] = useState('');
  const [createCommitBranch, setCreateCommitBranch] = useState(false);
  const [commitBusy, setCommitBusy] = useState(false);
  const [commitError, setCommitError] = useState('');

  const activeExt = activeTab ? extname(activeTab.name) : '';
  const previewKind: 'markdown' | 'html' | null = ['md', 'markdown'].includes(activeExt)
    ? 'markdown'
    : ['html', 'htm'].includes(activeExt)
      ? 'html'
      : null;
  const activeRepoId = activeTab?.file.provider === 'github' ? activeTab.file.repoId : null;
  const activeMount = activeRepoId ? mounts[activeRepoId] : undefined;
  const activeDirty = !!activeTab && activeTab.content !== activeTab.baseline;

  useEffect(() => {
    if (!activeTabId) {
      setViewMode('code');
      return;
    }
    const tab = useEditor.getState().tabs.find((item) => item.id === activeTabId);
    const ext = tab ? extname(tab.name) : '';
    setViewMode(['md', 'markdown', 'html', 'htm'].includes(ext) ? 'split' : 'code');
    setCursor({ line: 1, column: 1 });
  }, [activeTabId]);

  useEffect(() => {
    if (!activeTab) {
      setWindowTitle(windowId, '代码编辑器');
      return;
    }
    setWindowTitle(windowId, `${activeTab.name}${activeDirty ? ' ●' : ''} — 编辑器`);
  }, [activeTab, activeDirty, setWindowTitle, windowId]);

  const previewHtml = useMemo(() => {
    if (!activeTab) return '';
    if (previewKind === 'markdown') return renderMarkdown(activeTab.content);
    return '';
  }, [activeTab, previewKind]);

  const handleSave = async () => {
    const latest = useEditor.getState().tabs.find((tab) => tab.id === useEditor.getState().activeTabId);
    if (!latest || latest.loading || latest.error) return;
    if (latest.content === latest.baseline) return;
    const ok = await saveTab(latest.id);
    if (!ok) {
      const failed = useEditor.getState().tabs.find((tab) => tab.id === latest.id);
      notify('保存失败', failed?.error || '无法保存当前文件', 'error');
      return;
    }
    if (latest.file.provider === 'github') {
      notify('已保存到暂存区', `${latest.name} 已标记为待提交改动，点击“提交”才会写入 GitHub。`, 'success');
    } else {
      notify('已保存', `${latest.name} 已写入本地工作区。`, 'success');
    }
  };

  const handleReload = async () => {
    if (!activeTab) return;
    if (activeDirty && !window.confirm('重新加载会丢弃当前未保存的更改，确定继续吗？')) return;
    await reloadTab(activeTab.id);
    if (activeTab.file.provider === 'github') syncStagedFlags(activeTab.file.repoId);
  };

  const requestCloseTab = (tab: EditorTab) => {
    if (tab.content !== tab.baseline) setClosingTab(tab);
    else closeTab(tab.id);
  };

  const createNewLocalFile = () => {
    let path = joinPath(HOME_DIR, 'Projects', 'untitled.md');
    let n = 2;
    while (localFiles[path]) {
      path = joinPath(HOME_DIR, 'Projects', `untitled-${n}.md`);
      n += 1;
    }
    writeLocalFile(path, '# 新文档\n\n开始写点什么…\n');
    void openEditorFile({ provider: 'local', path });
  };

  const openCommitDialog = () => {
    if (!activeTab || !activeRepoId || !activeMount || !Object.keys(activeMount.changes).length) return;
    setCommitOpen(true);
    setCommitMessage(`docs: update ${activeTab.name}`);
    setCommitBranch(activeMount.branch);
    setCreateCommitBranch(false);
    setCommitError('');
  };

  const submitCommit = async () => {
    if (!activeRepoId || !activeMount || commitBusy) return;
    if (!commitMessage.trim()) {
      setCommitError('请填写提交说明。');
      return;
    }
    setCommitBusy(true);
    setCommitError('');
    try {
      const targetBranch = commitBranch.trim() || activeMount.branch;
      const changing = targetBranch !== activeMount.branch;
      await commitChanges(activeRepoId, commitMessage.trim(), {
        branch: targetBranch,
        createBranch: changing ? createCommitBranch : false,
      });
      syncStagedFlags(activeRepoId);
      setCommitOpen(false);
    } catch (error) {
      setCommitError(error instanceof Error ? error.message : String(error));
    } finally {
      setCommitBusy(false);
    }
  };

  const commitMount = activeRepoId ? mounts[activeRepoId] : undefined;
  const commitCount = commitMount ? Object.keys(commitMount.changes).length : 0;
  const filePathLabel = activeTab
    ? activeTab.file.provider === 'local'
      ? activeTab.file.path.replace(HOME_DIR, '~')
      : `${activeTab.file.repoId}/${activeTab.file.path}`
    : '';

  return (
    <div className="editor-app">
      <div className="editor-tabbar">
        <div className="editor-tabs" role="tablist" aria-label="打开的文件">
          {tabs.map((tab) => {
            const dirty = tab.content !== tab.baseline || tab.error;
            const active = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                role="tab"
                aria-selected={active}
                tabIndex={0}
                className={`editor-tab ${active ? 'is-active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(event) => { if (event.key === 'Enter') setActiveTab(tab.id); }}
                title={tab.file.provider === 'local' ? tab.file.path : `${tab.file.repoId}:${tab.file.path}`}
              >
                <FileIcon name={tab.name} size={15} />
                <span className="editor-tab__name">{tab.name}</span>
                {tab.loading && <LoaderCircle size={12} className="is-spinning" />}
                {!tab.loading && tab.staged && !dirty && <span className="editor-tab__staged">暂存</span>}
                {!tab.loading && dirty && <span className="editor-tab__dirty" title="未保存的更改" />}
                <button
                  type="button"
                  className="editor-tab__close"
                  onClick={(event) => {
                    event.stopPropagation();
                    requestCloseTab(tab);
                  }}
                  aria-label={`关闭 ${tab.name}`}
                >
                  <X size={13} />
                </button>
              </div>
            );
          })}
          <button type="button" className="editor-tab-add" onClick={() => launchApp('files')} title="从文件管理器打开文件" aria-label="从文件管理器打开文件">
            <FolderOpen size={15} />
          </button>
        </div>
        <div className="editor-window-actions">
          {previewKind && activeTab && (
            <div className="editor-view-switch" role="group" aria-label="编辑与预览">
              <button type="button" className={viewMode === 'code' ? 'is-active' : ''} onClick={() => setViewMode('code')} title="仅编辑"><Code2 size={14} /></button>
              <button type="button" className={viewMode === 'split' ? 'is-active' : ''} onClick={() => setViewMode('split')} title="分栏预览"><SplitSquareHorizontal size={14} /></button>
              <button type="button" className={viewMode === 'preview' ? 'is-active' : ''} onClick={() => setViewMode('preview')} title="仅预览"><Eye size={14} /></button>
            </div>
          )}
        </div>
      </div>

      {!activeTab ? (
        <div className="editor-empty">
          <div className="editor-empty__art">
            <span className="editor-empty__ring" />
            <span className="editor-empty__icon"><Code2 size={38} /></span>
          </div>
          <h2>开始编写下一段代码</h2>
          <p>打开本地文件或 GitHub 仓库中的文本文件，NOVA 会自动识别语言并加载对应语法高亮。</p>
          <div className="editor-empty__actions">
            <button type="button" className="btn btn--primary" onClick={() => launchApp('files')}><FolderOpen size={15} /> 打开文件</button>
            <button type="button" className="btn btn--ghost" onClick={createNewLocalFile}><FilePlus2 size={15} /> 新建文档</button>
            <button type="button" className="btn btn--ghost" onClick={() => void openEditorFile({ provider: 'local', path: joinPath(HOME_DIR, 'Projects', 'hello.js') })}><FileCode2 size={15} /> 打开示例代码</button>
          </div>
          <div className="editor-empty__hint"><kbd>Ctrl</kbd> + <kbd>S</kbd> 快速保存当前文件</div>
        </div>
      ) : (
        <>
          <div className="editor-toolbar">
            <div className="editor-toolbar__info">
              <span className="editor-toolbar__file"><FileIcon name={activeTab.name} size={17} /><strong>{activeTab.name}</strong></span>
              <span className="editor-toolbar__path" title={filePathLabel}>{filePathLabel}</span>
              {activeTab.file.provider === 'github' && (
                <span className="branch-pill"><GitBranchIcon /> {activeMount?.branch || '仓库未挂载'}</span>
              )}
              {activeTab.staged && !activeDirty && <span className="stage-badge stage-badge--modified"><Check size={12} /> 已暂存</span>}
            </div>
            <div className="editor-toolbar__actions">
              <button
                type="button"
                className={`tool-button ${wrap ? 'is-active' : ''}`}
                onClick={() => setWrap((value) => !value)}
                title={wrap ? '关闭自动换行' : '开启自动换行'}
                aria-label="切换自动换行"
              >
                <WrapText size={15} />
              </button>
              <button type="button" className="tool-button" onClick={() => void handleReload()} title="重新加载" aria-label="重新加载">
                <RefreshCw size={15} />
              </button>
              <button type="button" className="tool-button" onClick={() => downloadText(activeTab.name, activeTab.content)} title="下载到本机" aria-label="下载到本机">
                <Download size={15} />
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm editor-save-btn"
                disabled={!activeDirty || activeTab.loading || !!activeTab.error}
                onClick={() => void handleSave()}
                title="保存（Ctrl + S）"
              >
                <Save size={14} /> 保存
              </button>
              {activeTab.file.provider === 'github' && (
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  disabled={!activeMount || !commitCount}
                  onClick={openCommitDialog}
                  title={!activeMount ? '仓库尚未挂载' : !commitCount ? '保存改动后即可提交' : `提交 ${activeRepoId} 的 ${commitCount} 项改动`}
                >
                  <GitCommitHorizontal size={14} /> 提交{commitCount ? ` (${commitCount})` : ''}
                </button>
              )}
            </div>
          </div>

          <div className={`editor-workspace editor-workspace--${previewKind ? viewMode : 'code'}`}>
            {activeTab.loading ? (
              <div className="editor-state">
                <LoaderCircle size={26} className="is-spinning" />
                <strong>正在读取 {activeTab.name}…</strong>
                <p>{activeTab.file.provider === 'github' ? '通过 GitHub Git Blobs API 获取文件内容' : '从本地虚拟文件系统加载'}</p>
              </div>
            ) : activeTab.error ? (
              <div className="editor-state editor-state--error">
                <CircleAlert size={28} />
                <strong>无法打开这个文件</strong>
                <p>{activeTab.error}</p>
                <div className="editor-state__actions">
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => void reloadTab(activeTab.id)}><RefreshCw size={14} /> 重试</button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => closeTab(activeTab.id)}>关闭标签</button>
                </div>
              </div>
            ) : (
              <>
                {(viewMode === 'code' || viewMode === 'split' || !previewKind) && (
                  <div className="editor-pane editor-pane--code">
                    <EditorCanvas
                      key={activeTab.id}
                      value={activeTab.content}
                      language={languageForFile(activeTab.name)}
                      theme={theme}
                      wrap={wrap}
                      onChange={(value) => updateContent(activeTab.id, value)}
                      onSave={() => void handleSave()}
                      onCursor={(line, column) => setCursor({ line, column })}
                    />
                  </div>
                )}
                {previewKind && (viewMode === 'split' || viewMode === 'preview') && (
                  <div className={`editor-pane editor-pane--preview ${viewMode === 'preview' ? 'is-full' : ''}`}>
                    <div className="editor-pane__label"><Eye size={13} /> 实时预览</div>
                    {previewKind === 'markdown' ? (
                      <div
                        className="markdown-preview"
                        onClick={(event) => {
                          const anchor = (event.target as Element).closest('a');
                          if (!anchor) return;
                          const href = anchor.getAttribute('href');
                          if (!href) return;
                          event.preventDefault();
                          if (href.startsWith('#')) return;
                          try {
                            window.open(new URL(href, window.location.href).href, '_blank', 'noopener,noreferrer');
                          } catch {
                            // ignore malformed links
                          }
                        }}
                        dangerouslySetInnerHTML={{ __html: previewHtml }}
                      />
                    ) : (
                      <iframe
                        className="html-preview-frame"
                        title={`${activeTab.name} 预览`}
                        sandbox="allow-scripts"
                        srcDoc={activeTab.content}
                      />
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <footer className="editor-statusbar">
            <span>{filePathLabel}</span>
            {activeTab.file.provider === 'github' && (
              <button
                type="button"
                className="editor-status-link"
                onClick={() => {
                  revealInFiles(activeTab.file);
                }}
              >
                在文件中显示
              </button>
            )}
            <span className="editor-statusbar__spacer" />
            {activeTab.savedAt && <span>上次保存 {formatClock(new Date(activeTab.savedAt), true, true)}</span>}
            <span>行 {cursor.line}，列 {cursor.column}</span>
            <span>空格: 2</span>
            <span>UTF-8</span>
            <span>LF</span>
            <span>{languageLabel(activeTab.name)}</span>
          </footer>
        </>
      )}

      <Modal
        open={!!closingTab}
        onClose={() => setClosingTab(null)}
        title="关闭未保存的文件？"
        subtitle={closingTab?.name}
        icon={<CircleAlert size={20} />}
        size="sm"
        footer={(
          <div className="modal-actions-row modal-actions-row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setClosingTab(null)}>取消</button>
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => {
                if (closingTab) closeTab(closingTab.id);
                setClosingTab(null);
              }}
            >
              不保存并关闭
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={async () => {
                if (!closingTab) return;
                const ok = await saveTab(closingTab.id);
                if (ok) {
                  closeTab(closingTab.id);
                  setClosingTab(null);
                } else {
                  notify('保存失败', '请先处理文件错误，再关闭标签。', 'error');
                }
              }}
            >
              保存并关闭
            </button>
          </div>
        )}
      >
        <p className="modal-copy">这个文件有尚未保存的更改。保存到 GitHub 仓库时，改动会进入暂存区，之后仍需执行“提交”。</p>
      </Modal>

      <Modal
        open={commitOpen}
        onClose={() => { if (!commitBusy) setCommitOpen(false); }}
        title="提交改动到 GitHub"
        subtitle={activeMount ? `${activeMount.id} · ${commitCount} 项改动` : ''}
        icon={<GitCommitHorizontal size={21} />}
        size="md"
        footer={(
          <div className="modal-actions-row modal-actions-row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setCommitOpen(false)} disabled={commitBusy}>取消</button>
            <button type="button" className="btn btn--primary" onClick={() => void submitCommit()} disabled={commitBusy || !commitMessage.trim()}>
              {commitBusy ? <LoaderCircle size={15} className="is-spinning" /> : <GitCommitHorizontal size={15} />}
              {commitBusy ? '正在写入 GitHub…' : '提交并推送'}
            </button>
          </div>
        )}
      >
        <div className="commit-form">
          <label className="field">
            <span>提交说明 <em>必填</em></span>
            <input
              value={commitMessage}
              onChange={(event) => { setCommitMessage(event.target.value); setCommitError(''); }}
              onKeyDown={(event) => { if (event.key === 'Enter' && commitMessage.trim()) void submitCommit(); }}
              placeholder="例如：docs: 更新说明文档"
              autoFocus
              spellCheck={false}
            />
          </label>
          <div className="commit-branch-row">
            <label className="field">
              <span>目标分支</span>
              <input value={commitBranch} onChange={(event) => { setCommitBranch(event.target.value); setCommitError(''); }} spellCheck={false} />
            </label>
            <label className={`check-field ${createCommitBranch ? 'is-checked' : ''}`}>
              <input type="checkbox" checked={createCommitBranch} onChange={(event) => setCreateCommitBranch(event.target.checked)} />
              <span><strong>分支不存在时创建</strong><small>从当前分支最新提交分出</small></span>
            </label>
          </div>
          {commitMount && (
            <div className="commit-file-list">
              <div className="commit-file-list__head"><span>该仓库的全部暂存改动</span><span>{commitCount} 项</span></div>
              <div className="commit-file-list__scroll">
                {Object.entries(commitMount.changes).map(([path, content]) => {
                  const tracked = commitMount.tree.some((item) => item.type === 'blob' && item.path === path);
                  const status = content === null ? 'D' : tracked ? 'M' : 'A';
                  return (
                    <div key={path} className="commit-file-row">
                      <span className={`commit-status commit-status--${status}`}>{status}</span>
                      <span className="commit-file-row__path">{path}</span>
                      <span>{status === 'D' ? '删除' : status === 'A' ? '新增' : '修改'}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {commitError && <div className="form-error" role="alert"><CircleAlert size={14} /> {commitError}</div>}
          <div className="notice-box">
            <GitCompareArrows size={16} />
            <p>提交会直接更新目标分支。若目标分支已存在，将基于该分支最新提交创建新 commit；若分支保护拒绝写入，请切换分支。</p>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function GitBranchIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="6" x2="6" y1="3" y2="15" />
      <circle cx="18" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M18 9a9 9 0 0 1-9 9" />
    </svg>
  );
}
