import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CircleAlert,
  ExternalLink,
  Globe2,
  Home,
  Info,
  LockKeyhole,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  Sparkles,
  TriangleAlert,
  X,
  Zap,
} from 'lucide-react';
import type { BrowserConfig, BrowserTabMode, ReaderResult } from '../types';
import {
  BUILTIN_PROXIES,
  DEFAULT_BROWSER_CONFIG,
  SEARCH_ENGINES,
  displayUrl,
  isInternalUrl,
  loadReaderPage,
  normalizeAddress,
  validateProxyTemplate,
} from '../lib/browserReader';
import { uid } from '../lib/utils';
import { useOS } from '../store/os';
import { Modal } from '../components/Modal';
import { BrandMark } from '../components/BrandMark';

const CONFIG_KEY = 'nova.browser.config.v1';

function loadBrowserConfig(): BrowserConfig {
  try {
    const saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}') as Partial<BrowserConfig>;
    return {
      searchEngine: saved.searchEngine && saved.searchEngine in SEARCH_ENGINES ? saved.searchEngine : DEFAULT_BROWSER_CONFIG.searchEngine,
      proxyTemplate: typeof saved.proxyTemplate === 'string' ? saved.proxyTemplate : '',
    };
  } catch {
    return { ...DEFAULT_BROWSER_CONFIG };
  }
}

interface ReaderState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  result?: ReaderResult;
  error?: string;
}

interface BrowserTab {
  id: string;
  title: string;
  url: string;
  mode: BrowserTabMode;
  history: string[];
  historyIndex: number;
  reader: ReaderState;
  directLoaded: boolean;
  reloadToken: number;
}

function titleForUrl(url: string): string {
  if (url === 'nova://start' || url === 'nova://home') return '新标签页';
  if (url === 'nova://welcome') return '欢迎使用 NOVA 浏览器';
  if (isInternalUrl(url)) return '页面未找到';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '新标签页';
  }
}

function makeTab(url = 'nova://start'): BrowserTab {
  return {
    id: uid('btab'),
    title: titleForUrl(url),
    url,
    mode: 'direct',
    history: [url],
    historyIndex: 0,
    reader: { status: 'idle' },
    directLoaded: false,
    reloadToken: 0,
  };
}

const QUICK_LINKS = [
  { title: 'NOVA 欢迎页', subtitle: '内置 · 离线可用', url: 'nova://welcome', tone: 'mint', icon: <Sparkles size={19} /> },
  { title: 'Example', subtitle: 'example.com', url: 'https://example.com', tone: 'sky', icon: <Globe2 size={19} /> },
  { title: '百度', subtitle: 'baidu.com', url: 'https://www.baidu.com', tone: 'coral', icon: <Search size={19} /> },
  { title: '菜鸟教程', subtitle: 'runoob.com', url: 'https://www.runoob.com/', tone: 'violet', icon: <BookOpen size={19} /> },
  { title: 'httpbin', subtitle: 'httpbin.org/html', url: 'https://httpbin.org/html', tone: 'amber', icon: <Globe2 size={19} /> },
  { title: '表单演示', subtitle: 'httpbin.org/forms/post', url: 'https://httpbin.org/forms/post', tone: 'pink', icon: <Zap size={19} /> },
];

function InternalStartPage({
  onNavigate,
  engineLabel,
  tabsCount,
}: {
  onNavigate: (urlOrQuery: string) => void;
  engineLabel: string;
  tabsCount: number;
}) {
  const [query, setQuery] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!query.trim()) return;
    onNavigate(query);
    setQuery('');
  };
  return (
    <div className="browser-start">
      <div className="browser-start__aurora" />
      <div className="browser-start__inner">
        <div className="browser-start__brand">
          <BrandMark size={42} />
          <span>NOVA <i>WEB</i></span>
        </div>
        <h1>在桌面里，探索整个互联网。</h1>
        <p className="browser-start__lead">输入网址直达，或输入关键词使用 {engineLabel} 搜索。当前打开了 {tabsCount} 个标签页。</p>
        <form className="browser-searchbox" onSubmit={submit}>
          <Search size={19} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索网页，或输入 example.com…"
            aria-label="搜索或输入网址"
            spellCheck={false}
          />
          <button type="submit">前往</button>
        </form>
        <div className="browser-quicklinks">
          {QUICK_LINKS.map((item) => (
            <button key={item.url} type="button" className={`browser-quicklink browser-quicklink--${item.tone}`} onClick={() => onNavigate(item.url)}>
              <span className="browser-quicklink__icon">{item.icon}</span>
              <span><strong>{item.title}</strong><small>{item.subtitle}</small></span>
              <ArrowRight size={14} />
            </button>
          ))}
        </div>
        <div className="browser-mode-explain">
          <div>
            <span className="browser-mode-explain__icon browser-mode-explain__icon--direct"><Globe2 size={18} /></span>
            <strong>直连 iframe</strong>
            <p>速度快、可交互，适合允许被嵌入的网站。目标站点可通过 X-Frame-Options 或 CSP 拒绝显示。</p>
          </div>
          <div>
            <span className="browser-mode-explain__icon browser-mode-explain__icon--reader"><BookOpen size={18} /></span>
            <strong>阅读模式</strong>
            <p>通过公共 CORS 代理抓取并清洗正文，适合拒绝嵌入的页面。可配置自己的代理以获得更高稳定性。</p>
          </div>
          <div>
            <span className="browser-mode-explain__icon browser-mode-explain__icon--external"><ExternalLink size={18} /></span>
            <strong>新标签打开</strong>
            <p>对登录、视频等复杂站点，一键交给系统浏览器。NOVA 本身仍然是纯静态站点，没有自建代理服务器。</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function InternalWelcomePage({ onNavigate }: { onNavigate: (url: string) => void }) {
  const [clicks, setClicks] = useState(0);
  return (
    <div className="browser-internal-article">
      <article>
        <div className="browser-article__badge"><Sparkles size={14} /> NOVA 内置页面 · 离线可用</div>
        <h1>你的浏览器，正在 NOVA 的桌面里运行。</h1>
        <p className="browser-article__lead">
          这是一张完全由 NOVA 自己渲染的页面，不依赖任何外部网络、代理或第三方服务。它证明内置浏览器即使在断网、公共代理不可用时，也能稳定展示可交互内容。
        </p>
        <div className="browser-article__callout">
          <div>
            <strong>可交互演示</strong>
            <p>点击右侧按钮，计数会立即更新。这是被隔离在桌面里的真实前端交互。</p>
          </div>
          <button type="button" onClick={() => setClicks((value) => value + 1)}>
            点我 +1 <span>{clicks}</span>
          </button>
        </div>
        <h2>选择适合的打开方式</h2>
        <div className="browser-article__grid">
          <div><span><Globe2 size={19} /></span><h3>直连模式</h3><p>地址栏右侧切换为「直连」。目标网页直接进入沙箱 iframe，保留原有样式与交互。若页面为空白，通常是目标站点禁止被嵌入，并非 NOVA 崩溃。</p></div>
          <div><span><BookOpen size={19} /></span><h3>阅读模式</h3><p>切换为「阅读」后，NOVA 依次尝试公共 CORS 代理、提取正文并移除脚本与样式。可以直接点击正文中的链接继续浏览或搜索。</p></div>
          <div><span><ExternalLink size={19} /></span><h3>系统浏览器</h3><p>登录、支付、在线视频等需要完整浏览器能力的站点，点击右上角外部打开图标即可交给系统浏览器访问原网址。</p></div>
        </div>
        <h2>马上试试外部网页</h2>
        <div className="browser-article__actions">
          <button type="button" className="btn btn--primary" onClick={() => onNavigate('https://example.com')}><Globe2 size={15} /> 打开 example.com</button>
          <button type="button" className="btn btn--ghost" onClick={() => onNavigate('https://www.runoob.com/')}><BookOpen size={15} /> 打开菜鸟教程</button>
          <button type="button" className="btn btn--ghost" onClick={() => onNavigate('https://httpbin.org/html')}><Zap size={15} /> 打开 httpbin</button>
        </div>
        <p className="browser-article__small">示例站点能否嵌入取决于它们自己的响应头；在地址栏换一个你常用的网站试试。</p>
      </article>
    </div>
  );
}

export default function BrowserApp({ windowId }: { windowId: string }) {
  const winProps = useOS((state) => state.windows.find((item) => item.id === windowId)?.props);
  const settings = useOS((state) => state.settings);
  const theme = settings.theme;
  const activeWindowId = useOS((state) => state.activeWindowId);
  const setWindowTitle = useOS((state) => state.setWindowTitle);
  const notify = useOS((state) => state.notify);
  const [config, setConfig] = useState<BrowserConfig>(() => loadBrowserConfig());
  const configRef = useRef(config);
  configRef.current = config;
  const [tabs, setTabs] = useState<BrowserTab[]>(() => {
    const initialUrl = typeof winProps?.initialUrl === 'string' ? normalizeAddress(winProps.initialUrl, config.searchEngine) : 'nova://start';
    return [makeTab(initialUrl)];
  });
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const [activeId, setActiveId] = useState(() => tabs[0].id);
  const [address, setAddress] = useState(() => (tabs[0].url.startsWith('nova://') ? '' : tabs[0].url));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftSearchEngine, setDraftSearchEngine] = useState<BrowserConfig['searchEngine']>(config.searchEngine);
  const [draftProxy, setDraftProxy] = useState(config.proxyTemplate);
  const [configError, setConfigError] = useState('');
  const addressRef = useRef<HTMLInputElement>(null);
  const readerFrames = useRef<Record<string, HTMLIFrameElement | null>>({});
  const readerSequence = useRef<Record<string, number>>({});
  const lastNavToken = useRef<unknown>(winProps?.navToken);
  const activeTab = tabs.find((tab) => tab.id === activeId) || tabs[0];
  const activeInternal = isInternalUrl(activeTab.url);

  useEffect(() => {
    setAddress(activeTab.url.startsWith('nova://') ? '' : activeTab.url);
  }, [activeId, activeTab.url]);

  useEffect(() => {
    const label = activeTab.title === '新标签页' ? 'NOVA 浏览器' : `${activeTab.title} — NOVA 浏览器`;
    setWindowTitle(windowId, label);
  }, [activeTab.title, setWindowTitle, windowId]);

  const loadReader = useCallback(async (tabId: string, url: string) => {
    if (isInternalUrl(url)) return;
    const seq = (readerSequence.current[tabId] || 0) + 1;
    readerSequence.current[tabId] = seq;
    setTabs((prev) => prev.map((tab) => tab.id === tabId ? { ...tab, reader: { status: 'loading' }, title: titleForUrl(url) } : tab));
    try {
      const result = await loadReaderPage(url, configRef.current.proxyTemplate, useOS.getState().settings.theme === 'dark');
      if (readerSequence.current[tabId] !== seq) return;
      setTabs((prev) => prev.map((tab) => tab.id === tabId && tab.url === url && tab.mode === 'reader'
        ? { ...tab, reader: { status: 'ready', result }, title: result.title || titleForUrl(url) }
        : tab));
    } catch (error) {
      if (readerSequence.current[tabId] !== seq) return;
      const message = error instanceof Error ? error.message : '阅读模式加载失败';
      setTabs((prev) => prev.map((tab) => tab.id === tabId && tab.url === url && tab.mode === 'reader'
        ? { ...tab, reader: { status: 'error', error: message } }
        : tab));
    }
  }, []);

  const openNewTab = useCallback((url = 'nova://start') => {
    const tab = makeTab(url);
    setTabs((prev) => [...prev, tab]);
    setActiveId(tab.id);
    return tab.id;
  }, []);

  useEffect(() => {
    if (!winProps?.initialUrl || winProps.navToken === lastNavToken.current) return;
    lastNavToken.current = winProps.navToken;
    openNewTab(normalizeAddress(String(winProps.initialUrl), configRef.current.searchEngine));
  }, [winProps?.navToken, winProps?.initialUrl, openNewTab]);

  const go = useCallback((tabId: string, rawInput: string, options: { record?: boolean } = {}) => {
    const input = rawInput.trim();
    if (!input) return;
    const target = isInternalUrl(input) ? input : normalizeAddress(input, configRef.current.searchEngine);
    const current = tabsRef.current.find((tab) => tab.id === tabId);
    if (!current) return;
    const record = options.record !== false;
    let history = current.history;
    let historyIndex = current.historyIndex;
    if (record && target !== current.url) {
      history = [...current.history.slice(0, current.historyIndex + 1), target];
      historyIndex = history.length - 1;
    } else if (target === current.url) {
      history = current.history;
      historyIndex = current.historyIndex;
    }
    const internal = isInternalUrl(target);
    const shouldLoadReader = !internal && current.mode === 'reader';
    setTabs((prev) => prev.map((tab) => tab.id === tabId ? {
      ...tab,
      url: target,
      title: titleForUrl(target),
      history,
      historyIndex,
      directLoaded: false,
      reloadToken: target === current.url ? tab.reloadToken + 1 : tab.reloadToken,
      reader: internal ? { status: 'idle' } : tab.mode === 'reader' ? { status: 'loading' } : { status: 'idle' },
    } : tab));
    if (shouldLoadReader) void loadReader(tabId, target);
  }, [loadReader]);

  const navigateHistory = (tabId: string, delta: -1 | 1) => {
    const tab = tabsRef.current.find((item) => item.id === tabId);
    if (!tab) return;
    const nextIndex = tab.historyIndex + delta;
    if (nextIndex < 0 || nextIndex >= tab.history.length) return;
    const target = tab.history[nextIndex];
    const internal = isInternalUrl(target);
    setTabs((prev) => prev.map((item) => item.id === tabId ? {
      ...item,
      url: target,
      historyIndex: nextIndex,
      title: titleForUrl(target),
      directLoaded: false,
      reader: internal ? { status: 'idle' } : item.mode === 'reader' ? { status: 'loading' } : { status: 'idle' },
    } : item));
    if (!internal && tab.mode === 'reader') void loadReader(tabId, target);
  };

  const changeMode = (tabId: string, mode: BrowserTabMode) => {
    const tab = tabsRef.current.find((item) => item.id === tabId);
    if (!tab || isInternalUrl(tab.url) || tab.mode === mode) return;
    setTabs((prev) => prev.map((item) => item.id === tabId ? {
      ...item,
      mode,
      directLoaded: mode === 'direct' ? false : item.directLoaded,
      reader: mode === 'reader' ? { status: 'loading' } : { status: 'idle' },
    } : item));
    if (mode === 'reader') void loadReader(tabId, tab.url);
  };

  const reload = (tabId: string) => {
    const tab = tabsRef.current.find((item) => item.id === tabId);
    if (!tab || isInternalUrl(tab.url)) return;
    if (tab.mode === 'reader') {
      void loadReader(tabId, tab.url);
    } else {
      setTabs((prev) => prev.map((item) => item.id === tabId ? { ...item, directLoaded: false, reloadToken: item.reloadToken + 1 } : item));
    }
  };

  const closeTab = (tabId: string) => {
    const current = tabsRef.current;
    const index = current.findIndex((tab) => tab.id === tabId);
    if (index < 0) return;
    const remaining = current.filter((tab) => tab.id !== tabId);
    delete readerFrames.current[tabId];
    if (!remaining.length) {
      const fresh = makeTab('nova://start');
      setTabs([fresh]);
      setActiveId(fresh.id);
      return;
    }
    setTabs(remaining);
    if (activeId === tabId) setActiveId(remaining[Math.min(index, remaining.length - 1)].id);
  };

  const openExternal = (url: string) => {
    if (isInternalUrl(url)) return;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const submitAddress = (event: FormEvent) => {
    event.preventDefault();
    if (!address.trim()) return;
    const target = isInternalUrl(address.trim()) ? address.trim() : normalizeAddress(address.trim(), config.searchEngine);
    go(activeTab.id, target, { record: true });
    addressRef.current?.blur();
  };

  const saveConfig = () => {
    const trimmedProxy = draftProxy.trim();
    const proxyError = validateProxyTemplate(trimmedProxy);
    if (proxyError) {
      setConfigError(proxyError);
      return;
    }
    const next: BrowserConfig = { searchEngine: draftSearchEngine, proxyTemplate: trimmedProxy };
    setConfig(next);
    configRef.current = next;
    try { localStorage.setItem(CONFIG_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    setSettingsOpen(false);
    setConfigError('');
    notify('浏览器设置已保存', trimmedProxy ? '阅读模式将优先使用你的自定义代理。' : `默认搜索已切换为 ${SEARCH_ENGINES[next.searchEngine].label}。`, 'success');
    const current = tabsRef.current.find((tab) => tab.id === activeTab.id);
    if (current?.mode === 'reader' && !isInternalUrl(current.url)) void loadReader(current.id, current.url);
  };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { source?: string; type?: string; url?: string; message?: string } | null;
      if (!data || data.source !== 'nova-reader') return;
      const entry = Object.entries(readerFrames.current).find(([, frame]) => frame?.contentWindow === event.source);
      if (!entry) return;
      const [tabId] = entry;
      if (data.type === 'navigate' && typeof data.url === 'string' && /^https?:\/\//i.test(data.url)) {
        go(tabId, data.url, { record: true });
      } else if (data.type === 'notice' && data.message) {
        notify('阅读模式提示', String(data.message), 'info');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [go, notify]);

  useEffect(() => {
    if (activeWindowId !== windowId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        addressRef.current?.focus();
        addressRef.current?.select();
      } else if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 't') {
        event.preventDefault();
        openNewTab();
      } else if ((event.ctrlKey || event.metaKey) && event.key === 'Tab') {
        event.preventDefault();
        const current = tabsRef.current;
        if (current.length > 1) {
          const index = current.findIndex((tab) => tab.id === tabsRef.current.find((item) => item.id === activeId)?.id);
          const nextIndex = (Math.max(0, index) + (event.shiftKey ? -1 : 1) + current.length) % current.length;
          setActiveId(current[nextIndex].id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeWindowId, windowId, activeId, openNewTab]);

  const activeReader = activeTab.reader;
  const engine = SEARCH_ENGINES[config.searchEngine];
  const AddressIcon = activeTab.url.startsWith('nova://')
    ? Sparkles
    : activeTab.url.startsWith('https://')
      ? LockKeyhole
      : activeTab.url.startsWith('http://')
        ? TriangleAlert
        : Search;
  const addressDisplay = activeTab.url.startsWith('nova://') ? activeTab.url : activeTab.url;

  const quickExternal = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const canBack = activeTab.historyIndex > 0;
  const canForward = activeTab.historyIndex < activeTab.history.length - 1;

  return (
    <div className="browser-app">
      <div className="browser-tabs">
        <div className="browser-tabs__scroll" role="tablist" aria-label="浏览器标签页">
          {tabs.map((tab) => {
            const active = tab.id === activeId;
            return (
              <div
                key={tab.id}
                role="tab"
                aria-selected={active}
                tabIndex={0}
                className={`browser-tab ${active ? 'is-active' : ''}`}
                onClick={() => setActiveId(tab.id)}
                onKeyDown={(event) => { if (event.key === 'Enter') setActiveId(tab.id); }}
                title={tab.url}
              >
                <span className="browser-tab__icon">
                  {isInternalUrl(tab.url) ? <Sparkles size={13} /> : tab.mode === 'reader' ? <BookOpen size={13} /> : <Globe2 size={13} />}
                </span>
                <span className="browser-tab__title">{tab.reader.status === 'loading' ? '正在加载…' : tab.title}</span>
                <button
                  type="button"
                  className="browser-tab__close"
                  aria-label={`关闭 ${tab.title}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    closeTab(tab.id);
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
        </div>
        <button type="button" className="browser-tab-add" onClick={() => openNewTab()} title="新建标签页 (Ctrl+T)" aria-label="新建标签页">
          <Plus size={16} />
        </button>
      </div>

      <div className="browser-toolbar">
        <div className="browser-nav-buttons">
          <button type="button" className="tool-button" onClick={() => navigateHistory(activeTab.id, -1)} disabled={!canBack} title="后退" aria-label="后退"><ArrowLeft size={16} /></button>
          <button type="button" className="tool-button" onClick={() => navigateHistory(activeTab.id, 1)} disabled={!canForward} title="前进" aria-label="前进"><ArrowRight size={16} /></button>
          <button type="button" className="tool-button" onClick={() => reload(activeTab.id)} disabled={activeInternal} title="刷新" aria-label="刷新"><RefreshCw size={15} /></button>
          <button type="button" className="tool-button" onClick={() => go(activeTab.id, 'nova://start', { record: true })} title="主页" aria-label="主页"><Home size={16} /></button>
        </div>
        <form className="browser-address" onSubmit={submitAddress}>
          <AddressIcon size={15} className="browser-address__icon" />
          <input
            ref={addressRef}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            onFocus={(event) => event.currentTarget.select()}
            placeholder={`使用 ${engine.label} 搜索，或输入网址…`}
            aria-label="地址栏"
            spellCheck={false}
            autoComplete="off"
          />
          {address && (
            <button type="button" className="browser-address__clear" onClick={() => { setAddress(''); addressRef.current?.focus(); }} aria-label="清空地址栏">
              <X size={13} />
            </button>
          )}
        </form>
        <div className={`browser-mode-switch ${activeInternal ? 'is-disabled' : ''}`} role="group" aria-label="网页渲染模式">
          <button
            type="button"
            className={activeTab.mode === 'direct' && !activeInternal ? 'is-active' : ''}
            disabled={activeInternal}
            onClick={() => changeMode(activeTab.id, 'direct')}
            title="直连模式：通过 iframe 直接加载网页"
          >
            <Globe2 size={13} /> 直连
          </button>
          <button
            type="button"
            className={activeTab.mode === 'reader' && !activeInternal ? 'is-active' : ''}
            disabled={activeInternal}
            onClick={() => changeMode(activeTab.id, 'reader')}
            title="阅读模式：通过 CORS 代理提取正文"
          >
            <BookOpen size={13} /> 阅读
          </button>
        </div>
        <button type="button" className="tool-button" onClick={() => openExternal(activeTab.url)} disabled={activeInternal} title="在系统浏览器中打开" aria-label="在系统浏览器中打开">
          <ExternalLink size={15} />
        </button>
        <button
          type="button"
          className="tool-button"
          title="浏览器设置"
          aria-label="浏览器设置"
          onClick={() => {
            setDraftSearchEngine(config.searchEngine);
            setDraftProxy(config.proxyTemplate);
            setConfigError('');
            setSettingsOpen(true);
          }}
        >
          <Settings2 size={16} />
        </button>
      </div>

      <div className="browser-content">
        {tabs.map((tab) => {
          const hidden = tab.id !== activeId;
          const internal = isInternalUrl(tab.url);
          return (
            <div key={tab.id} className="browser-webview" style={{ display: hidden ? 'none' : 'flex' }} aria-hidden={hidden}>
              {internal ? (
                tab.url === 'nova://start' || tab.url === 'nova://home' ? (
                  <InternalStartPage
                    onNavigate={(input) => go(tab.id, input, { record: true })}
                    engineLabel={engine.label}
                    tabsCount={tabs.length}
                  />
                ) : tab.url === 'nova://welcome' ? (
                  <InternalWelcomePage onNavigate={(url) => go(tab.id, url, { record: true })} />
                ) : (
                  <div className="browser-internal-404">
                    <Sparkles size={38} />
                    <h2>这个内置页面不存在</h2>
                    <p>检查地址是否正确，或者回到 NOVA 起始页继续浏览。</p>
                    <button type="button" className="btn btn--primary" onClick={() => go(tab.id, 'nova://start', { record: true })}>返回起始页</button>
                  </div>
                )
              ) : tab.mode === 'direct' ? (
                <>
                  <div className="browser-frame-wrap">
                    <iframe
                      key={`${tab.id}:${tab.url}:${tab.reloadToken}`}
                      className="browser-frame"
                      src={tab.url}
                      title={tab.title}
                      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals"
                      referrerPolicy="no-referrer"
                      allow="clipboard-read; clipboard-write; fullscreen"
                      onLoad={() => {
                        setTabs((prev) => prev.map((item) => item.id === tab.id ? { ...item, directLoaded: true } : item));
                      }}
                    />
                    {!tab.directLoaded && (
                      <div className="browser-loading-overlay">
                        <span className="browser-loader" />
                        <strong>正在连接 {displayUrl(tab.url)}</strong>
                        <p>直连 iframe · 等待站点响应</p>
                      </div>
                    )}
                  </div>
                  <div className="browser-hintbar">
                    <span><Info size={13} /> 直连模式 · 若页面空白，站点可能禁止 iframe 嵌入</span>
                    <div>
                      <button type="button" onClick={() => changeMode(tab.id, 'reader')}><BookOpen size={12} /> 切换阅读模式</button>
                      <button type="button" onClick={() => quickExternal(tab.url)}><ExternalLink size={12} /> 新标签打开</button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="browser-frame-wrap browser-frame-wrap--reader">
                    {tab.reader.status === 'ready' && tab.reader.result ? (
                      <iframe
                        ref={(element) => { readerFrames.current[tab.id] = element; }}
                        key={`${tab.id}:${tab.url}:${tab.reader.result.via}`}
                        className="browser-frame browser-frame--reader"
                        title={tab.reader.result.title}
                        sandbox="allow-scripts allow-popups"
                        srcDoc={tab.reader.result.html}
                      />
                    ) : tab.reader.status === 'loading' ? (
                      <div className="browser-reader-state">
                        <span className="browser-loader browser-loader--large" />
                        <strong>正在整理 {displayUrl(tab.url)}</strong>
                        <p>尝试通过公共 CORS 代理获取页面，并提取可读正文…</p>
                        <div className="browser-reader-steps"><span>① 抓取 HTML</span><span>② 清洗脚本</span><span>③ 重排正文</span></div>
                      </div>
                    ) : tab.reader.status === 'error' ? (
                      <div className="browser-reader-state browser-reader-state--error">
                        <span className="browser-reader-error-icon"><ShieldAlert size={28} /></span>
                        <strong>阅读模式暂时无法加载</strong>
                        <p>{tab.reader.error || '所有公共代理均不可用。'}</p>
                        <div className="browser-reader-actions">
                          <button type="button" className="btn btn--primary btn--sm" onClick={() => changeMode(tab.id, 'direct')}><Globe2 size={14} /> 改用直连模式</button>
                          <button type="button" className="btn btn--ghost btn--sm" onClick={() => void loadReader(tab.id, tab.url)}><RefreshCw size={14} /> 重试</button>
                          <button type="button" className="btn btn--ghost btn--sm" onClick={() => openExternal(tab.url)}><ExternalLink size={14} /> 在系统浏览器打开</button>
                          <button type="button" className="btn btn--ghost btn--sm" onClick={() => {
                            setDraftSearchEngine(config.searchEngine);
                            setDraftProxy(config.proxyTemplate);
                            setConfigError('');
                            setSettingsOpen(true);
                          }}><Settings2 size={14} /> 配置代理</button>
                        </div>
                        <p className="browser-reader-tip">提示：GitHub Pages 只能托管静态文件，无法内置后端代理。可部署自己的 CORS 代理（如 Cloudflare Worker）并填入设置。</p>
                      </div>
                    ) : (
                      <div className="browser-reader-state">
                        <BookOpen size={28} />
                        <strong>阅读模式尚未加载</strong>
                        <button type="button" className="btn btn--primary btn--sm" onClick={() => void loadReader(tab.id, tab.url)}>开始加载</button>
                      </div>
                    )}
                  </div>
                  <div className="browser-hintbar browser-hintbar--reader">
                    <span>
                      <BookOpen size={13} /> 阅读模式
                      {tab.reader.status === 'ready' && tab.reader.result ? ` · via ${tab.reader.result.via} · ${tab.reader.result.text.length} 字符` : ' · 去脚本正文提取'}
                    </span>
                    <div>
                      <button type="button" onClick={() => quickExternal(tab.url)}><ExternalLink size={12} /> 查看原网页</button>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="浏览器设置"
        subtitle="搜索、直连与阅读模式"
        icon={<Settings2 size={20} />}
        size="md"
        footer={(
          <div className="modal-actions-row modal-actions-row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setSettingsOpen(false)}>取消</button>
            <button type="button" className="btn btn--primary" onClick={saveConfig}>保存设置</button>
          </div>
        )}
      >
        <div className="browser-settings-form">
          <label className="field">
            <span>默认搜索引擎</span>
            <select value={draftSearchEngine} onChange={(event) => setDraftSearchEngine(event.target.value as BrowserConfig['searchEngine'])}>
              {Object.entries(SEARCH_ENGINES).map(([id, item]) => <option key={id} value={id}>{item.label}</option>)}
            </select>
          </label>
          <label className="field">
            <span>自定义 CORS 代理模板 <em>可选</em></span>
            <input
              value={draftProxy}
              onChange={(event) => { setDraftProxy(event.target.value); setConfigError(''); }}
              placeholder="https://your-worker.example/?url={url}"
              spellCheck={false}
            />
          </label>
          {configError && <div className="form-error" role="alert"><CircleAlert size={14} /> {configError}</div>}
          <div className="notice-box">
            <Info size={16} />
            <p>模板必须包含 <code>{'{url}'}</code> 占位符，NOVA 会把目标网址进行 URL 编码后填入。填写后将优先请求你的代理，失败时再并发竞速下面的公共代理。</p>
          </div>
          <div className="browser-proxy-list">
            <div className="browser-proxy-list__label">内置公共代理（按错峰顺序并发尝试）</div>
            {BUILTIN_PROXIES.map((provider, index) => (
              <div key={provider.id} className="browser-proxy-row">
                <span className="browser-proxy-row__dot" />
                <span><strong>{provider.label}</strong><small>{provider.id === 'allorigins' ? 'api.allorigins.win/raw' : provider.id === 'codetabs' ? 'api.codetabs.com/v1/proxy' : provider.id === 'corsproxy' ? 'corsproxy.io' : 'cors.eu.org'}</small></span>
                <em>+{provider.delay || 0} ms</em>
                <span className="browser-proxy-row__order">{index + 1}</span>
              </div>
            ))}
          </div>
          <div className="browser-settings-tip">
            <CheckCircle2 size={15} />
            <p>直连模式不经过任何代理，速度由目标网站决定。对于登录态、视频和强交互应用，建议在系统浏览器中打开。</p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
