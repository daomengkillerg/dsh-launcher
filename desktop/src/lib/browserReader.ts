import DOMPurify from 'dompurify';
import type { BrowserConfig, ReaderResult } from '../types';
import { escapeHtml } from './utils';

export const SEARCH_ENGINES: Record<BrowserConfig['searchEngine'], { label: string; url: string }> = {
  baidu: { label: '百度', url: 'https://www.baidu.com/s?wd=' },
  bing: { label: 'Bing', url: 'https://www.bing.com/search?q=' },
  google: { label: 'Google', url: 'https://www.google.com/search?q=' },
  duckduckgo: { label: 'DuckDuckGo', url: 'https://html.duckduckgo.com/html/?q=' },
};

export const DEFAULT_BROWSER_CONFIG: BrowserConfig = {
  searchEngine: 'baidu',
  proxyTemplate: '',
};

export function normalizeAddress(rawInput: string, engine: BrowserConfig['searchEngine'] = 'baidu'): string {
  const raw = (rawInput || '').trim();
  if (!raw) return 'nova://home';
  if (/^nova:\/\//i.test(raw)) return raw;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^localhost(:\d+)?(\/|$)/i.test(raw)) return `http://${raw}`;
  if (/^[^\s]+\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(raw)) return `https://${raw}`;
  return `${SEARCH_ENGINES[engine].url}${encodeURIComponent(raw)}`;
}

export function isInternalUrl(url: string): boolean {
  return url.startsWith('nova://');
}

export function displayUrl(url: string): string {
  if (isInternalUrl(url)) return url;
  try {
    const parsed = new URL(url);
    const path = parsed.pathname === '/' ? '' : parsed.pathname;
    return `${parsed.hostname}${path}${parsed.search}`.replace(/\/$/, '').slice(0, 90);
  } catch {
    return url.slice(0, 90);
  }
}

export interface ProxyProvider {
  id: string;
  label: string;
  build: (url: string) => string;
  delay?: number;
}

export const BUILTIN_PROXIES: ProxyProvider[] = [
  {
    id: 'allorigins',
    label: 'AllOrigins',
    build: (url) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
    delay: 0,
  },
  {
    id: 'codetabs',
    label: 'CodeTabs',
    build: (url) => `https://api.codetabs.com/v1/proxy/?quest=${encodeURIComponent(url)}`,
    delay: 500,
  },
  {
    id: 'corsproxy',
    label: 'corsproxy.io',
    build: (url) => `https://corsproxy.io/?url=${encodeURIComponent(url)}`,
    delay: 1000,
  },
  {
    id: 'cors-eu',
    label: 'cors.eu.org',
    build: (url) => `https://cors.eu.org/${url}`,
    delay: 1500,
  },
];

export class ReaderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReaderError';
  }
}

export function validateProxyTemplate(template: string): string | null {
  const value = template.trim();
  if (!value) return null;
  if (!value.includes('{url}')) return '代理地址模板必须包含 {url} 占位符';
  if (!/^https:\/\//i.test(value)) return '代理地址必须使用 https://';
  return null;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildProviders(customTemplate: string): ProxyProvider[] {
  const providers: ProxyProvider[] = [];
  const template = customTemplate.trim();
  if (template && !validateProxyTemplate(template)) {
    providers.push({
      id: 'custom',
      label: '自定义代理',
      build: (url) => template.replaceAll('{url}', encodeURIComponent(url)),
      delay: 0,
    });
  }
  const offset = providers.length ? 900 : 0;
  for (const provider of BUILTIN_PROXIES) {
    providers.push({ ...provider, id: `builtin-${provider.id}`, delay: (provider.delay || 0) + offset });
  }
  return providers;
}

async function fetchRawThroughProxy(provider: ProxyProvider, targetUrl: string, signal: AbortSignal): Promise<string> {
  const response = await fetch(provider.build(targetUrl), {
    method: 'GET',
    signal,
    redirect: 'follow',
    headers: { Accept: 'text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.5' },
  });
  if (!response.ok) throw new ReaderError(`${provider.label} 返回 ${response.status}`);
  const text = await response.text();
  const trimmed = text.trim();
  if (!trimmed) throw new ReaderError(`${provider.label} 返回了空内容`);
  if (trimmed.length < 40) throw new ReaderError(`${provider.label} 返回内容过短`);
  if (/^\s*\{.*"(error|message)"\s*:/is.test(trimmed) && !/<html|<body|<h1/i.test(trimmed)) {
    throw new ReaderError(`${provider.label} 返回了错误响应`);
  }
  return text;
}

export async function fetchReaderHtml(
  targetUrl: string,
  customTemplate = '',
  timeoutMs = 9000,
): Promise<{ raw: string; via: string }> {
  if (!/^https?:\/\//i.test(targetUrl)) throw new ReaderError('阅读模式仅支持 http/https 网页');
  const providers = buildProviders(customTemplate);
  const controller = new AbortController();
  const tasks = providers.map((provider) => {
    return (async () => {
      if (provider.delay) await delay(provider.delay);
      if (controller.signal.aborted) throw new ReaderError('cancelled');
      const timer = setTimeout(() => {
        // A shared controller covers all providers; individual timeouts are enforced by the outer race below.
      }, timeoutMs);
      try {
        const raw = await fetchRawThroughProxy(provider, targetUrl, controller.signal);
        return { raw, via: provider.label };
      } finally {
        clearTimeout(timer);
      }
    })();
  });
  const overall = new Promise<never>((_, reject) => {
    setTimeout(() => {
      controller.abort();
      reject(new ReaderError('所有公共代理均响应超时。可在浏览器设置中填写自己的 CORS 代理，或改用直连 / 新标签打开。'));
    }, timeoutMs + 1200);
  });
  try {
    const winner = await Promise.race([Promise.any(tasks), overall]);
    controller.abort();
    return winner;
  } catch (error) {
    controller.abort();
    if (error instanceof ReaderError) throw error;
    if (error instanceof AggregateError) {
      const reasons = error.errors
        .map((item) => (item instanceof Error ? item.message : String(item)))
        .filter((message) => message && message !== 'cancelled');
      const unique = Array.from(new Set(reasons)).slice(0, 3).join('；');
      throw new ReaderError(
        `无法通过公共代理读取该网页${unique ? `（${unique}）` : ''}。静态站点没有自建后端，可改用直连模式、在新标签打开，或在设置中填写自己的 CORS 代理。`,
      );
    }
    throw new ReaderError(error instanceof Error ? error.message : '阅读模式加载失败');
  }
}

const READER_NAV_SCRIPT = `
(function () {
  function send(message) { try { parent.postMessage(Object.assign({ source: 'nova-reader' }, message), '*'); } catch (_) {} }
  document.addEventListener('click', function (event) {
    var anchor = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!anchor) return;
    var raw = anchor.getAttribute('href');
    if (!raw || raw.charAt(0) === '#' || /^javascript:/i.test(raw)) return;
    try {
      var url = new URL(raw, document.baseURI);
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        event.preventDefault();
        send({ type: 'navigate', url: url.href });
      }
    } catch (_) {}
  }, true);
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (data && data.source === 'nova-reader-host' && data.type === 'find') {
      send({ type: 'find-result', found: window.find ? window.find(String(data.text || '')) : false });
    }
  });
  window.addEventListener('error', function () { send({ type: 'notice', message: '页面中的部分内容未能加载。' }); });
})();
`;

function readerCss(dark: boolean): string {
  const bg = dark ? '#0d1322' : '#fbfcff';
  const panel = dark ? '#141d30' : '#ffffff';
  const text = dark ? '#e8eefc' : '#182133';
  const muted = dark ? '#93a4c3' : '#5f6f88';
  const border = dark ? 'rgba(255,255,255,.09)' : 'rgba(18,30,54,.11)';
  const accent = '#4aa8ff';
  return `
    :root { color-scheme: ${dark ? 'dark' : 'light'}; }
    * { box-sizing: border-box; }
    html { background: ${bg}; }
    body { margin: 0; padding: 34px 30px 64px; background: ${bg}; color: ${text};
      font-family: "Segoe UI Variable", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 17px; line-height: 1.78; overflow-wrap: anywhere; }
    main.reader { max-width: 820px; margin: 0 auto; }
    .reader-meta { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: 12px; color: ${muted};
      margin-bottom: 22px; padding-bottom: 16px; border-bottom: 1px solid ${border}; letter-spacing: .02em; }
    .reader-pill { padding: 3px 9px; border-radius: 999px; background: rgba(74,168,255,.13); color: ${accent}; font-weight: 600; }
    h1, h2, h3, h4 { color: ${text}; line-height: 1.3; letter-spacing: -.02em; margin: 1.5em 0 .55em; }
    h1 { font-size: 2.05em; margin-top: .15em; }
    h2 { font-size: 1.45em; padding-bottom: .25em; border-bottom: 1px solid ${border}; }
    h3 { font-size: 1.18em; }
    p { margin: .85em 0; }
    a { color: ${accent}; text-decoration: none; border-bottom: 1px solid rgba(74,168,255,.32); }
    a:hover { border-bottom-color: ${accent}; }
    img, video { max-width: 100%; height: auto; border-radius: 12px; display: block; margin: 1.2em auto; }
    figure { margin: 1.3em 0; } figcaption { color: ${muted}; font-size: 13px; text-align: center; }
    pre { background: ${panel}; border: 1px solid ${border}; border-radius: 12px; padding: 16px 18px; overflow: auto;
      font: 13px/1.65 "JetBrains Mono", "Cascadia Code", Consolas, monospace; }
    code { font-family: "JetBrains Mono", "Cascadia Code", Consolas, monospace; font-size: .9em; background: rgba(127,127,127,.13);
      padding: .12em .38em; border-radius: 5px; }
    pre code { background: none; padding: 0; }
    blockquote { margin: 1.2em 0; padding: .3em 1.1em; border-left: 3px solid ${accent}; color: ${muted}; background: rgba(127,127,127,.06); border-radius: 0 10px 10px 0; }
    table { width: 100%; border-collapse: collapse; margin: 1.2em 0; font-size: .92em; display: block; overflow-x: auto; }
    th, td { border: 1px solid ${border}; padding: 9px 12px; text-align: left; }
    th { background: ${panel}; }
    hr { border: 0; border-top: 1px solid ${border}; margin: 2em 0; }
    ul, ol { padding-left: 1.5em; } li { margin: .35em 0; }
    ::selection { background: rgba(74,168,255,.28); }
    .reader-empty { color: ${muted}; text-align: center; padding: 60px 10px; }
  `;
}

export function buildReaderDocument(
  rawHtml: string,
  finalUrl: string,
  via: string,
  dark = true,
): ReaderResult {
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  const title = (doc.title || doc.querySelector('h1')?.textContent || '').trim().replace(/\s+/g, ' ') || new URL(finalUrl).hostname;
  const candidates = Array.from(doc.querySelectorAll('article, main, [role="main"]'));
  let root: Element = doc.body;
  const longest = candidates
    .map((node) => ({ node, length: (node.textContent || '').trim().length }))
    .sort((a, b) => b.length - a.length)[0];
  if (longest && longest.length > 220) root = longest.node;
  const clone = root.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll('script, style, noscript, template, iframe, frame, object, embed, canvas, svg, nav, aside, footer, header, form, input, button, textarea, select, option, dialog')
    .forEach((node) => node.remove());
  clone.querySelectorAll('*').forEach((node) => {
    for (const attr of Array.from(node.attributes)) {
      const name = attr.name.toLowerCase();
      if (name === 'style' || name === 'class' || name.startsWith('on') || name === 'contenteditable' || name === 'autofocus') {
        node.removeAttribute(attr.name);
      }
    }
  });
  let cleaned = DOMPurify.sanitize(clone.innerHTML, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'frame', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select', 'option', 'meta', 'base', 'link'],
    FORBID_ATTR: ['style', 'srcdoc', 'formaction'],
    ALLOW_DATA_ATTR: false,
  });
  const holder = doc.createElement('div');
  holder.innerHTML = cleaned;
  holder.querySelectorAll('img').forEach((img) => {
    img.setAttribute('loading', 'lazy');
    img.setAttribute('referrerpolicy', 'no-referrer');
    const src = img.getAttribute('src');
    if (src && src.startsWith('http://')) img.setAttribute('src', src.replace(/^http:\/\//i, 'https://'));
  });
  holder.querySelectorAll('a').forEach((anchor) => {
    anchor.setAttribute('rel', 'noopener noreferrer');
  });
  cleaned = holder.innerHTML;
  const text = (clone.textContent || '').replace(/\s+/g, ' ').trim();
  if (!text && !/<img/i.test(cleaned)) {
    throw new ReaderError('代理返回了网页，但没有提取到可读内容。可切换到直连模式或在新标签打开。');
  }
  const safeBase = escapeHtml(finalUrl);
  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<base href="${safeBase}"><title>${escapeHtml(title)}</title><style>${readerCss(dark)}</style></head>
<body><main class="reader"><div class="reader-meta"><span class="reader-pill">阅读模式</span><span>via ${escapeHtml(via)}</span><span>·</span><a href="${safeBase}" data-original="1">${escapeHtml(finalUrl)}</a></div><article>${cleaned || '<p class="reader-empty">此页面没有可显示的正文。</p>'}</article></main><script>${READER_NAV_SCRIPT}</script></body></html>`;
  return { html, title, text: text.slice(0, 6000), via, url: finalUrl };
}

export async function loadReaderPage(
  targetUrl: string,
  customTemplate: string,
  dark: boolean,
): Promise<ReaderResult> {
  const { raw, via } = await fetchReaderHtml(targetUrl, customTemplate);
  return buildReaderDocument(raw, targetUrl, via, dark);
}
