import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/base.css';
import './styles/desktop.css';
import './styles/apps.css';
import './styles/browser.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root container not found');
createRoot(container).render(<App />);

const splash = document.getElementById('boot-splash');
if (splash) {
  requestAnimationFrame(() => {
    splash.style.opacity = '0';
    splash.style.visibility = 'hidden';
    window.setTimeout(() => splash.remove(), 520);
  });
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // Offline caching is a progressive enhancement.
    });
  });
}
