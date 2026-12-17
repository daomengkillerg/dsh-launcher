import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  CircleAlert,
  Clock3,
  ExternalLink,
  LoaderCircle,
  Play,
  Rocket,
  ServerCog,
  Settings2,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';
import { dispatchWorkflow, fetchWorkflowRuns, type WorkflowRun } from '../lib/github';
import { sleep } from '../lib/utils';
import { useOS } from '../store/os';
import { useGitHub } from '../store/github';
import { AppIcon } from '../components/AppIcon';
import { GithubIcon as Github } from '../components/GithubIcon';

const WORKFLOW_FILE = 'start-dsh.yml';

function runStatus(run: WorkflowRun): { label: string; tone: 'info' | 'success' | 'warning' | 'error' } {
  if (run.status === 'completed') {
    if (run.conclusion === 'success') return { label: '已完成', tone: 'success' };
    if (run.conclusion === 'failure') return { label: '运行失败', tone: 'error' };
    if (run.conclusion === 'cancelled') return { label: '已取消', tone: 'warning' };
    if (run.conclusion === 'skipped') return { label: '已跳过', tone: 'warning' };
    return { label: run.conclusion || '已结束', tone: 'info' };
  }
  if (run.status === 'in_progress') return { label: '运行中', tone: 'info' };
  if (run.status === 'queued' || run.status === 'waiting' || run.status === 'requested') return { label: '排队中', tone: 'warning' };
  return { label: run.status || '等待中', tone: 'info' };
}

export default function DshApp({ windowId }: { windowId: string }) {
  const winProps = useOS((state) => state.windows.find((item) => item.id === windowId)?.props);
  const setGithubModalOpen = useOS((state) => state.setGithubModalOpen);
  const notify = useOS((state) => state.notify);
  const launchApp = useOS((state) => state.launchApp);
  const auth = useGitHub((state) => state.auth);
  const [owner, setOwner] = useState(String(winProps?.owner || 'daomengkillerg'));
  const [repo, setRepo] = useState(String(winProps?.repo || 'dsh-launcher'));
  const [ref, setRef] = useState(String(winProps?.ref || 'main'));
  const [port, setPort] = useState(String(winProps?.port || '4623'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [statusText, setStatusText] = useState('尚未触发。填写参数后点击“启动 DSH Web”。');
  const [run, setRun] = useState<WorkflowRun | null>(null);
  const notifiedRun = useRef<number | null>(null);

  const cleanOwner = owner.trim();
  const cleanRepo = repo.trim();
  const cleanRef = ref.trim() || 'main';
  const cleanPort = port.trim();
  const actionsUrl = `https://github.com/${cleanOwner || 'OWNER'}/${cleanRepo || 'REPO'}/actions/workflows/${WORKFLOW_FILE}`;
  const workflowUrl = `https://github.com/${cleanOwner || 'OWNER'}/${cleanRepo || 'REPO'}/blob/${encodeURIComponent(cleanRef)}/.github/workflows/${WORKFLOW_FILE}`;

  useEffect(() => {
    if (!run || run.status === 'completed' || !auth.token) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const runs = await fetchWorkflowRuns(cleanOwner, cleanRepo, WORKFLOW_FILE);
        const latest = runs.find((item) => item.id === run.id);
        if (!cancelled && latest) {
          setRun(latest);
          if (latest.status === 'completed') {
            setStatusText(latest.conclusion === 'success' ? '工作流已成功完成，请打开运行页面查看访问说明。' : `工作流已结束：${latest.conclusion || latest.status}`);
          }
        }
      } catch {
        // 后台轮询失败时保留现有状态，下次轮询继续。
      }
    }, 6000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [run?.id, run?.status, auth.token, cleanOwner, cleanRepo]);

  useEffect(() => {
    if (!run || run.status !== 'completed' || notifiedRun.current === run.id) return;
    notifiedRun.current = run.id;
    if (run.conclusion === 'success') {
      notify('DSH 工作流运行完成', '打开运行页面，在 Summary 中查看 cpolar 分配的访问地址。', 'success');
    } else {
      notify('DSH 工作流已结束', `结论：${run.conclusion || run.status}。打开运行页面查看日志。`, run.conclusion === 'failure' ? 'error' : 'warning');
    }
  }, [run, notify]);

  const trigger = async () => {
    setError('');
    if (!auth.connected || !auth.token) {
      setError('请先连接 GitHub 账户。触发 Actions 工作流需要具备 Actions 读写权限的 Token。');
      return;
    }
    if (!/^[A-Za-z0-9_.-]+$/.test(cleanOwner) || !/^[A-Za-z0-9_.-]+$/.test(cleanRepo)) {
      setError('请填写正确的仓库所有者和仓库名。');
      return;
    }
    const portNumber = Number(cleanPort);
    if (!Number.isInteger(portNumber) || portNumber < 1024 || portNumber > 65535) {
      setError('端口必须是 1024 – 65535 之间的整数。');
      return;
    }
    if (!cleanRef) {
      setError('请填写分支名。');
      return;
    }
    setBusy(true);
    setError('');
    setStatusText('正在向 GitHub 发送 workflow_dispatch 请求…');
    let baselineId = 0;
    try {
      const before = await fetchWorkflowRuns(cleanOwner, cleanRepo, WORKFLOW_FILE);
      baselineId = before[0]?.id || 0;
    } catch {
      baselineId = 0;
    }
    try {
      await dispatchWorkflow(cleanOwner, cleanRepo, WORKFLOW_FILE, cleanRef, { dsh_port: cleanPort });
      setStatusText('请求已发送，正在等待 GitHub 分配 runner…');
      let found: WorkflowRun | undefined;
      for (let attempt = 0; attempt < 10; attempt += 1) {
        await sleep(1600);
        const runs = await fetchWorkflowRuns(cleanOwner, cleanRepo, WORKFLOW_FILE);
        found = runs.find((item) => item.id !== baselineId);
        if (found) break;
      }
      if (found) {
        setRun(found);
        setStatusText(found.status === 'completed'
          ? `工作流已结束：${found.conclusion || found.status}`
          : 'Runner 已接单，工作流正在排队或运行中。状态每 6 秒自动更新。');
        notify('DSH 工作流已触发', `${cleanOwner}/${cleanRepo} · ${cleanRef}`, 'success');
      } else {
        setStatusText('请求已发送，但暂未查到新的运行记录。可点击“打开 Actions”查看。');
        notify('已发送启动请求', 'GitHub 可能仍在排队，请稍后在 Actions 页面查看。', 'info');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (/not found|404/i.test(message)) {
        setError(`未找到工作流 ${WORKFLOW_FILE}，请确认仓库、分支存在，且工作流包含 workflow_dispatch 触发器。`);
      } else if (/resource not accessible|403/i.test(message)) {
        setError('当前 Token 没有触发 Actions 的权限（需要 Actions: Read and write 或经典 Token 的 repo + workflow）。');
      } else {
        setError(message);
      }
      setStatusText('触发失败，请根据错误信息检查后重试。');
    } finally {
      setBusy(false);
    }
  };

  const status = run ? runStatus(run) : null;

  return (
    <div className="dsh-app">
      <section className="dsh-hero">
        <div className="dsh-hero__glow" />
        <div className="dsh-hero__main">
          <div className="dsh-hero__title">
            <AppIcon appId="dsh" size={44} />
            <div>
              <span className="dsh-hero__eyebrow">GITHUB ACTIONS · ON DEMAND</span>
              <h1>DSH 启动台</h1>
            </div>
          </div>
          <p>在 GitHub Actions 的临时 Linux runner 上启动 DeepSeek Harness Web，再通过 cpolar 隧道把访问地址带回来。无需常驻服务器。</p>
        </div>
        <div className="dsh-hero__chips">
          <span><Workflow size={14} /> start-dsh.yml</span>
          <span><ServerCog size={14} /> ubuntu-latest</span>
          <span><ShieldCheck size={14} /> 临时环境</span>
        </div>
      </section>

      {!auth.connected && (
        <div className="dsh-banner">
          <CircleAlert size={17} />
          <div><strong>需要连接 GitHub</strong><span>触发工作流需要具备 Actions 权限的 Token；仅浏览仓库不需要。</span></div>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => setGithubModalOpen(true)}>
            <Github size={14} /> 连接账户
          </button>
        </div>
      )}

      <div className="dsh-grid">
        <section className="dsh-card dsh-config">
          <div className="dsh-card__head">
            <div>
              <span className="dsh-card__eyebrow">LAUNCH CONFIG</span>
              <h2>启动配置</h2>
            </div>
            <Settings2 size={18} />
          </div>
          <div className="dsh-form-grid">
            <label className="field">
              <span>仓库所有者</span>
              <input value={owner} onChange={(event) => setOwner(event.target.value)} placeholder="owner" spellCheck={false} />
            </label>
            <label className="field">
              <span>仓库名</span>
              <input value={repo} onChange={(event) => setRepo(event.target.value)} placeholder="repo" spellCheck={false} />
            </label>
            <label className="field">
              <span>分支 / Ref</span>
              <input value={ref} onChange={(event) => setRef(event.target.value)} placeholder="main" spellCheck={false} />
            </label>
            <label className="field">
              <span>DSH Web 端口</span>
              <input value={port} onChange={(event) => setPort(event.target.value.replace(/[^\d]/g, ''))} placeholder="4623" inputMode="numeric" />
            </label>
          </div>
          <div className="dsh-target">
            <span className="dsh-target__icon"><Workflow size={16} /></span>
            <div>
              <strong>{cleanOwner}/{cleanRepo}</strong>
              <small>{cleanRef} · .github/workflows/{WORKFLOW_FILE}</small>
            </div>
            <a href={workflowUrl} target="_blank" rel="noreferrer" title="查看工作流文件"><ExternalLink size={14} /></a>
          </div>
          {error && <div className="form-error" role="alert"><CircleAlert size={14} /> {error}</div>}
          <button type="button" className="btn btn--primary btn--full dsh-start-btn" onClick={() => void trigger()} disabled={busy}>
            {busy ? <LoaderCircle size={17} className="is-spinning" /> : <Play size={16} fill="currentColor" />}
            {busy ? '正在触发并等待 Runner…' : '启动 DSH Web'}
          </button>
          <div className="dsh-config__links">
            <a href={actionsUrl} target="_blank" rel="noreferrer"><Workflow size={14} /> 打开 Actions <ArrowUpRight size={13} /></a>
            <a href={`${import.meta.env.BASE_URL}legacy.html`} target="_blank" rel="noreferrer"><Rocket size={14} /> 经典启动页 <ArrowUpRight size={13} /></a>
            <button type="button" onClick={() => { setOwner('daomengkillerg'); setRepo('dsh-launcher'); setRef('main'); setPort('4623'); setError(''); }}>
              恢复本仓库默认值
            </button>
          </div>
        </section>

        <section className="dsh-card dsh-status">
          <div className="dsh-card__head">
            <div>
              <span className="dsh-card__eyebrow">RUN STATUS</span>
              <h2>运行状态</h2>
            </div>
            {status ? <span className={`status-pill status-pill--${status.tone}`}><i /> {status.label}</span> : <span className="status-pill"><i /> 未启动</span>}
          </div>
          <div className={`dsh-status-box ${run ? `is-${status?.tone}` : ''}`}>
            <span className="dsh-status-box__icon">
              {busy ? <LoaderCircle size={20} className="is-spinning" /> : run ? (status?.tone === 'success' ? <CheckCircle2 size={20} /> : <Clock3 size={20} />) : <Sparkles size={20} />}
            </span>
            <p>{statusText}</p>
          </div>
          {run && (
            <div className="dsh-run">
              <div><span>运行编号</span><strong>#{run.id}</strong></div>
              <div><span>触发事件</span><strong>{run.event || 'workflow_dispatch'}</strong></div>
              <div><span>创建时间</span><strong>{new Date(run.created_at).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</strong></div>
              <a href={run.html_url} target="_blank" rel="noreferrer" className="btn btn--glass btn--sm">
                查看运行与访问地址 <ArrowUpRight size={14} />
              </a>
            </div>
          )}
          <ol className="dsh-steps">
            <li><span>1</span><div><strong>发送 workflow_dispatch</strong><p>使用当前会话的 GitHub Token 触发 {WORKFLOW_FILE}。</p></div></li>
            <li><span>2</span><div><strong>Runner 启动 DSH + cpolar</strong><p>工作流安装 DSH、启动 Web 服务并建立 HTTP 隧道。</p></div></li>
            <li><span>3</span><div><strong>从 Summary 获取地址</strong><p>运行页面会列出公网访问地址；隧道地址由第三方服务分配。</p></div></li>
          </ol>
        </section>
      </div>

      <div className="dsh-notes">
        <div className="dsh-note"><ShieldCheck size={16} /><p><strong>使用边界：</strong>工作流运行在 GitHub 托管的临时 runner 上，Task 结束或达到 GitHub 时长上限后自动回收；请勿在公共 runner 上处理敏感数据。</p></div>
        <div className="dsh-note"><CircleAlert size={16} /><p><strong>关于隧道：</strong>cpolar 免费隧道地址与可用性由服务方决定，若 Summary 未给出地址，请打开运行日志检查；也可在本地终端直接运行 DSH。</p></div>
      </div>
    </div>
  );
}
