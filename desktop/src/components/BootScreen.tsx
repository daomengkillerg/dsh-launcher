import { BrandMark } from './BrandMark';

export function BootScreen({ leaving }: { leaving: boolean }) {
  return (
    <div className={`boot-screen ${leaving ? 'is-leaving' : ''}`} aria-label="NOVA Desk 正在启动">
      <div className="boot-screen__inner">
        <BrandMark size={74} />
        <div className="boot-screen__name">NOVA</div>
        <div className="boot-screen__sub">Desktop-class workspace</div>
        <div className="boot-screen__bar"><i /></div>
        <div className="boot-screen__caption">正在唤醒你的工作区…</div>
      </div>
    </div>
  );
}
