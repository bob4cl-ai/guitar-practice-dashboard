import { initStopwatch } from './stopwatch.js?v=13';
import { initChords } from './chords.js?v=13';
import { initTracks } from './tracks.js?v=13';

const THEME_KEY = 'pd_theme';
const TAB_KEY = 'pd_active_tab';

function initTheme() {
  const html = document.documentElement;
  const metaTheme = document.getElementById('metaThemeColor');
  const toggleBtn = document.getElementById('themeToggleBtn');

  const stored = localStorage.getItem(THEME_KEY);
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const initialTheme = stored === 'light' || stored === 'dark' ? stored : prefersDark ? 'dark' : 'light';

  function applyTheme(theme) {
    html.dataset.theme = theme;
    metaTheme.setAttribute('content', theme === 'dark' ? '#12151B' : '#EFF3FA');
    toggleBtn.setAttribute(
      'aria-label',
      theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
    );
    localStorage.setItem(THEME_KEY, theme);
  }

  applyTheme(initialTheme);

  toggleBtn.addEventListener('click', () => {
    applyTheme(html.dataset.theme === 'dark' ? 'light' : 'dark');
  });
}

function initTabs() {
  const tabs = [
    { btn: document.getElementById('tabChords'), panel: document.getElementById('panelChords'), key: 'chords' },
    { btn: document.getElementById('tabTracks'), panel: document.getElementById('panelTracks'), key: 'tracks' },
  ];
  const indicator = document.getElementById('tabIndicator');

  function activateTab(index, focusTab = false) {
    tabs.forEach((t, i) => {
      const active = i === index;
      t.btn.setAttribute('aria-selected', String(active));
      t.btn.setAttribute('tabindex', active ? '0' : '-1');
      t.panel.hidden = !active;
    });
    indicator.style.transform = `translateX(${index * 100}%)`;
    localStorage.setItem(TAB_KEY, tabs[index].key);
    if (focusTab) {
      tabs[index].btn.focus();
    }
  }

  tabs.forEach((t, idx) => {
    t.btn.addEventListener('click', () => activateTab(idx));
    t.btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        activateTab((idx + 1) % tabs.length, true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        activateTab((idx - 1 + tabs.length) % tabs.length, true);
      }
    });
  });

  const savedTab = localStorage.getItem(TAB_KEY);
  const startIndex = savedTab === 'tracks' ? 1 : 0;
  activateTab(startIndex, false);
}

function initPWA() {
  const installBtn = document.getElementById('installAppBtn');
  let deferredPrompt = null;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    installBtn.hidden = false;
  });

  installBtn.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    try {
      await deferredPrompt.userChoice;
    } finally {
      deferredPrompt = null;
      installBtn.hidden = true;
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installBtn.hidden = true;
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Silently ignore registration issues in restricted environments
      });
    });
  }
}

initTheme();
initTabs();
const stopwatch = initStopwatch();
const autoStartStopwatch = () => stopwatch.start();
initChords({ onStart: autoStartStopwatch });
initTracks({ onStart: autoStartStopwatch });
initPWA();
