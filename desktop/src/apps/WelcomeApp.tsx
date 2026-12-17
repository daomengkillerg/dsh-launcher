import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Compass,
  FolderGit2,
  FolderOpen,
  Rocket,
  ShieldCheck,
  Sparkles,
  SquareTerminal,
  Zap,
} from 'lucide-react';
import { APP_META } from '../lib/appMeta';
import { mountPath } from '../lib/path';
import { greetingForHour } from '../lib/utils';
import { useNow } from '../lib/hooks';
import { openPath } from '../lib/openFile';
import { useOS } from '../store/os';
import { useGitHub } from '../store/github';
import { BrandMark } from '../components/BrandMark';
import { GithubIcon as Github } from '../components/GithubIcon';

export default function WelcomeApp() {
  const settings = useOS((state) => state.settings);
  const launchApp = useOS((state) => state.launchApp);
  const auth = useGitHub((state) => state.auth);
  const mounts = useGitHub((state) => state.mounts);
  const setGithubModalOpen = useOS((state) => state.setGithubModalOpen);
  const now = useNow(60_000);
  const mountList = Object.values(mounts);
  const staged = mountList.reduce((total, item) => total + Object.keys(item.changes).length, 0);
  const greeting = greetingForHour(now.getHours());

  const features = [
    {
      id: 'github',
      icon: <FolderGit2 size={20} />,
      eyebrow: 'GITHUB NATIVE',
      title: '把仓库挂载成磁盘',
      description: '公开仓库免登录只读浏览，连接 Token 后可读写私有仓库。修改先暂存，确认后再提交到任意分支。',
      meta: mountList.length ? `${mountList.length} 个仓库已挂载 · ${staged} 项暂存` : '支持公开 / 私有仓库 · 分支切换 · 提交推送',
      action: () => launchApp('files', { openMount: true, navToken: Date.now() }),
      cta: mountList.length ? '管理仓库' : '挂载第一个仓库',
      tone: 'mint',
    },
    {
      id: 'browser',
      icon: <Compass size={20} />,
      eyebrow: 'WEB BROWSER',
      title: '桌面里的浏览器',
      description: '多标签、地址栏和前进后退一应俱全。支持直连 iframe，也能切换阅读模式提取干净的网页正文。',
      meta: '双渲染模式 · 代理可配置 · 新标签打开兜底',
      action: () => launchApp('browser', { initialUrl: 'nova://start', navToken: Date.now() }),
      cta: '打开浏览器',
      tone: 'sky',
    },
    {
      id: 'editor',
      icon: <Code2 size={20} />,
      eyebrow: 'CODE STUDIO',
      title: '流畅的代码编辑器',
      description: 'CodeMirror 6 驱动，按需加载语言包。支持多标签、语法高亮、Markdown / HTML 实时预览与一键提交。',
      meta: 'JavaScript · TypeScript · Python · Markdown · JSON · HTML / CSS',
      action: () => launchApp('editor'),
      cta: '打开编辑器',
      tone: 'violet',
    },
    {
      id: 'terminal',
      icon: <SquareTerminal size={20} />,
      eyebrow: 'TERMINAL & GIT',
      title: '真干活的终端',
      description: '同一套虚拟文件系统与 GitHub 挂载点。支持 ls、cd、cat、mkdir、git status / commit / push 等常用命令。',
      meta: '输入 help 查看全部命令',
      action: () => launchApp('terminal'),
      cta: '打开终端',
      tone: 'amber',
    },
  ];

  return (
    <div className="welcome-app">
      <section className="welcome-hero">
        <div className="welcome-hero__glow" />
        <div className="welcome-hero__main">
          <div className="welcome-brand-row">
            <BrandMark size={38} />
            <span className="welcome-brand-name">NOVA DESK</span>
            <span className="welcome-version">v1.0</span>
          </div>
          <h1>{greeting}，{settings.username}。</h1>
          <p className="welcome-lead">
            你的浏览器，现在是一台完整的桌面电脑。文件、终端、编辑器、GitHub 与浏览器，在同一个流畅的工作区里协同。
          </p>
          <div className="welcome-hero__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => launchApp('files', { openMount: true, navToken: Date.now() })}
            >
              <FolderGit2 size={16} /> 挂载 GitHub 仓库
            </button>
            <button
              type="button"
              className="btn btn--glass"
              onClick={() => launchApp('browser', { initialUrl: 'nova://start', navToken: Date.now() })}
            >
              <Compass size={16} /> 打开浏览器 <ArrowRight size={14} />
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => void openPath('/home/nova/Desktop/开始使用.md')}
            >
              <Sparkles size={15} /> 阅读上手指南
            </button>
          </div>
        </div>
        <div className="welcome-hero__aside">
          <div className="welcome-orbit">
            <div className="welcome-orbit__ring welcome-orbit__ring--one" />
            <div className="welcome-orbit__ring welcome-orbit__ring--two" />
            <div className="welcome-orbit__core"><Zap size={30} /></div>
            <span className="orbit-dot orbit-dot--one" />
            <span className="orbit-dot orbit-dot--two" />
            <span className="orbit-dot orbit-dot--three" />
          </div>
          <div className="welcome-status-card">
            <div className="welcome-status-row">
              <span><ShieldCheck size={15} /> 纯静态 · 本地优先</span>
              <span className="status-pill status-pill--ok"><i /> 就绪</span>
            </div>
            <div className="welcome-status-grid">
              <div><strong>{mountList.length}</strong><span>仓库挂载</span></div>
              <div><strong>{staged}</strong><span>待提交改动</span></div>
              <div><strong>{auth.connected ? '已连接' : '访客'}</strong><span>GitHub</span></div>
            </div>
          </div>
        </div>
      </section>

      <section className="welcome-features">
        {features.map((feature) => (
          <article key={feature.id} className={`welcome-feature welcome-feature--${feature.tone}`}>
            <div className="welcome-feature__head">
              <span className="welcome-feature__icon">{feature.icon}</span>
              <span className="welcome-feature__eyebrow">{feature.eyebrow}</span>
            </div>
            <h3>{feature.title}</h3>
            <p>{feature.description}</p>
            <div className="welcome-feature__meta"><CheckCircle2 size={13} /> {feature.meta}</div>
            <button type="button" className="welcome-feature__cta" onClick={feature.action}>
              {feature.cta} <ArrowRight size={14} />
            </button>
          </article>
        ))}
      </section>

      <section className="welcome-bottom">
        <div className="welcome-panel welcome-panel--repos">
          <div className="welcome-panel__head">
            <div>
              <span className="welcome-panel__eyebrow">WORKSPACES</span>
              <h3>已挂载的仓库</h3>
            </div>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => launchApp('files', { openMount: true, navToken: Date.now() })}
            >
              {mountList.length ? '管理' : '去挂载'}
            </button>
          </div>
          {mountList.length === 0 ? (
            <div className="welcome-empty-repos">
              <div className="welcome-empty-repos__icon"><FolderOpen size={22} /></div>
              <div>
                <strong>还没有挂载仓库</strong>
                <p>无需 Token 即可挂载公开仓库。试试 <code>daomengkillerg/dsh-launcher</code>，或者连接 GitHub 管理私有项目。</p>
              </div>
              <div className="welcome-empty-repos__actions">
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => launchApp('files', { openMount: true, navToken: Date.now() })}
                >
                  <FolderGit2 size={14} /> 选择仓库
                </button>
                {!auth.connected && (
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setGithubModalOpen(true)}>
                    <Github size={14} /> 连接 GitHub
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="welcome-repo-list">
              {mountList.slice(0, 3).map((mount) => (
                <button
                  key={mount.id}
                  type="button"
                  className="welcome-repo"
                  onClick={() => void openPath(mountPath(mount.id))}
                >
                  <span className="welcome-repo__icon"><FolderGit2 size={18} /></span>
                  <span className="welcome-repo__text">
                    <strong>{mount.id}</strong>
                    <small>{mount.branch} · {mount.tree.filter((item) => item.type === 'blob').length} 个文件{mount.private ? ' · 私有' : ''}</small>
                  </span>
                  <span className="welcome-repo__changes">{Object.keys(mount.changes).length} 项改动</span>
                  <ArrowRight size={15} />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="welcome-panel welcome-panel--shortcuts">
          <span className="welcome-panel__eyebrow">QUICK START</span>
          <h3>三步开始创造</h3>
          <ol className="welcome-steps">
            <li><span>01</span><div><strong>连接或匿名挂载仓库</strong><p>公开仓库无需登录，私有仓库需要 Token。</p></div></li>
            <li><span>02</span><div><strong>打开文件并保存改动</strong><p>保存到 GitHub 仓库时先进入暂存区。</p></div></li>
            <li><span>03</span><div><strong>提交并推送，或打开内置浏览器</strong><p>终端里同样可以完成整套 Git 流程。</p></div></li>
          </ol>
          <button
            type="button"
            className="welcome-guide-link"
            onClick={() => void openPath('/home/nova/Documents/NOVA 使用手册.md')}
          >
            <Rocket size={15} /> 打开完整使用手册 <ArrowRight size={14} />
          </button>
        </div>
      </section>
    </div>
  );
}
