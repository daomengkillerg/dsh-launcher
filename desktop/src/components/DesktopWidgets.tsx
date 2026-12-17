import { ArrowUpRight, FolderGit2, HardDrive, Plus, Wifi } from 'lucide-react';
import { mountPath } from '../lib/path';
import { greetingForHour } from '../lib/utils';
import { useNow } from '../lib/hooks';
import { openPath } from '../lib/openFile';
import { useOS } from '../store/os';
import { useGitHub } from '../store/github';
import { AppIcon } from './AppIcon';
import { GithubIcon as Github } from './GithubIcon';

export function DesktopWidgets() {
  const settings = useOS((state) => state.settings);
  const launchApp = useOS((state) => state.launchApp);
  const setGithubModalOpen = useOS((state) => state.setGithubModalOpen);
  const auth = useGitHub((state) => state.auth);
  const mounts = useGitHub((state) => state.mounts);
  const now = useNow(30_000);

  const mountList = Object.values(mounts);
  const staged = mountList.reduce((total, mount) => total + Object.keys(mount.changes).length, 0);
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
  const primaryMount = mountList[0];
  const dateText = now.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });
  const hour = now.getHours();

  return (
    <aside className="desktop-widgets" aria-label="桌面小组件">
      <section className="widget widget--hello">
        <div className="widget__eyebrow">
          <span className="live-dot" /> {dateText}
        </div>
        <h2>{greetingForHour(hour)}，{settings.username}</h2>
        <p>工作区已就绪，今天想创造点什么？</p>
        <div className="widget-quick-row">
          <button
            type="button"
            className="widget-quick"
            onClick={() => launchApp('browser')}
          >
            <AppIcon appId="browser" size={30} />
            <span><strong>浏览器</strong><small>探索网页</small></span>
          </button>
          <button
            type="button"
            className="widget-quick"
            onClick={() => launchApp('terminal')}
          >
            <AppIcon appId="terminal" size={30} />
            <span><strong>终端</strong><small>敲下命令</small></span>
          </button>
          <button
            type="button"
            className="widget-quick"
            onClick={() => launchApp('files')}
          >
            <AppIcon appId="files" size={30} />
            <span><strong>文件</strong><small>管理工作区</small></span>
          </button>
        </div>
        <div className="widget-stats">
          <span><Wifi size={13} /> {online ? '网络在线' : '离线模式'}</span>
          <span><HardDrive size={13} /> {cores} 核设备</span>
          <span>{mountList.length} 个挂载点</span>
        </div>
      </section>

      <section className="widget widget--github">
        <div className="widget__head">
          <span className="widget__title"><Github size={15} /> GitHub 工作区</span>
          {auth.connected && <span className="status-pill status-pill--ok"><i /> {auth.login}</span>}
        </div>
        {auth.connected ? (
          <div className="widget-gh">
            <div className="widget-gh__identity">
              <div className="gh-avatar gh-avatar--sm">
                {auth.avatarUrl ? <img src={auth.avatarUrl} alt="" referrerPolicy="no-referrer" /> : <Github size={17} />}
              </div>
              <div>
                <strong>{auth.name || auth.login}</strong>
                <p>{mountList.length ? `${mountList.length} 个仓库已挂载 · ${staged} 项暂存改动` : '还没有挂载仓库，从一个项目开始吧'}</p>
              </div>
            </div>
            {primaryMount && (
              <button
                type="button"
                className="widget-repo-row"
                onClick={() => void openPath(mountPath(primaryMount.id))}
                title="打开已挂载仓库"
              >
                <span className="widget-repo-row__icon"><FolderGit2 size={16} /></span>
                <span className="widget-repo-row__text">
                  <strong>{primaryMount.id}</strong>
                  <small>{primaryMount.branch} · {primaryMount.tree.filter((item) => item.type === 'blob').length} 个文件</small>
                </span>
                <ArrowUpRight size={15} />
              </button>
            )}
            <div className="widget-actions">
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => launchApp('files', { openMount: true, navToken: Date.now() })}
              >
                <Plus size={14} /> 挂载仓库
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setGithubModalOpen(true)}
              >
                账户
              </button>
            </div>
          </div>
        ) : (
          <div className="widget-gh widget-gh--guest">
            <p>连接 GitHub 后，可以直接挂载私有仓库、编辑文件并提交到任意分支。</p>
            <div className="widget-actions">
              <button type="button" className="btn btn--primary btn--sm" onClick={() => setGithubModalOpen(true)}>
                <Github size={14} /> 连接 GitHub
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => launchApp('files', { openMount: true, navToken: Date.now() })}
              >
                挂载公开仓库
              </button>
            </div>
          </div>
        )}
      </section>
    </aside>
  );
}
