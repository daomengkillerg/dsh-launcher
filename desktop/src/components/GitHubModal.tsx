import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, ExternalLink, FolderGit2, KeyRound, LogOut, ShieldCheck, UserRound } from 'lucide-react';
import { Modal } from './Modal';
import { useOS } from '../store/os';
import { useGitHub } from '../store/github';
import { GithubIcon as Github } from './GithubIcon';

export function GitHubModal() {
  const open = useOS((state) => state.githubModalOpen);
  const setOpen = useOS((state) => state.setGithubModalOpen);
  const launchApp = useOS((state) => state.launchApp);
  const auth = useGitHub((state) => state.auth);
  const mounts = useGitHub((state) => state.mounts);
  const connect = useGitHub((state) => state.connect);
  const disconnect = useGitHub((state) => state.disconnect);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    if (open) {
      setError('');
      setToken('');
    }
  }, [open]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!token.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      await connect(token);
      setToken('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '连接失败，请检查 Token 是否正确');
    } finally {
      setBusy(false);
    }
  };

  const mountedCount = Object.keys(mounts).length;

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title={auth.connected ? 'GitHub 账户' : '连接 GitHub'}
      subtitle={auth.connected ? '当前标签页已获得 GitHub API 访问权限' : '挂载私有仓库、提交代码、触发 Actions'}
      icon={<Github size={22} />}
      size="sm"
    >
      {auth.connected ? (
        <div className="gh-account">
          <div className="gh-profile">
            <div className="gh-avatar">
              {auth.avatarUrl ? <img src={auth.avatarUrl} alt="" referrerPolicy="no-referrer" /> : <UserRound size={26} />}
            </div>
            <div className="gh-profile__text">
              <strong>{auth.name || auth.login}</strong>
              <a href={`https://github.com/${auth.login}`} target="_blank" rel="noreferrer">@{auth.login} <ExternalLink size={11} /></a>
            </div>
            <span className="status-pill status-pill--ok"><i /> 已连接</span>
          </div>
          <div className="gh-info-grid">
            <div><span>已挂载仓库</span><strong>{mountedCount}</strong></div>
            <div><span>令牌位置</span><strong>仅当前标签页</strong></div>
            <div><span>令牌类型</span><strong>SessionStorage</strong></div>
          </div>
          <div className="notice-box">
            <ShieldCheck size={16} />
            <p>令牌不会写入仓库、LocalStorage 或页面源码。关闭或刷新到新标签页后需要重新连接。</p>
          </div>
          <div className="modal-actions-row">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                setOpen(false);
                launchApp('files', { openMount: true, navToken: Date.now() });
              }}
            >
              <FolderGit2 size={16} /> 挂载仓库
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => disconnect()}>
              <LogOut size={15} /> 断开连接
            </button>
          </div>
        </div>
      ) : (
        <form className="gh-form" onSubmit={handleSubmit}>
          <div className="gh-intro">
            <div className="gh-intro__icon"><KeyRound size={20} /></div>
            <p>推荐使用 <strong>Fine-grained Personal Access Token</strong>，只授权你需要挂载的仓库。</p>
          </div>
          <label className="field">
            <span>GitHub Token</span>
            <input
              type="password"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="github_pat_… 或 ghp_…"
              autoComplete="off"
              spellCheck={false}
              autoFocus
            />
          </label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button type="submit" className="btn btn--primary btn--full" disabled={busy || !token.trim()}>
            {busy ? <span className="spinner spinner--sm" /> : <Github size={16} />}
            {busy ? '正在验证…' : '连接 GitHub'}
          </button>
          <p className="form-hint">
            只想浏览公开仓库？无需登录，直接在「文件 → 挂载仓库」中输入仓库地址即可。
          </p>
          <button type="button" className="text-link-btn" onClick={() => setShowHelp((value) => !value)}>
            {showHelp ? '收起权限说明' : '需要哪些权限？'} <ArrowRight size={13} className={showHelp ? 'is-rotated' : ''} />
          </button>
          {showHelp && (
            <div className="gh-help">
              <p><strong>只读浏览：</strong>公开仓库不需要 Token。</p>
              <p><strong>读写仓库：</strong>Fine-grained Token 的 Repository permissions → <code>Contents: Read and write</code>，<code>Metadata: Read-only</code>（自动附带）。</p>
              <p><strong>DSH 启动台：</strong>额外需要 <code>Actions: Read and write</code>；经典 Token 则需要 <code>repo</code> 与 <code>workflow</code> 权限。</p>
              <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer" className="inline-link">
                前往 GitHub 创建 Token <ExternalLink size={12} />
              </a>
            </div>
          )}
        </form>
      )}
    </Modal>
  );
}
