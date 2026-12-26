import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

const OFFLINE_CORE_ASSETS = [
  '/assets/aistudio/IMG_20261104_124119_d64a7eb4.jpg',
  '/icon.svg',
  '/pwa-192x192.png',
];

function warmOfflineAssets() {
  if (typeof window === 'undefined' || !navigator.onLine || !('caches' in window)) return;
  const conn = (navigator as unknown as { connection?: { saveData?: boolean } }).connection;
  const targets = conn?.saveData
    ? OFFLINE_CORE_ASSETS
    : [...OFFLINE_CORE_ASSETS, '/wasm/libredwg-web.wasm'];

  caches
    .open('app-offline-assets-cache')
    .then(async (cache) => {
      for (const url of targets) {
        try {
          const existing = await cache.match(url);
          if (!existing) {
            await cache.add(url);
          }
        } catch {
          // Ignore individual network/cache errors so startup is never affected
        }
      }
    })
    .catch(() => {});
}

if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    registerSW({
      immediate: true,
      onOfflineReady() {
        warmOfflineAssets();
      },
      onRegisterError() {
        // Avoid crashing the app if the browser blocks SW registration in restricted WebViews
      },
    });
    const scheduleWarm = () => {
      const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback;
      if (typeof ric === 'function') {
        ric(warmOfflineAssets, { timeout: 4000 });
      } else {
        window.setTimeout(warmOfflineAssets, 2500);
      }
    };
    window.addEventListener('load', scheduleWarm, { once: true });
  } else {
    // Clean up any stale dev service worker that can intercept preview auth cookies
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((reg) => {
        if (reg.active?.scriptURL.includes('dev-sw.js') || reg.installing?.scriptURL.includes('dev-sw.js')) {
          reg.unregister().catch(() => {});
        }
      });
    }).catch(() => {});
  }
}

createRoot(document.getElementById('root')!).render(<App />);
