import { useEffect, useState } from 'react';
import { Download, Image as ImageIcon, Maximize, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import type { FileRef } from '../types';
import { formatBytes, downloadUrl } from '../lib/utils';
import { useOS } from '../store/os';

export default function ImageApp({ windowId }: { windowId: string }) {
  const win = useOS((state) => state.windows.find((item) => item.id === windowId));
  const setWindowTitle = useOS((state) => state.setWindowTitle);
  const props = win?.props || {};
  const src = String(props.src || '');
  const name = String(props.name || 'image');
  const mime = String(props.mime || 'image/png');
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setWindowTitle(windowId, `${name} — 图片查看器`);
  }, [name, setWindowTitle, windowId]);

  const clampZoom = (value: number) => Math.min(6, Math.max(0.15, Math.round(value * 100) / 100));

  return (
    <div className="image-app">
      <div className="image-toolbar">
        <div className="image-toolbar__title">
          <span className="image-toolbar__icon"><ImageIcon size={16} /></span>
          <div>
            <strong>{name}</strong>
            <small>{size ? `${size.w} × ${size.h} px` : '正在读取图片…'}</small>
          </div>
        </div>
        <div className="image-toolbar__tools">
          <button type="button" className="tool-button" onClick={() => setZoom((value) => clampZoom(value - 0.2))} title="缩小" aria-label="缩小">
            <ZoomOut size={16} />
          </button>
          <span className="zoom-readout">{Math.round(zoom * 100)}%</span>
          <button type="button" className="tool-button" onClick={() => setZoom((value) => clampZoom(value + 0.2))} title="放大" aria-label="放大">
            <ZoomIn size={16} />
          </button>
          <span className="toolbar-divider" />
          <button type="button" className="tool-button" onClick={() => setRotation((value) => (value + 90) % 360)} title="旋转 90°" aria-label="旋转">
            <RotateCw size={16} />
          </button>
          <button
            type="button"
            className="tool-button"
            onClick={() => {
              setZoom(1);
              setRotation(0);
            }}
            title="适应窗口"
            aria-label="适应窗口"
          >
            <Maximize size={15} />
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => downloadUrl(name, src)}>
            <Download size={14} /> 下载
          </button>
        </div>
      </div>
      <div className="image-stage">
        {failed ? (
          <div className="image-error">
            <ImageIcon size={34} />
            <strong>图片无法解码</strong>
            <p>文件可能已损坏，或使用了浏览器不支持的图片格式。</p>
          </div>
        ) : (
          <img
            src={src}
            alt={name}
            draggable={false}
            onLoad={(event) => {
              const image = event.currentTarget;
              setSize({ w: image.naturalWidth, h: image.naturalHeight });
              setFailed(false);
            }}
            onError={() => setFailed(true)}
            style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }}
          />
        )}
      </div>
      <footer className="image-statusbar">
        <span>{mime}</span>
        <span>缩放 {Math.round(zoom * 100)}%</span>
        <span>旋转 {rotation}°</span>
        <span>{src.startsWith('data:') ? `约 ${formatBytes(Math.round(src.length * 0.75))}` : ''}</span>
      </footer>
    </div>
  );
}
