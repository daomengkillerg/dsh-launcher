import { useEffect, useMemo, useRef } from 'react';
import { Check, ChevronRight, Lock, Moon, Palette, Settings2, Sun, Zap } from 'lucide-react';
import type { AccentId } from '../types';
import { formatClock } from '../lib/utils';
import { useNow } from '../lib/hooks';
import { useOS } from '../store/os';
import { useGitHub } from '../store/github';
import { WALLPAPERS } from './Wallpaper';
import { GithubIcon as Github } from './GithubIcon';

export const ACCENTS: Array<{ id: AccentId; name: string; color: string }> = [
  { id: 'mint', name: '薄荷', color: '#62e6c5' },
  { id: 'violet', name: '星云紫', color: '#9b8cff' },
  { id: 'sky', name: '天空蓝', color: '#65b5ff' },
  { id: 'coral', name: '珊瑚', color: '#ff8f7c' },
  { id: 'amber', name: '琥珀', color: '#ffc064' },
];

function buildCalendar(year: number, month: number): Array<{ day: number; current: boolean; key: string }> {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const total = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: 42 }, (_, index) => {
    const day = index - offset + 1;
    return { day, current: day >= 1 && day <= total, key: `${year}-${month}-${index}` };
  });
}

export function QuickSettings() {
  const open = useOS((state) => state.quickOpen);
  const setQuickOpen = useOS((state) => state.setQuickOpen);
  const settings = useOS((state) => state.settings);
  const setSettings = useOS((state) => state.setSettings);
  const setWallpaper = useOS((state) => state.setWallpaper);
  const setAccent = useOS((state) => state.setAccent);
  const lock = useOS((state) => state.lock);
  const launchApp = useOS((state) => state.launchApp);
  const setGithubModalOpen = useOS((state) => state.setGithubModalOpen);
  const auth = useGitHub((state) => state.auth);
  const mounts = useGitHub((state) => state.mounts);
  const now = useNow();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (target.closest('.topbar-icon-button, .topbar-clock')) return;
      setQuickOpen(false);
    };
    window.addEventListener('pointerdown', handlePointer, true);
    return () => window.removeEventListener('pointerdown', handlePointer, true);
  }, [open, setQuickOpen]);

  const calendar = useMemo(() => buildCalendar(now.getFullYear(), now.getMonth()), [now.getFullYear(), now.getMonth()]);

  if (!open) return null;
  const isDark = settings.theme === 'dark';
  const wallpaperIndex = WALLPAPERS.findIndex((item) => item.id === settings.wallpaper);
  const nextWallpaper = WALLPAPERS[(wallpaperIndex + 1) % WALLPAPERS.length];
  const changed = Object.values(mounts).reduce((sum, item) => sum + Object.keys(item.changes).length, 0);
  const today = now.getDate();

  return (
    <aside className="quick-panel" ref={panelRef} role="dialog" aria-label="控制中心">
      <section className="quick-clock">
        <div>
          <div className="quick-clock__time">{formatClock(now, settings.twentyFourHour, false)}</div>
          <div className="quick-clock__date">
            {now.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}
          </div>
        </div>
        <div className="quick-clock__badge"><span className="live-dot" /> 系统运行流畅</div>
      </section>

      <section className="quick-section">
        <div className="quick-section__title">快捷控制</div>
        <div className="quick-toggles">
          <button
            type="button"
            className={`quick-toggle ${isDark ? 'is-on' : ''}`}
            onClick={() => setSettings({ theme: isDark ? 'light' : 'dark' })}
          >
            <span className="quick-toggle__icon">{isDark ? <Moon size={17} /> : <Sun size={17} />}</span>
            <span><strong>{isDark ? '深色外观' : '浅色外观'}</strong><small>点击切换主题</small></span>
          </button>
          <button
            type="button"
            className={`quick-toggle ${settings.performanceMode ? 'is-on' : ''}`}
            onClick={() => setSettings({ performanceMode: !settings.performanceMode })}
          >
            <span className="quick-toggle__icon"><Zap size={17} /></span>
            <span><strong>性能模式</strong><small>{settings.performanceMode ? '已开启 · 动效精简' : '关闭 · 完整视觉效果'}</small></span>
          </button>
          <button
            type="button"
            className="quick-toggle"
            onClick={() => setWallpaper(nextWallpaper.id)}
          >
            <span className="quick-toggle__icon"><Palette size={17} /></span>
            <span><strong>切换壁纸</strong><small>下一张 · {nextWallpaper.name}</small></span>
          </button>
          <button type="button" className="quick-toggle" onClick={lock}>
            <span className="quick-toggle__icon"><Lock size={17} /></span>
            <span><strong>锁定桌面</strong><small>暂时离开工作区</small></span>
          </button>
        </div>
      </section>

      <section className="quick-section quick-section--accent">
        <div className="quick-section__title">强调色</div>
        <div className="accent-row">
          {ACCENTS.map((accent) => (
            <button
              key={accent.id}
              type="button"
              className={`accent-dot ${settings.accent === accent.id ? 'is-selected' : ''}`}
              style={{ background: accent.color }}
              title={accent.name}
              aria-label={`强调色：${accent.name}`}
              onClick={() => setAccent(accent.id)}
            >
              {settings.accent === accent.id && <Check size={13} />}
            </button>
          ))}
        </div>
      </section>

      <section className="quick-calendar">
        <div className="quick-calendar__head">
          <strong>{now.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long' })}</strong>
          <span>周视图</span>
        </div>
        <div className="calendar-grid calendar-grid--weekdays">
          {['一', '二', '三', '四', '五', '六', '日'].map((day) => <span key={day}>{day}</span>)}
        </div>
        <div className="calendar-grid">
          {calendar.map((cell) => (
            <span
              key={cell.key}
              className={`calendar-day ${!cell.current ? 'is-muted' : ''} ${cell.current && cell.day === today ? 'is-today' : ''}`}
            >
              {cell.current ? cell.day : new Date(now.getFullYear(), now.getMonth(), cell.day).getDate()}
            </span>
          ))}
        </div>
      </section>

      <footer className="quick-footer">
        <button
          type="button"
          className="quick-gh-row"
          onClick={() => {
            setQuickOpen(false);
            setGithubModalOpen(true);
          }}
        >
          <Github size={16} />
          <span>
            <strong>{auth.connected ? `GitHub · @${auth.login}` : 'GitHub 未连接'}</strong>
            <small>{auth.connected ? `${Object.keys(mounts).length} 个仓库 · ${changed} 项暂存改动` : '连接后管理私有仓库与提交'}</small>
          </span>
          <ChevronRight size={15} />
        </button>
        <button
          type="button"
          className="icon-button"
          title="打开系统设置"
          aria-label="打开系统设置"
          onClick={() => {
            setQuickOpen(false);
            launchApp('settings');
          }}
        >
          <Settings2 size={17} />
        </button>
      </footer>
    </aside>
  );
}
