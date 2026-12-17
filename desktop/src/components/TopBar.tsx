import { CircleCheck, SlidersHorizontal } from 'lucide-react';
import { APP_META } from '../lib/appMeta';
import { formatClock } from '../lib/utils';
import { useNow } from '../lib/hooks';
import { useOS } from '../store/os';
import { useGitHub } from '../store/github';
import { BrandMark } from './BrandMark';
import { GithubIcon as Github } from './GithubIcon';

export function TopBar() {
  const settings = useOS((state) => state.settings);
  const activeWindow = useOS((state) => state.windows.find((item) => item.id === state.activeWindowId && !item.minimized));
  const startOpen = useOS((state) => state.startOpen);
  const quickOpen = useOS((state) => state.quickOpen);
  const setStartOpen = useOS((state) => state.setStartOpen);
  const setQuickOpen = useOS((state) => state.setQuickOpen);
  const setGithubModalOpen = useOS((state) => state.setGithubModalOpen);
  const auth = useGitHub((state) => state.auth);
  const mounts = useGitHub((state) => state.mounts);
  const now = useNow();

  const changeCount = Object.values(mounts).reduce((total, mount) => total + Object.keys(mount.changes).length + (mount.pendingCommit ? 1 : 0), 0);
  const activeTitle = activeWindow ? APP_META[activeWindow.appId].title : null;

  return (
    <header className="topbar" role="banner">
      <div className="topbar__left">
        <button
          type="button"
          className={`brand-button ${startOpen ? 'is-active' : ''}`}
          onClick={() => setStartOpen(!startOpen)}
          aria-label="打开开始菜单"
          title="开始"
        >
          <BrandMark size={25} />
          <span className="brand-word">NOVA</span>
        </button>
        <span className="topbar__divider" />
        <div className="topbar__active">
          {activeTitle ? (
            <>
              <span className="topbar__active-dot" />
              <span>{activeTitle}</span>
              {activeWindow && activeWindow.title !== activeTitle && (
                <span className="topbar__window-title">{activeWindow.title}</span>
              )}
            </>
          ) : (
            <span className="topbar__idle">桌面</span>
          )}
        </div>
      </div>

      <div className="topbar__right">
        <button
          type="button"
          className={`topbar-chip github-chip ${auth.connected ? 'is-connected' : ''}`}
          onClick={() => setGithubModalOpen(true)}
          title={auth.connected ? `GitHub：@${auth.login}` : '连接 GitHub'}
        >
          {auth.connected && auth.avatarUrl ? (
            <img className="github-chip__avatar" src={auth.avatarUrl} alt="" referrerPolicy="no-referrer" />
          ) : auth.connected ? (
            <CircleCheck size={15} />
          ) : (
            <Github size={15} />
          )}
          <span className="github-chip__text">
            {auth.connected ? `@${auth.login}` : auth.loading ? '验证中…' : '连接 GitHub'}
          </span>
          {changeCount > 0 && <span className="github-chip__badge" title={`${changeCount} 项待提交改动`}>{changeCount}</span>}
        </button>
        <button
          type="button"
          className={`topbar-icon-button ${quickOpen ? 'is-active' : ''}`}
          onClick={() => setQuickOpen(!quickOpen)}
          aria-label="控制中心"
          title="控制中心"
        >
          <SlidersHorizontal size={16} />
        </button>
        <button
          type="button"
          className={`topbar-clock ${quickOpen ? 'is-active' : ''}`}
          onClick={() => setQuickOpen(!quickOpen)}
          title="日期、时间与控制中心"
        >
          <span className="topbar-clock__time">{formatClock(now, settings.twentyFourHour, settings.showSeconds)}</span>
          <span className="topbar-clock__date">
            {now.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric', weekday: 'short' })}
          </span>
        </button>
      </div>
    </header>
  );
}
