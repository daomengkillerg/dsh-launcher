import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Code2,
  ExternalLink,
  FolderGit2,
  HardDrive,
  Info,
  KeyRound,
  LayoutGrid,
  LogOut,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  Rocket,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  UserRound,
  Zap,
} from 'lucide-react';
import type { AccentId } from '../types';
import { mountPath } from '../lib/path';
import { formatBytes } from '../lib/utils';
import { openPath } from '../lib/openFile';
import { useOS } from '../store/os';
import { useGitHub, buildRepoStats } from '../store/github';
import { useLocalFS } from '../store/fs';
import { WALLPAPERS } from '../components/Wallpaper';
import { ACCENTS } from '../components/QuickSettings';
import { BrandMark } from '../components/BrandMark';
import { GithubIcon as Github } from '../components/GithubIcon';

type SettingsSection = 'appearance' | 'desktop' | 'github' | 'workspace' | 'about';

const SECTIONS: Array<{ id: SettingsSection; label: string; icon: ReactNode; hint: string }> = [
  { id: 'appearance', label: '外观与个性化', icon: <Palette size={17} />, hint: '主题、壁纸与强调色' },
  { id: 'desktop', label: '桌面与性能', icon: <Monitor size={17} />, hint: '动效、时钟与布局' },
  { id: 'github', label: 'GitHub 与仓库', icon: <Github size={17} />, hint: '账户、令牌与挂载点' },
  { id: 'workspace', label: '工作区与存储', icon: <HardDrive size={17} />, hint: '本地文件与用量' },
  { id: 'about', label: '关于 NOVA', icon: <Info size={17} />, hint: '版本与快捷键' },
];

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`toggle ${checked ? 'is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

function SettingRow({
  icon,
  title,
  description,
  children,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="setting-row">
      <div className="setting-row__text">
        {icon && <span className="setting-row__icon">{icon}</span>}
        <div>
          <strong>{title}</strong>
          {description && <p>{description}</p>}
        </div>
      </div>
      <div className="setting-row__control">{children}</div>
    </div>
  );
}

export default function SettingsApp({ windowId }: { windowId: string }) {
  const settings = useOS((state) => state.settings);
  const setSettings = useOS((state) => state.setSettings);
  const setWallpaper = useOS((state) => state.setWallpaper);
  const setAccent = useOS((state) => state.setAccent);
  const launchApp = useOS((state) => state.launchApp);
  const notify = useOS((state) => state.notify);
  const setGithubModalOpen = useOS((state) => state.setGithubModalOpen);
  const winProps = useOS((state) => state.windows.find((item) => item.id === windowId)?.props);
  const auth = useGitHub((state) => state.auth);
  const mounts = useGitHub((state) => state.mounts);
  const disconnect = useGitHub((state) => state.disconnect);
  const refreshRepo = useGitHub((state) => state.refreshRepo);
  const unmountRepo = useGitHub((state) => state.unmountRepo);
  const localFiles = useLocalFS((state) => state.files);
  const resetFS = useLocalFS((state) => state.resetFS);
  const [section, setSection] = useState<SettingsSection>('appearance');
  const [refreshing, setRefreshing] = useState<string | null>(null);

  useEffect(() => {
    const requested = winProps?.section;
    if (requested && SECTIONS.some((item) => item.id === requested)) {
      setSection(requested as SettingsSection);
    }
  }, [winProps?.section, winProps?.navToken]);

  const localUsage = useMemo(() => {
    const entries = Object.entries(localFiles).filter(([, entry]) => entry.type === 'file');
    const bytes = new Blob([JSON.stringify(localFiles)]).size;
    return { files: entries.length, folders: Object.keys(localFiles).length - entries.length, bytes };
  }, [localFiles]);
  const repoUsage = useMemo(() => {
    const bytes = new Blob([JSON.stringify(mounts)]).size;
    const changed = Object.values(mounts).reduce((total, mount) => total + Object.keys(mount.changes).length, 0);
    return { bytes, changed, repos: Object.keys(mounts).length };
  }, [mounts]);

  const refreshAll = async () => {
    for (const mount of Object.values(mounts)) {
      setRefreshing(mount.id);
      try {
        await refreshRepo(mount.id);
      } catch (error) {
        notify('刷新失败', `${mount.id}：${error instanceof Error ? error.message : String(error)}`, 'error');
      }
    }
    setRefreshing(null);
  };

  const unmountAll = () => {
    if (!Object.keys(mounts).length) return;
    if (!window.confirm('确定卸载全部 GitHub 仓库吗？未提交的暂存改动会丢失（已推送到 GitHub 的提交不受影响）。')) return;
    for (const id of Object.keys(mounts)) unmountRepo(id);
  };

  return (
    <div className="settings-app">
      <aside className="settings-sidebar">
        <div className="settings-sidebar__profile">
          <span className="user-avatar user-avatar--lg">{settings.username.slice(0, 1).toUpperCase()}</span>
          <div>
            <strong>{settings.username}</strong>
            <small>{auth.connected ? `@${auth.login}` : '本地账户'}</small>
          </div>
        </div>
        <nav className="settings-nav" aria-label="设置分类">
          {SECTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`settings-nav__item ${section === item.id ? 'is-active' : ''}`}
              onClick={() => setSection(item.id)}
            >
              <span className="settings-nav__icon">{item.icon}</span>
              <span>
                <strong>{item.label}</strong>
                <small>{item.hint}</small>
              </span>
            </button>
          ))}
        </nav>
        <div className="settings-sidebar__foot">
          <BrandMark size={24} />
          <div><strong>NOVA Desk</strong><small>Version 1.0.0</small></div>
        </div>
      </aside>

      <main className="settings-content">
        {section === 'appearance' && (
          <div className="settings-page">
            <header className="settings-page__head">
              <span className="settings-page__eyebrow">PERSONALIZATION</span>
              <h1>外观与个性化</h1>
              <p>让 NOVA 看起来像你的工作台。所有更改即时生效，并会保存在当前浏览器中。</p>
            </header>

            <section className="settings-card">
              <div className="settings-card__head">
                <h2>主题模式</h2>
                <span>控制窗口、菜单与文字的整体明暗</span>
              </div>
              <div className="theme-cards">
                <button
                  type="button"
                  className={`theme-card theme-card--dark ${settings.theme === 'dark' ? 'is-selected' : ''}`}
                  onClick={() => setSettings({ theme: 'dark' })}
                >
                  <div className="theme-card__preview">
                    <span className="theme-card__bar" />
                    <span className="theme-card__window"><i /><i /><i /></span>
                  </div>
                  <div className="theme-card__label"><Moon size={16} /><span><strong>深色</strong><small>专注、沉浸的夜间工作区</small></span>{settings.theme === 'dark' && <Check size={16} />}</div>
                </button>
                <button
                  type="button"
                  className={`theme-card theme-card--light ${settings.theme === 'light' ? 'is-selected' : ''}`}
                  onClick={() => setSettings({ theme: 'light' })}
                >
                  <div className="theme-card__preview">
                    <span className="theme-card__bar" />
                    <span className="theme-card__window"><i /><i /><i /></span>
                  </div>
                  <div className="theme-card__label"><Sun size={16} /><span><strong>浅色</strong><small>清爽、明亮的日间工作区</small></span>{settings.theme === 'light' && <Check size={16} />}</div>
                </button>
              </div>
            </section>

            <section className="settings-card">
              <div className="settings-card__head">
                <h2>桌面壁纸</h2>
                <span>五张手工设计的矢量场景，无外部图片请求</span>
              </div>
              <div className="wallpaper-grid">
                {WALLPAPERS.map((wallpaper) => (
                  <button
                    key={wallpaper.id}
                    type="button"
                    className={`wallpaper-option ${settings.wallpaper === wallpaper.id ? 'is-selected' : ''}`}
                    onClick={() => setWallpaper(wallpaper.id)}
                  >
                    <span className={`wallpaper-thumb wallpaper-thumb--${wallpaper.id}`}>
                      {settings.wallpaper === wallpaper.id && <span className="wallpaper-option__check"><Check size={14} /></span>}
                    </span>
                    <span className="wallpaper-option__label"><strong>{wallpaper.name}</strong><small>{wallpaper.subtitle}</small></span>
                  </button>
                ))}
              </div>
            </section>

            <section className="settings-card">
              <div className="settings-card__head">
                <h2>强调色</h2>
                <span>作用于按钮、选中状态与焦点高亮</span>
              </div>
              <div className="accent-picker">
                {ACCENTS.map((accent) => (
                  <button
                    key={accent.id}
                    type="button"
                    className={`accent-option ${settings.accent === accent.id ? 'is-selected' : ''}`}
                    onClick={() => setAccent(accent.id as AccentId)}
                  >
                    <span className="accent-option__dot" style={{ background: accent.color }}>
                      {settings.accent === accent.id && <Check size={15} />}
                    </span>
                    <span>{accent.name}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="settings-card">
              <div className="settings-card__head">
                <h2>账户显示</h2>
                <span>显示在锁屏、欢迎页和小组件中</span>
              </div>
              <SettingRow icon={<UserRound size={17} />} title="显示名称" description="仅保存在浏览器本地，不会上传">
                <input
                  className="settings-input"
                  value={settings.username}
                  maxLength={24}
                  onChange={(event) => setSettings({ username: event.target.value })}
                  onBlur={(event) => {
                    if (!event.target.value.trim()) setSettings({ username: 'Nova' });
                  }}
                  placeholder="Nova"
                  aria-label="显示名称"
                />
              </SettingRow>
            </section>
          </div>
        )}

        {section === 'desktop' && (
          <div className="settings-page">
            <header className="settings-page__head">
              <span className="settings-page__eyebrow">SYSTEM & PERFORMANCE</span>
              <h1>桌面与性能</h1>
              <p>控制动画、毛玻璃与窗口行为，让体验适配你的设备。</p>
            </header>

            <section className="settings-card">
              <div className="settings-card__head"><h2>性能与动效</h2><span>低配设备建议开启性能模式</span></div>
              <SettingRow icon={<Zap size={17} />} title="性能模式" description="关闭壁纸动画、毛玻璃与大部分过渡，降低 GPU 占用">
                <Toggle checked={settings.performanceMode} onChange={(value) => setSettings({ performanceMode: value })} label="性能模式" />
              </SettingRow>
              <SettingRow icon={<Sparkles size={17} />} title="减少动态效果" description="保留界面反馈，但移除位移动画和壁纸缓慢漂移">
                <Toggle checked={settings.reduceMotion} onChange={(value) => setSettings({ reduceMotion: value })} label="减少动态效果" />
              </SettingRow>
              <SettingRow icon={<Monitor size={17} />} title="24 小时制" description="使用 00:00 – 23:59 的时间格式">
                <Toggle checked={settings.twentyFourHour} onChange={(value) => setSettings({ twentyFourHour: value })} label="24 小时制" />
              </SettingRow>
              <SettingRow icon={<RefreshCw size={17} />} title="顶栏显示秒" description="在顶部状态栏时钟中显示秒数">
                <Toggle checked={settings.showSeconds} onChange={(value) => setSettings({ showSeconds: value })} label="顶栏显示秒" />
              </SettingRow>
            </section>

            <section className="settings-card">
              <div className="settings-card__head"><h2>窗口布局</h2><span>窗口、终端与浏览器状态会在刷新后保留</span></div>
              <SettingRow icon={<LayoutGrid size={17} />} title="重置窗口布局" description="关闭所有窗口，但保留文件、仓库、暂存改动与设置">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => {
                    useOS.setState({ windows: [], activeWindowId: null, startOpen: false, quickOpen: false, paletteOpen: false });
                    notify('窗口布局已重置', '所有窗口已关闭，桌面已清空。', 'success');
                  }}
                >
                  <RotateCcw size={14} /> 重置布局
                </button>
              </SettingRow>
              <SettingRow icon={<LayoutGrid size={17} />} title="整理可见窗口" description="把超出屏幕的窗口重新拉回当前工作区">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => {
                    useOS.getState().ensureWindowsVisible();
                    notify('已整理窗口', '所有窗口已对齐到可见区域。', 'info');
                  }}
                >
                  整理窗口
                </button>
              </SettingRow>
            </section>

            <section className="settings-card shortcuts-card">
              <div className="settings-card__head"><h2>键盘快捷键</h2><span>在桌面任意位置生效</span></div>
              <div className="shortcut-grid">
                <div><kbd>Ctrl</kbd><kbd>Space</kbd><span>全局搜索</span></div>
                <div><kbd>Ctrl</kbd><kbd>Alt</kbd><kbd>T</kbd><span>打开终端</span></div>
                <div><kbd>Alt</kbd><kbd>Tab</kbd><span>切换窗口</span></div>
                <div><kbd>Ctrl</kbd><kbd>S</kbd><span>编辑器保存</span></div>
                <div><kbd>双击标题栏</kbd><span>最大化 / 还原</span></div>
                <div><kbd>拖到屏幕边缘</kbd><span>分屏 / 最大化</span></div>
              </div>
            </section>
          </div>
        )}

        {section === 'github' && (
          <div className="settings-page">
            <header className="settings-page__head">
              <span className="settings-page__eyebrow">GITHUB INTEGRATION</span>
              <h1>GitHub 与仓库</h1>
              <p>账户令牌只保存在当前标签页的 SessionStorage 中，不会进入页面源码或任何仓库。</p>
            </header>

            <section className={`settings-card gh-settings-card ${auth.connected ? 'is-connected' : ''}`}>
              {auth.connected ? (
                <>
                  <div className="gh-profile gh-profile--settings">
                    <div className="gh-avatar">
                      {auth.avatarUrl ? <img src={auth.avatarUrl} alt="" referrerPolicy="no-referrer" /> : <Github size={24} />}
                    </div>
                    <div className="gh-profile__text">
                      <strong>{auth.name || auth.login}</strong>
                      <a href={`https://github.com/${auth.login}`} target="_blank" rel="noreferrer">@{auth.login} <ExternalLink size={11} /></a>
                    </div>
                    <span className="status-pill status-pill--ok"><i /> 已连接</span>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={disconnect}><LogOut size={14} /> 断开</button>
                  </div>
                  <div className="notice-box">
                    <ShieldCheck size={16} />
                    <p>当前会话已授权。刷新页面仍保持连接；关闭标签页后令牌自动清除，新标签页需重新连接。</p>
                  </div>
                </>
              ) : (
                <div className="gh-connect-cta">
                  <div className="gh-connect-cta__icon"><KeyRound size={23} /></div>
                  <div>
                    <strong>连接 GitHub 账户</strong>
                    <p>挂载私有仓库、读写文件、提交改动以及触发 Actions 工作流。</p>
                  </div>
                  <button type="button" className="btn btn--primary" onClick={() => setGithubModalOpen(true)}>
                    <Github size={16} /> 连接 GitHub
                  </button>
                </div>
              )}
            </section>

            <section className="settings-card">
              <div className="settings-card__head">
                <div><h2>已挂载仓库</h2><span>{Object.keys(mounts).length} 个挂载点 · 统一位于 /mnt/github</span></div>
                <div className="settings-card__actions">
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => launchApp('files', { openMount: true, navToken: Date.now() })}>
                    <FolderGit2 size={14} /> 挂载仓库
                  </button>
                  {Object.keys(mounts).length > 0 && (
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => void refreshAll()} disabled={!!refreshing}>
                      <RefreshCw size={14} className={refreshing ? 'is-spinning' : ''} /> 刷新全部
                    </button>
                  )}
                </div>
              </div>
              {Object.keys(mounts).length === 0 ? (
                <div className="settings-empty">
                  <FolderGit2 size={26} />
                  <strong>还没有挂载仓库</strong>
                  <p>公开仓库无需登录，输入 <code>owner/repo</code> 即可挂载。</p>
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => launchApp('files', { openMount: true, navToken: Date.now() })}>
                    去挂载第一个仓库
                  </button>
                </div>
              ) : (
                <div className="repo-settings-list">
                  {Object.values(mounts).map((mount) => {
                    const stats = buildRepoStats(mount);
                    return (
                      <div key={mount.id} className="repo-settings-item">
                        <span className="repo-settings-item__icon"><FolderGit2 size={18} /></span>
                        <div className="repo-settings-item__text">
                          <strong>{mount.id} {mount.private && <em>私有</em>}</strong>
                          <small>{mount.branch} · {stats.files} 个文件 · {stats.changed} 项暂存{stats.pending ? ` · 待推送 ${stats.pending} 个` : ''}</small>
                        </div>
                        <button type="button" className="btn btn--ghost btn--sm" onClick={() => void openPath(mountPath(mount.id))}>
                          打开 <ChevronRight size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          title="刷新仓库"
                          aria-label={`刷新 ${mount.id}`}
                          disabled={refreshing === mount.id}
                          onClick={async () => {
                            setRefreshing(mount.id);
                            try {
                              await refreshRepo(mount.id);
                            } catch (error) {
                              notify('刷新失败', error instanceof Error ? error.message : String(error), 'error');
                            } finally {
                              setRefreshing(null);
                            }
                          }}
                        >
                          <RefreshCw size={15} className={refreshing === mount.id ? 'is-spinning' : ''} />
                        </button>
                        <button
                          type="button"
                          className="icon-button danger-hover"
                          title="卸载仓库"
                          aria-label={`卸载 ${mount.id}`}
                          onClick={() => {
                            if (stats.changed && !window.confirm(`${mount.id} 有 ${stats.changed} 项暂存改动，卸载会丢失这些改动。确定继续吗？`)) return;
                            unmountRepo(mount.id);
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="settings-card">
              <div className="settings-card__head"><h2>Token 权限速查</h2><span>建议使用 Fine-grained Personal Access Token</span></div>
              <div className="permission-grid">
                <div><strong>公开仓库只读</strong><span>不需要 Token</span></div>
                <div><strong>私有仓库 / 提交代码</strong><span>Contents: Read and write<br />Metadata: Read-only</span></div>
                <div><strong>DSH 启动台</strong><span>Actions: Read and write</span></div>
              </div>
            </section>
          </div>
        )}

        {section === 'workspace' && (
          <div className="settings-page">
            <header className="settings-page__head">
              <span className="settings-page__eyebrow">WORKSPACE & STORAGE</span>
              <h1>工作区与存储</h1>
              <p>本地虚拟文件、窗口布局、挂载缓存与暂存改动都保存在当前浏览器的 LocalStorage 中。</p>
            </header>

            <div className="storage-cards">
              <div className="storage-card">
                <span className="storage-card__icon storage-card__icon--mint"><HardDrive size={19} /></span>
                <small>本地文件</small>
                <strong>{localUsage.files} <span>个文件</span></strong>
                <p>{localUsage.folders} 个目录 · {formatBytes(localUsage.bytes)}</p>
              </div>
              <div className="storage-card">
                <span className="storage-card__icon storage-card__icon--violet"><FolderGit2 size={19} /></span>
                <small>GitHub 挂载</small>
                <strong>{repoUsage.repos} <span>个仓库</span></strong>
                <p>{formatBytes(repoUsage.bytes)} 缓存与暂存</p>
              </div>
              <div className="storage-card">
                <span className="storage-card__icon storage-card__icon--amber"><Code2 size={19} /></span>
                <small>待提交改动</small>
                <strong>{repoUsage.changed} <span>项</span></strong>
                <p>切换分支前请先提交或丢弃</p>
              </div>
            </div>

            <section className="settings-card">
              <div className="settings-card__head"><h2>数据管理</h2><span>危险操作只影响当前浏览器中的 NOVA 数据</span></div>
              <SettingRow icon={<RotateCcw size={17} />} title="恢复示例文件" description="重置本地虚拟文件系统为初始示例，不影响 GitHub 仓库或已提交内容">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => {
                    if (!window.confirm('将还原本地虚拟文件系统中的所有文件和文件夹为初始示例，确定继续吗？')) return;
                    resetFS();
                    notify('示例文件已恢复', '本地虚拟文件系统已还原为初始状态。', 'success');
                  }}
                >
                  <RotateCcw size={14} /> 还原示例
                </button>
              </SettingRow>
              <SettingRow icon={<FolderGit2 size={17} />} title="卸载全部仓库" description="移除全部挂载点与本地缓存；未提交的暂存改动会丢失">
                <button type="button" className="btn btn--ghost btn--sm btn--danger" onClick={unmountAll} disabled={!repoUsage.repos}>
                  <Trash2 size={14} /> 全部卸载
                </button>
              </SettingRow>
              <SettingRow icon={<Trash2 size={17} />} title="清除全部 NOVA 本地数据" description="清除本地文件、设置、窗口布局、挂载缓存与登录状态，并恢复首次打开状态">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm btn--danger"
                  onClick={() => {
                    if (!window.confirm('这会清除当前浏览器中所有 NOVA 本地数据（不会删除 GitHub 上的任何内容），并重新加载页面。确定继续吗？')) return;
                    for (const key of Object.keys(localStorage)) {
                      if (key.startsWith('nova-') || key.startsWith('nova.')) localStorage.removeItem(key);
                    }
                    sessionStorage.removeItem('nova.github.token');
                    location.reload();
                  }}
                >
                  清除并重启
                </button>
              </SettingRow>
            </section>
          </div>
        )}

        {section === 'about' && (
          <div className="settings-page">
            <section className="about-hero">
              <div className="about-hero__mark"><BrandMark size={56} /></div>
              <span className="settings-page__eyebrow">ABOUT NOVA DESK</span>
              <h1>桌面级体验，纯静态交付。</h1>
              <p>NOVA Desk 是一个完全运行在浏览器中的桌面工作台。没有 Electron、没有自建后端，构建产物直接托管在 GitHub Pages 上。</p>
              <div className="about-tags">
                <span>React 19</span><span>TypeScript</span><span>Vite</span><span>CodeMirror 6</span><span>xterm.js</span><span>GitHub REST API</span><span>Service Worker</span>
              </div>
            </section>

            <div className="about-grid">
              <div className="about-card">
                <span className="about-card__icon"><Sparkles size={18} /></span>
                <h3>流畅，是设计目标</h3>
                <p>窗口拖拽与缩放直接更新合成层样式，松手才写入状态；CodeMirror、xterm 与浏览器应用按需加载；资源全部同源缓存，无外部字体与 CDN 依赖。</p>
              </div>
              <div className="about-card">
                <span className="about-card__icon"><ShieldCheck size={18} /></span>
                <h3>安全边界清楚</h3>
                <p>GitHub Token 只保存在 SessionStorage。浏览器的直连模式通过 sandbox iframe 隔离；阅读模式去除脚本后再渲染，Markdown 预览经过 DOMPurify 清洗。</p>
              </div>
              <div className="about-card">
                <span className="about-card__icon"><Rocket size={18} /></span>
                <h3>可以自己扩展</h3>
                <p>源码在 <code>desktop/</code>，运行 <code>npm run build</code> 即可重新生成 GitHub Pages 站点。所有应用都在 <code>src/apps</code> 下，可独立增加。</p>
              </div>
              <div className="about-card">
                <span className="about-card__icon"><Info size={18} /></span>
                <h3>已知边界</h3>
                <p>浏览器禁止被 iframe 嵌入的网站无法在直连模式下显示，这是目标站点的安全策略。阅读模式依赖可访问的 CORS 代理，也可在浏览器设置中配置自己的代理。</p>
              </div>
            </div>

            <div className="about-links">
              <a href="https://github.com/daomengkillerg/dsh-launcher" target="_blank" rel="noreferrer" className="about-link">
                <Github size={17} /><span><strong>查看仓库源码</strong><small>daomengkillerg/dsh-launcher</small></span><ArrowUpRight size={15} />
              </a>
              <a href={`${import.meta.env.BASE_URL}legacy.html`} target="_blank" rel="noreferrer" className="about-link">
                <Rocket size={17} /><span><strong>经典 DSH 启动页</strong><small>保留旧版独立入口</small></span><ArrowUpRight size={15} />
              </a>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
