import { getSnapBounds, getWorkArea } from '../lib/layout';
import { useWorkArea } from '../lib/hooks';
import { useOS } from '../store/os';
import { WindowFrame } from './WindowFrame';

export function WindowManager() {
  const windows = useOS((state) => state.windows);
  const activeWindowId = useOS((state) => state.activeWindowId);
  const snapPreview = useOS((state) => state.snapPreview);
  const area = useWorkArea();
  const preview = snapPreview
    ? snapPreview.side === 'maximize'
      ? getWorkArea()
      : getSnapBounds(snapPreview.side)
    : null;
  // `area` makes this component re-render on resize so the preview always stays in sync.
  void area;

  return (
    <div className="window-layer">
      {preview && snapPreview && (
        <div
          className={`snap-preview snap-preview--${snapPreview.side}`}
          style={{
            transform: `translate3d(${preview.x}px, ${preview.y}px, 0)`,
            width: preview.w,
            height: preview.h,
          }}
        >
          <span>{snapPreview.side === 'maximize' ? '最大化' : snapPreview.side === 'left' ? '左侧分屏' : '右侧分屏'}</span>
        </div>
      )}
      {windows.map((win) => (
        <WindowFrame key={win.id} win={win} active={win.id === activeWindowId && !win.minimized} />
      ))}
    </div>
  );
}
