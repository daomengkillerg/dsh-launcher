import type { Bounds } from '../types';

export const TOPBAR_HEIGHT = 38;
export const DOCK_RESERVED = 92;

export function getWorkArea(): Bounds {
  const vw = typeof window === 'undefined' ? 1440 : window.innerWidth;
  const vh = typeof window === 'undefined' ? 900 : window.innerHeight;
  const mobile = vw < 720;
  const inset = mobile ? 0 : 8;
  const top = TOPBAR_HEIGHT + (mobile ? 0 : 4);
  const bottomReserve = mobile ? 80 : DOCK_RESERVED;
  return {
    x: inset,
    y: top,
    w: Math.max(280, vw - inset * 2),
    h: Math.max(260, vh - top - bottomReserve),
  };
}

export function getMaximizedBounds(): Bounds {
  return getWorkArea();
}

export function getSnapBounds(side: 'left' | 'right'): Bounds {
  const area = getWorkArea();
  const half = Math.floor((area.w - 6) / 2);
  return {
    x: side === 'left' ? area.x : area.x + area.w - half,
    y: area.y,
    w: half,
    h: area.h,
  };
}

export function clampToWorkArea(bounds: Bounds, minW: number, minH: number): Bounds {
  const area = getWorkArea();
  const w = Math.max(Math.min(minW, area.w), Math.min(bounds.w, area.w));
  const h = Math.max(Math.min(minH, area.h), Math.min(bounds.h, area.h));
  const x = Math.min(Math.max(bounds.x, area.x), area.x + area.w - w);
  const y = Math.min(Math.max(bounds.y, area.y), area.y + area.h - h);
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}
