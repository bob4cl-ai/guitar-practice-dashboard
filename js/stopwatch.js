/**
 * Drift-free digital stopwatch displaying MM:SS by default,
 * revealing HH:MM:SS only when elapsed hours > 0 (no fractional seconds).
 * Tracks end-of-day readings for the last 5 days in localStorage (newest first).
 */

const CURRENT_STORAGE_KEY = 'pd_stopwatch_current';
const HISTORY_STORAGE_KEY = 'pd_stopwatch_history';
const MAX_DISPLAY_DAYS = 5;
const MAX_STORED_DAYS = 30;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  return `${y}-${m}-${d}`;
}

function formatShortDate(dateKey) {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatReading(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}`;
  }
  return `${pad2(mins)}:${pad2(secs)}`;
}

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        clean[k] = Math.floor(v);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveHistory(history) {
  try {
    const keys = Object.keys(history).sort((a, b) => b.localeCompare(a)).slice(0, MAX_STORED_DAYS);
    const pruned = {};
    for (const k of keys) pruned[k] = history[k];
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(pruned));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function loadCurrentState() {
  try {
    const raw = localStorage.getItem(CURRENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) &&
      typeof parsed.elapsedMs === 'number' &&
      Number.isFinite(parsed.elapsedMs) &&
      parsed.elapsedMs >= 0
    ) {
      return parsed;
    }
  } catch {
    // Ignore malformed storage
  }
  return null;
}

export function initStopwatch() {
  const paneEl = document.querySelector('.pane-stopwatch');
  const displayWrapEl = document.getElementById('stopwatchDisplayWrap');
  const displayEl = document.getElementById('stopwatchDisplay');
  const hoursGroupEl = document.getElementById('swHoursGroup');
  const hoursColonEl = document.getElementById('swHoursColon');
  const hoursEl = document.getElementById('swHours');
  const minutesEl = document.getElementById('swMinutes');
  const secondsEl = document.getElementById('swSeconds');
  const stateLabelEl = document.getElementById('stopwatchStateLabel');
  const startPauseBtn = document.getElementById('stopwatchStartPauseBtn');
  const startPauseLabel = document.getElementById('stopwatchStartPauseLabel');
  const resetBtn = document.getElementById('stopwatchResetBtn');
  const historyBodyEl = document.getElementById('swHistoryBody');
  const historyEmptyEl = document.getElementById('swHistoryEmpty');

  let history = loadHistory();
  let activeDateKey = getLocalDateKey();
  let running = false;
  let elapsedBeforeMs = 0;
  let startedAtPerf = 0;
  let rafId = null;
  let lastShownSeconds = -1;
  let lastHistorySignature = '';

  // Restore today's elapsed reading or finalize a previous day's reading into history
  const storedCurrent = loadCurrentState();
  if (storedCurrent) {
    const storedSecs = Math.floor(storedCurrent.elapsedMs / 1000);
    if (storedCurrent.date === activeDateKey) {
      elapsedBeforeMs = storedCurrent.elapsedMs;
      if (storedSecs > 0 && storedSecs > (history[activeDateKey] || 0)) {
        history[activeDateKey] = storedSecs;
        saveHistory(history);
      }
    } else if (storedCurrent.date < activeDateKey && storedSecs > 0) {
      history[storedCurrent.date] = Math.max(history[storedCurrent.date] || 0, storedSecs);
      saveHistory(history);
      persistCurrent();
    }
  }

  function getElapsedMs() {
    if (!running) return elapsedBeforeMs;
    return elapsedBeforeMs + (performance.now() - startedAtPerf);
  }

  function persistCurrent() {
    try {
      localStorage.setItem(
        CURRENT_STORAGE_KEY,
        JSON.stringify({
          date: activeDateKey,
          elapsedMs: Math.floor(getElapsedMs()),
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  function recordDayReading(dateKey, totalSeconds) {
    if (totalSeconds <= 0) return false;
    const prev = history[dateKey] || 0;
    if (totalSeconds > prev) {
      history[dateKey] = totalSeconds;
      saveHistory(history);
      return true;
    }
    return false;
  }

  function renderHistory() {
    if (!historyBodyEl) return;
    const todayKey = getLocalDateKey();
    const sortedEntries = Object.entries(history)
      .filter(([, secs]) => secs > 0)
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, MAX_DISPLAY_DAYS);

    const signature = `${todayKey}|${sortedEntries.map(([k, v]) => `${k}:${v}`).join(',')}`;
    if (signature === lastHistorySignature) return;
    lastHistorySignature = signature;

    historyBodyEl.innerHTML = '';
    if (historyEmptyEl) {
      historyEmptyEl.hidden = sortedEntries.length > 0;
    }

    for (const [dateKey, secs] of sortedEntries) {
      const tr = document.createElement('tr');
      if (dateKey === todayKey) tr.classList.add('is-today');

      const tdDate = document.createElement('td');
      tdDate.textContent = formatShortDate(dateKey);

      const tdTime = document.createElement('td');
      tdTime.className = 'col-time';
      tdTime.textContent = formatReading(secs);

      tr.append(tdDate, tdTime);
      historyBodyEl.appendChild(tr);
    }
  }

  function checkDateRollover() {
    const todayKey = getLocalDateKey();
    if (todayKey === activeDateKey) return;

    const finishedSeconds = Math.floor(getElapsedMs() / 1000);
    recordDayReading(activeDateKey, finishedSeconds);

    activeDateKey = todayKey;
    elapsedBeforeMs = 0;
    if (running) {
      startedAtPerf = performance.now();
    } else {
      startedAtPerf = 0;
    }
    lastShownSeconds = -1;
    persistCurrent();
    renderHistory();
  }

  function render() {
    checkDateRollover();
    const totalSeconds = Math.floor(getElapsedMs() / 1000);
    if (totalSeconds !== lastShownSeconds) {
      const hrs = Math.floor(totalSeconds / 3600);
      const mins = Math.floor((totalSeconds % 3600) / 60);
      const secs = totalSeconds % 60;
      const showHours = hrs > 0;

      if (hoursGroupEl) hoursGroupEl.hidden = !showHours;
      if (hoursColonEl) hoursColonEl.hidden = !showHours;
      if (displayWrapEl) displayWrapEl.classList.toggle('has-hours', showHours);

      if (hoursEl) hoursEl.textContent = pad2(hrs);
      if (minutesEl) minutesEl.textContent = pad2(mins);
      if (secondsEl) secondsEl.textContent = pad2(secs);

      const ariaText = showHours
        ? `Elapsed time: ${hrs} ${hrs === 1 ? 'hour' : 'hours'}, ${mins} minutes, ${secs} seconds`
        : `Elapsed time: ${mins} minutes, ${secs} seconds`;
      displayEl.setAttribute('aria-label', ariaText);

      if (totalSeconds > 0) {
        const changed = recordDayReading(activeDateKey, totalSeconds);
        persistCurrent();
        if (changed) renderHistory();
      }

      lastShownSeconds = totalSeconds;
    }
    resetBtn.disabled = !running && elapsedBeforeMs === 0;
  }

  function tick() {
    if (!running) return;
    render();
    rafId = requestAnimationFrame(tick);
  }

  function start() {
    if (running) return;
    checkDateRollover();
    running = true;
    startedAtPerf = performance.now();
    paneEl.classList.add('is-running');
    stateLabelEl.textContent = 'Running';
    stateLabelEl.classList.add('is-running');
    startPauseBtn.setAttribute('aria-pressed', 'true');
    startPauseLabel.textContent = 'Pause';
    render();
    rafId = requestAnimationFrame(tick);
  }

  function pause() {
    if (!running) return;
    elapsedBeforeMs += performance.now() - startedAtPerf;
    running = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    paneEl.classList.remove('is-running');
    stateLabelEl.textContent = 'Paused';
    stateLabelEl.classList.remove('is-running');
    startPauseBtn.setAttribute('aria-pressed', 'false');
    startPauseLabel.textContent = 'Start';
    render();
    persistCurrent();
  }

  function reset() {
    // Preserve today's end-of-day reading before clearing the live display
    const currentSecs = Math.floor(getElapsedMs() / 1000);
    recordDayReading(activeDateKey, currentSecs);

    running = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    elapsedBeforeMs = 0;
    startedAtPerf = 0;
    lastShownSeconds = -1;
    paneEl.classList.remove('is-running');
    stateLabelEl.textContent = 'Ready';
    stateLabelEl.classList.remove('is-running');
    startPauseBtn.setAttribute('aria-pressed', 'false');
    startPauseLabel.textContent = 'Start';
    persistCurrent();
    render();
    renderHistory();
  }

  startPauseBtn.addEventListener('click', () => {
    if (running) {
      pause();
    } else {
      start();
    }
  });

  resetBtn.addEventListener('click', reset);

  // Flush current reading when leaving/hiding the tab and check for midnight rollover
  window.addEventListener('beforeunload', () => {
    const secs = Math.floor(getElapsedMs() / 1000);
    recordDayReading(activeDateKey, secs);
    persistCurrent();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      const secs = Math.floor(getElapsedMs() / 1000);
      recordDayReading(activeDateKey, secs);
      persistCurrent();
    } else {
      checkDateRollover();
      render();
      renderHistory();
    }
  });

  setInterval(() => {
    checkDateRollover();
    renderHistory();
  }, 30000);

  if (elapsedBeforeMs > 0) {
    paneEl.classList.remove('is-running');
    stateLabelEl.textContent = 'Paused';
  }
  render();
  renderHistory();

  return {
    start,
    pause,
    reset,
    isRunning: () => running,
  };
}
