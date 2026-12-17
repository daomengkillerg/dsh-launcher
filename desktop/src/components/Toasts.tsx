import { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useOS } from '../store/os';
import type { NotificationItem } from '../types';

function ToastItem({ item }: { item: NotificationItem }) {
  const dismiss = useOS((state) => state.dismissNotification);
  useEffect(() => {
    const timer = setTimeout(() => dismiss(item.id), 5200);
    return () => clearTimeout(timer);
  }, [item.id, dismiss]);
  const Icon = item.tone === 'success' ? CheckCircle2
    : item.tone === 'warning' ? AlertTriangle
    : item.tone === 'error' ? XCircle
    : Info;
  return (
    <div className={`toast toast--${item.tone}`} role="status">
      <span className="toast__icon"><Icon size={18} /></span>
      <div className="toast__text">
        <strong>{item.title}</strong>
        {item.body && <p>{item.body}</p>}
        {item.action && item.actionLabel && (
          <button
            type="button"
            className="toast__action"
            onClick={() => {
              item.action?.();
              dismiss(item.id);
            }}
          >
            {item.actionLabel}
          </button>
        )}
      </div>
      <button type="button" className="toast__close" onClick={() => dismiss(item.id)} aria-label="关闭通知">
        <X size={14} />
      </button>
    </div>
  );
}

export function Toasts() {
  const notifications = useOS((state) => state.notifications);
  return (
    <div className="toast-stack" aria-live="polite">
      {notifications.map((item) => <ToastItem key={item.id} item={item} />)}
    </div>
  );
}
