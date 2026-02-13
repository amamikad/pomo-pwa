const DEFAULTS = {
  workMinutes: 25,
  breakMinutes: 5,
};

const STORAGE_KEYS = {
  settings: 'pomodoroSettingsV1',
  counts: 'pomodoroCountsV1',
  timer: 'pomodoroTimerStateV1',
};

const PHASE = {
  WORK: 'work',
  BREAK: 'break',
};

const appState = {
  workMinutes: DEFAULTS.workMinutes,
  breakMinutes: DEFAULTS.breakMinutes,
  phase: PHASE.WORK,
  isRunning: false,
  endAt: null,
  remainingMs: DEFAULTS.workMinutes * 60 * 1000,
  cycleCompleted: 0,
  sessionCount: 0,
  totalCount: 0,
  todayCount: 0,
  todayDate: '',
  tickTimerId: null,
  toastTimerId: null,
};

const el = {
  phaseLabel: document.getElementById('phaseLabel'),
  cycleLabel: document.getElementById('cycleLabel'),
  timeLabel: document.getElementById('timeLabel'),
  todayCount: document.getElementById('todayCount'),
  sessionCount: document.getElementById('sessionCount'),
  totalCount: document.getElementById('totalCount'),
  toggleBtn: document.getElementById('toggleBtn'),
  toggleIcon: document.getElementById('toggleIcon'),
  resetBtn: document.getElementById('resetBtn'),
  settingsBtn: document.getElementById('settingsBtn'),
  settingsPanel: document.getElementById('settingsPanel'),
  workMinutes: document.getElementById('workMinutes'),
  breakMinutes: document.getElementById('breakMinutes'),
  saveSettingsBtn: document.getElementById('saveSettingsBtn'),
  toast: document.getElementById('toast'),
};

init();

function init() {
  loadSettings();
  loadCounts();
  loadTimerState();
  reconcileTodayCount();
  hydrateSettingsUI();
  render();
  attachEvents();
  registerServiceWorker();

  if (appState.isRunning) {
    startTicking();
  }
}

function attachEvents() {
  el.toggleBtn.addEventListener('click', () => {
    unlockAudio();
    toggleRun();
  });
  el.resetBtn.addEventListener('click', resetTimer);
  el.settingsBtn.addEventListener('click', () => {
    el.settingsPanel.classList.toggle('hidden');
  });
  el.saveSettingsBtn.addEventListener('click', saveSettingsFromUI);

  document.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement) {
      return;
    }
    if (event.code === 'Space') {
      event.preventDefault();
      unlockAudio();
      toggleRun();
    } else if (event.key.toLowerCase() === 'r') {
      resetTimer();
    } else if (event.key.toLowerCase() === 's') {
      el.settingsPanel.classList.toggle('hidden');
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && appState.isRunning) {
      runTick();
    }
  });
}

function saveSettingsFromUI() {
  const work = clampInt(el.workMinutes.value, 1, 99, appState.workMinutes);
  const rest = clampInt(el.breakMinutes.value, 1, 99, appState.breakMinutes);

  appState.workMinutes = work;
  appState.breakMinutes = rest;
  persistSettings();

  if (!appState.isRunning) {
    appState.remainingMs = getPhaseDurationMs(appState.phase);
  }

  persistTimerState();
  render();
  showToast('設定を保存しました');
}

function toggleRun() {
  if (appState.isRunning) {
    pauseTimer();
    return;
  }

  const now = Date.now();
  appState.isRunning = true;
  appState.endAt = now + appState.remainingMs;
  persistTimerState();
  ensureNotificationPermission();
  startTicking();
  render();
}

function pauseTimer() {
  appState.isRunning = false;
  appState.remainingMs = Math.max(0, appState.endAt - Date.now());
  appState.endAt = null;
  stopTicking();
  persistTimerState();
  render();
}

function resetTimer() {
  appState.isRunning = false;
  appState.phase = PHASE.WORK;
  appState.endAt = null;
  appState.remainingMs = appState.workMinutes * 60 * 1000;
  stopTicking();
  persistTimerState();
  render();
}

function startTicking() {
  stopTicking();
  appState.tickTimerId = window.setInterval(runTick, 250);
  runTick();
}

function stopTicking() {
  if (appState.tickTimerId) {
    clearInterval(appState.tickTimerId);
    appState.tickTimerId = null;
  }
}

function runTick() {
  if (!appState.isRunning || !appState.endAt) {
    return;
  }

  const now = Date.now();
  const remaining = appState.endAt - now;

  if (remaining <= 0) {
    handlePhaseComplete();
    return;
  }

  appState.remainingMs = remaining;
  renderTime();
}

function handlePhaseComplete() {
  const wasWork = appState.phase === PHASE.WORK;

  if (wasWork) {
    appState.cycleCompleted += 1;
    appState.sessionCount += 1;
    appState.totalCount += 1;
    reconcileTodayCount();
    appState.todayCount += 1;
    persistCounts();
  }

  appState.phase = wasWork ? PHASE.BREAK : PHASE.WORK;
  appState.remainingMs = getPhaseDurationMs(appState.phase);

  if (appState.isRunning) {
    appState.endAt = Date.now() + appState.remainingMs;
  }

  persistTimerState();
  beep();
  showPhaseNotification();
  render();
}

function getPhaseDurationMs(phase) {
  return (phase === PHASE.WORK ? appState.workMinutes : appState.breakMinutes) * 60 * 1000;
}

function render() {
  reconcileTodayCount();
  renderPhaseAndCycle();
  renderTime();
  renderCounts();
  el.toggleIcon.textContent = appState.isRunning ? '⏸' : '▶';
  el.toggleBtn.setAttribute('aria-label', appState.isRunning ? '一時停止' : '開始');
}

function renderPhaseAndCycle() {
  el.phaseLabel.textContent = appState.phase === PHASE.WORK ? '作業中' : '休憩中';
  const cycleNumber = appState.cycleCompleted + 1;
  el.cycleLabel.textContent = `${cycleNumber}周目`;
}

function renderTime() {
  el.timeLabel.textContent = formatMs(appState.remainingMs);
}

function renderCounts() {
  el.todayCount.textContent = `今日: ${appState.todayCount}`;
  el.sessionCount.textContent = `起動: ${appState.sessionCount}`;
  el.totalCount.textContent = `累積: ${appState.totalCount}`;
}

function hydrateSettingsUI() {
  el.workMinutes.value = String(appState.workMinutes);
  el.breakMinutes.value = String(appState.breakMinutes);
}

function reconcileTodayCount() {
  const today = localDateKey();
  if (appState.todayDate !== today) {
    appState.todayDate = today;
    appState.todayCount = 0;
    persistCounts();
  }
}

function localDateKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatMs(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const mm = Math.floor(sec / 60);
  const ss = sec % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function clampInt(value, min, max, fallback) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, n));
}

function persistSettings() {
  localStorage.setItem(
    STORAGE_KEYS.settings,
    JSON.stringify({ workMinutes: appState.workMinutes, breakMinutes: appState.breakMinutes }),
  );
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.settings);
    if (!raw) return;
    const saved = JSON.parse(raw);
    appState.workMinutes = clampInt(saved.workMinutes, 1, 99, DEFAULTS.workMinutes);
    appState.breakMinutes = clampInt(saved.breakMinutes, 1, 99, DEFAULTS.breakMinutes);
    appState.remainingMs = appState.workMinutes * 60 * 1000;
  } catch {
    showToast('設定の読み込みに失敗しました');
  }
}

function persistCounts() {
  localStorage.setItem(
    STORAGE_KEYS.counts,
    JSON.stringify({
      totalCount: appState.totalCount,
      todayCount: appState.todayCount,
      todayDate: appState.todayDate,
    }),
  );
}

function loadCounts() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.counts);
    appState.todayDate = localDateKey();
    if (!raw) return;

    const saved = JSON.parse(raw);
    appState.totalCount = Number(saved.totalCount) || 0;
    appState.todayCount = Number(saved.todayCount) || 0;
    appState.todayDate = typeof saved.todayDate === 'string' ? saved.todayDate : localDateKey();
  } catch {
    showToast('カウントの読み込みに失敗しました');
  }
}

function persistTimerState() {
  localStorage.setItem(
    STORAGE_KEYS.timer,
    JSON.stringify({
      phase: appState.phase,
      isRunning: appState.isRunning,
      endAt: appState.endAt,
      remainingMs: appState.remainingMs,
      cycleCompleted: appState.cycleCompleted,
      sessionCount: appState.sessionCount,
      savedAt: Date.now(),
    }),
  );
}

function loadTimerState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.timer);
    if (!raw) return;

    const saved = JSON.parse(raw);
    appState.phase = saved.phase === PHASE.BREAK ? PHASE.BREAK : PHASE.WORK;
    appState.cycleCompleted = Number(saved.cycleCompleted) || 0;
    appState.sessionCount = Number(saved.sessionCount) || 0;

    const fallbackRemaining = getPhaseDurationMs(appState.phase);
    appState.remainingMs = Number(saved.remainingMs) > 0 ? Number(saved.remainingMs) : fallbackRemaining;

    if (saved.isRunning) {
      const endAt = Number(saved.endAt);
      if (endAt > Date.now()) {
        appState.isRunning = true;
        appState.endAt = endAt;
        appState.remainingMs = endAt - Date.now();
      } else {
        appState.isRunning = false;
        appState.endAt = null;
        appState.remainingMs = fallbackRemaining;
      }
    }
  } catch {
    showToast('タイマー状態の復元に失敗しました');
  }
}

function ensureNotificationPermission() {
  if (!('Notification' in window)) {
    showToast('通知に未対応のブラウザです');
    return;
  }

  if (Notification.permission === 'default') {
    Notification.requestPermission().then((result) => {
      if (result !== 'granted') {
        showToast('通知が無効のため画面表示のみでお知らせします');
      }
    });
  }
}

function showPhaseNotification() {
  const title = appState.phase === PHASE.WORK ? '作業を開始' : '休憩を開始';
  const body = appState.phase === PHASE.WORK ? '次の作業に入りましょう。' : 'おつかれさまです。短い休憩です。';

  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body, icon: 'icons/icon.svg', badge: 'icons/icon.svg' });
    return;
  }

  showToast(`${title}: ${body}`);
}

let audioContext = null;

function unlockAudio() {
  if (!audioContext) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioContext = new Ctx();
  }

  if (audioContext.state === 'suspended') {
    audioContext.resume();
  }
}

function beep() {
  if (!audioContext) {
    unlockAudio();
  }
  if (!audioContext) {
    return;
  }

  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = 'sine';
  osc.frequency.value = 1000;

  gain.gain.setValueAtTime(0.001, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.14, audioContext.currentTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.16);

  osc.connect(gain);
  gain.connect(audioContext.destination);
  osc.start();
  osc.stop(audioContext.currentTime + 0.18);
}

function showToast(message) {
  el.toast.textContent = message;
  el.toast.classList.remove('hidden');
  if (appState.toastTimerId) {
    clearTimeout(appState.toastTimerId);
  }
  appState.toastTimerId = window.setTimeout(() => {
    el.toast.classList.add('hidden');
  }, 2600);
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      showToast('Service Worker の登録に失敗しました');
    });
  }
}
