
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'

declare global {
  interface Window {
    showEmbedModal?: () => void;
  }
}

// Global error handler to prevent white screen
window.addEventListener('error', (event) => {
  if (event.message.includes('showEmbedModal')) {
    event.preventDefault();
    console.error('Caught showEmbedModal error:', event);
    return;
  }

  console.error('Global runtime error:', {
    message: event.message,
    filename: event.filename,
    line: event.lineno,
    column: event.colno,
    error: event.error,
  });
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('Unhandled promise rejection:', event.reason);
});

if (typeof window !== 'undefined') {
  window.showEmbedModal = window.showEmbedModal ?? (() => {
    console.warn('Fallback window.showEmbedModal called: no embed modal function is currently registered.');
  });

  window.hideEmbedModal = window.hideEmbedModal ?? (() => {
    console.warn('Fallback window.hideEmbedModal called: no embed modal close function is currently registered.');
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((err) => {
      console.warn('Service worker registration failed:', err);
    });
  }
}

try {
  // Remove dark mode class addition
  createRoot(document.getElementById("root")!).render(<App />);
} catch (err) {
  console.error('Fatal error during app initialization:', err);
  const root = document.getElementById('root');
  if (root) {
    root.innerHTML = '<div style="color: red; padding: 20px; font-family: monospace;">App initialization failed. Check console for details.</div>';
  }
}
