import { memo, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { Maximize2, Minimize2, Minus, X } from 'lucide-react';
import type { WindowState } from '../types';
import { APP_META } from '../lib/appMeta';
import { clampToWorkArea, getSnapBounds, getWorkArea, TOPBAR_HEIGHT } from '../lib/layout';
import { useWorkArea } from '../lib/hooks';
import { cn } from '../lib/utils';
import { useOS } from '../store/os';
import { AppContent } from '../apps/registry';
import { AppIcon } from './AppIcon';

type SnapSide = 'left' | 'right' | 'maximize';
type ResizeDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

interface WindowFrameProps {
  win: WindowState;
  active: boolean;
}

function snapFromPoint(clientX: number, clientY: number): SnapSide | null {
  if (clientX <= 6) return 'left';
  if (clientX >= window.innerWidth - 6) return 'right';
  if (clientY <= TOPBAR_HEIGHT + 2) return 'maximize';
  return null;
}

export const WindowFrame = memo(function WindowFrame({ win, active }: WindowFrameProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const workArea = useWorkArea();
  const focusWindow = useOS((state) => state.focusWindow);
  const minimizeWindow = useOS((state) => state.minimizeWindow);
  const toggleMaximize = useOS((state) => state.toggleMaximize);
  const closeWindow = useOS((state) => state.closeWindow);

  const meta = APP_META[win.appId];
  const bounds = win.maximized ? workArea : { x: win.x, y: win.y, w: win.w, h: win.h };
  const style: CSSProperties = {
    transform: `translate3d(${bounds.x}px, ${bounds.y}px, 0)`,
    width: `${bounds.w}px`,
    height: `${bounds.h}px`,
    zIndex: win.z,
    display: win.minimized ? 'none' : undefined,
  };

  const applyFrame = (frame: HTMLDivElement, b: { x: number; y: number; w: number; h: number }) => {
    frame.style.transform = `translate3d(${Math.round(b.x)}px, ${Math.round(b.y)}px, 0)`;
    frame.style.width = `${Math.round(b.w)}px`;
    frame.style.height = `${Math.round(b.h)}px`;
  };

  const handleTitlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if ((event.target as Element).closest('button')) return;
    const frame = frameRef.current;
    const titlebar = event.currentTarget;
    if (!frame) return;
    focusWindow(win.id);
    const startX = event.clientX;
    const startY = event.clientY;
    const area = getWorkArea();
    const startMaximized = win.maximized;
    const startBounds = startMaximized ? area : { x: win.x, y: win.y, w: win.w, h: win.h };
    const ratioX = Math.min(1, Math.max(0, (startX - startBounds.x) / Math.max(1, startBounds.w)));
    const offsetY = Math.max(0, Math.min(30, startY - startBounds.y));
    let base = {
      x: win.x,
      y: win.y,
      w: Math.min(win.w || area.w * 0.82, area.w),
      h: Math.min(win.h || area.h * 0.82, area.h),
    };
    let latest = startBounds;
    let started = false;
    let restoredFromMax = !startMaximized;
    let snap: SnapSide | null = null;

    try {
      titlebar.setPointerCapture(event.pointerId);
    } catch {
      // ignore
    }

    const cleanup = () => {
      titlebar.removeEventListener('pointermove', onMove);
      titlebar.removeEventListener('pointerup', onEnd);
      titlebar.removeEventListener('pointercancel', onCancel);
      try {
        titlebar.releasePointerCapture(event.pointerId);
      } catch {
        // ignore
      }
      document.body.classList.remove('is-dragging');
    };

    const onMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!started) {
        if (Math.hypot(dx, dy) < 4) return;
        started = true;
        document.body.classList.add('is-dragging');
      }
      if (startMaximized && !restoredFromMax) {
        restoredFromMax = true;
        const w = Math.min(win.w || area.w * 0.82, area.w);
        const h = Math.min(win.h || area.h * 0.82, area.h);
        base = {
          x: startX - ratioX * w,
          y: startY - offsetY - (startBounds.y - area.y),
          w,
          h,
        };
        useOS.setState((state) => ({
          windows: state.windows.map((item) =>
            item.id === win.id
              ? {
                  ...item,
                  maximized: false,
                  minimized: false,
                  x: Math.round(base.x),
                  y: Math.round(base.y),
                  w: Math.round(base.w),
                  h: Math.round(base.h),
                }
              : item,
          ),
        }));
      }
      const nextX = base.x + dx;
      const nextY = base.y + dy;
      latest = { x: nextX, y: nextY, w: base.w, h: base.h };
      applyFrame(frame, latest);
      const nextSnap = snapFromPoint(moveEvent.clientX, moveEvent.clientY);
      if (nextSnap !== snap) {
        snap = nextSnap;
        useOS.getState().setSnapPreview(snap ? { side: snap } : null);
      }
    };

    const finish = (cancelled: boolean) => {
      cleanup();
      const state = useOS.getState();
      if (cancelled || !started) {
        state.setSnapPreview(null);
        return;
      }
      if (snap === 'left' || snap === 'right') {
        state.snapWindow(win.id, snap);
        return;
      }
      if (snap === 'maximize') {
        useOS.setState((current) => ({
          windows: current.windows.map((item) =>
            item.id === win.id ? { ...item, maximized: true, minimized: false } : item,
          ),
          snapPreview: null,
        }));
        return;
      }
      const clamped = clampToWorkArea(latest, meta.minW, meta.minH);
      state.setWindowBounds(win.id, clamped);
      state.setSnapPreview(null);
    };

    const onEnd = () => finish(false);
    const onCancel = () => finish(true);
    titlebar.addEventListener('pointermove', onMove);
    titlebar.addEventListener('pointerup', onEnd);
    titlebar.addEventListener('pointercancel', onCancel);
  };

  const handleResizeStart = (event: ReactPointerEvent<HTMLDivElement>, dir: ResizeDir) => {
    if (event.button !== 0 || win.maximized) return;
    event.stopPropagation();
    event.preventDefault();
    focusWindow(win.id);
    const handle = event.currentTarget;
    const frame = frameRef.current;
    if (!frame) return;
    const startX = event.clientX;
    const startY = event.clientY;
    const base = { x: win.x, y: win.y, w: win.w, h: win.h };
    const area = getWorkArea();
    let latest = base;
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    document.body.classList.add('is-resizing');

    const cleanup = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onEnd);
      handle.removeEventListener('pointercancel', onEnd);
      try {
        handle.releasePointerCapture(event.pointerId);
      } catch {
        // ignore
      }
      document.body.classList.remove('is-resizing');
    };

    const onMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      let { x, y, w, h } = base;
      if (dir.includes('e')) w = base.w + dx;
      if (dir.includes('s')) h = base.h + dy;
      if (dir.includes('w')) {
        w = base.w - dx;
        x = base.x + dx;
        if (w < meta.minW) {
          w = Math.min(meta.minW, area.w);
          x = base.x + base.w - w;
        }
      }
      if (dir.includes('n')) {
        h = base.h - dy;
        y = base.y + dy;
        if (h < meta.minH) {
          h = Math.min(meta.minH, area.h);
          y = base.y + base.h - h;
        }
      }
      w = Math.max(Math.min(meta.minW, area.w), w);
      h = Math.max(Math.min(meta.minH, area.h), h);
      x = Math.max(area.x, Math.min(x, area.x + area.w - w));
      y = Math.max(area.y, Math.min(y, area.y + area.h - h));
      latest = { x, y, w, h };
      applyFrame(frame, latest);
    };
    const onEnd = () => {
      cleanup();
      useOS.getState().setWindowBounds(win.id, clampToWorkArea(latest, meta.minW, meta.minH));
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onEnd);
    handle.addEventListener('pointercancel', onEnd);
  };

  return (
    <div
      ref={frameRef}
      className={cn('window-frame', active && 'is-active', win.maximized && 'is-maximized')}
      style={style}
      data-app={win.appId}
      role="dialog"
      aria-label={win.title}
      onPointerDownCapture={() => focusWindow(win.id)}
    >
      <header
        className="window-titlebar"
        onPointerDown={handleTitlePointerDown}
        onDoubleClick={(event) => {
          if ((event.target as Element).closest('button')) return;
          toggleMaximize(win.id);
        }}
      >
        <span className="window-titlebar__app-icon"><AppIcon appId={win.appId} size={18} /></span>
        <span className="window-titlebar__title">{win.title}</span>
        <span className="window-titlebar__spacer" />
        <div className="window-controls">
          <button type="button" className="window-control" onClick={() => minimizeWindow(win.id)} title="最小化" aria-label="最小化">
            <Minus size={15} />
          </button>
          <button type="button" className="window-control" onClick={() => toggleMaximize(win.id)} title={win.maximized ? '还原' : '最大化'} aria-label={win.maximized ? '还原' : '最大化'}>
            {win.maximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
          <button type="button" className="window-control window-control--close" onClick={() => closeWindow(win.id)} title="关闭" aria-label="关闭">
            <X size={15} />
          </button>
        </div>
      </header>
      <div className="window-body">
        <AppContent appId={win.appId} windowId={win.id} />
        {!active && <div className="window-inactive-shield" onPointerDown={(event) => { event.preventDefault(); focusWindow(win.id); }} />}
      </div>
      {!win.maximized && (
        <>
          <div className="resize-handle resize-handle--n" onPointerDown={(event) => handleResizeStart(event, 'n')} />
          <div className="resize-handle resize-handle--s" onPointerDown={(event) => handleResizeStart(event, 's')} />
          <div className="resize-handle resize-handle--e" onPointerDown={(event) => handleResizeStart(event, 'e')} />
          <div className="resize-handle resize-handle--w" onPointerDown={(event) => handleResizeStart(event, 'w')} />
          <div className="resize-handle resize-handle--ne" onPointerDown={(event) => handleResizeStart(event, 'ne')} />
          <div className="resize-handle resize-handle--nw" onPointerDown={(event) => handleResizeStart(event, 'nw')} />
          <div className="resize-handle resize-handle--se" onPointerDown={(event) => handleResizeStart(event, 'se')} />
          <div className="resize-handle resize-handle--sw" onPointerDown={(event) => handleResizeStart(event, 'sw')} />
        </>
      )}
    </div>
  );
});
