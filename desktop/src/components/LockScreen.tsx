import { useEffect } from 'react';
import { LockKeyholeOpen } from 'lucide-react';
import { formatClock } from '../lib/utils';
import { useNow } from '../lib/hooks';
import { useOS } from '../store/os';
import { Wallpaper } from './Wallpaper';
import { BrandMark } from './BrandMark';

export function LockScreen() {
  const settings = useOS((state) => state.settings);
  const unlock = useOS((state) => state.unlock);
  const now = useNow();
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') unlock();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [unlock]);

  return (
    <div className="lock-screen" onClick={unlock} role="dialog" aria-label="锁屏">
      <div className="lock-screen__bg">
        <Wallpaper id={settings.wallpaper} animate={false} />
      </div>
      <div className="lock-screen__shade" />
      <div className="lock-screen__content">
        <div className="lock-screen__brand">
          <BrandMark size={38} />
          <span>NOVA</span>
        </div>
        <div className="lock-screen__time">{formatClock(now, settings.twentyFourHour, false)}</div>
        <div className="lock-screen__date">
          {now.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}
        </div>
        <div className="lock-screen__user">
          <span className="user-avatar user-avatar--lg">{(settings.username || 'N').slice(0, 1).toUpperCase()}</span>
          <span>{settings.username}</span>
        </div>
        <button type="button" className="lock-unlock-btn" onClick={(event) => { event.stopPropagation(); unlock(); }}>
          <LockKeyholeOpen size={16} /> 点击或按任意键解锁
        </button>
      </div>
      <div className="lock-screen__hint">NOVA Desk · 所有数据都留在这台设备上</div>
    </div>
  );
}
