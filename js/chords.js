/**
 * Spoken random chord trainer using the Web Speech API.
 * Supports Power Chords, Barre Chords, and Seventh Chords,
 * natural-only filtering, long-A (Ā) pronunciation, and grouped Male/Female voice selection.
 */

const STORAGE_KEYS = {
  mode: 'pd_chord_mode',
  tempo: 'pd_chord_tempo',
  volume: 'pd_chord_volume',
  voice: 'pd_chord_voice_v3',
  excludeAccidentals: 'pd_chord_exclude_accidentals',
};

const ROOTS = [
  { display: 'A', label: 'A', natural: true },
  { display: 'B♭', label: 'B flat', natural: false },
  { display: 'B', label: 'B', natural: true },
  { display: 'C', label: 'C', natural: true },
  { display: 'C♯', label: 'C sharp', natural: false },
  { display: 'D', label: 'D', natural: true },
  { display: 'E♭', label: 'E flat', natural: false },
  { display: 'E', label: 'E', natural: true },
  { display: 'F', label: 'F', natural: true },
  { display: 'F♯', label: 'F sharp', natural: false },
  { display: 'G', label: 'G', natural: true },
  { display: 'A♭', label: 'A flat', natural: false },
];

const BARRE_QUALITIES = [
  { display: 'maj', label: 'major', spoken: 'major' },
  { display: 'm', label: 'minor', spoken: 'minor' },
];

const SEVENTH_QUALITIES = [
  { display: 'maj7', label: 'major seven', spoken: 'major seven' },
  { display: '7', label: 'dominant 7', spoken: 'dominant 7' },
  { display: 'm7', label: 'minor seven', spoken: 'minor seven' },
  { display: 'm7♭5', label: 'minor seven flat 5', spoken: 'minor seven flat 5' },
];

const MODE_LABELS = {
  power: 'Power Chords',
  barre: 'Barre Chords',
  seventh: 'Seventh Chords',
};

const LISTBOX_SUBTITLES = {
  all: {
    power: 'A, C, F, B♭, F♯…',
    barre: 'A major, G minor, F♯ minor…',
    seventh: 'B maj7, C dom7, G m7♭5…',
  },
  natural: {
    power: 'A, B, C, D, E, F, G',
    barre: 'A major, G minor, F major…',
    seventh: 'B maj7, C dom7, G m7♭5…',
  },
};

const RING_CIRCUMFERENCE = 2 * Math.PI * 11; // matches r="11" in compact status ring

// Common English male & female voice identifiers across Chrome/ChromeOS, Windows, macOS, and iOS
const MALE_VOICE_KEYWORDS = [
  'google uk english male',
  'male',
  'guy',
  'andrew',
  'brian',
  'christopher',
  'davis',
  'eric',
  'jason',
  'roger',
  'steffan',
  'tony',
  'brandon',
  'jacob',
  'david',
  'mark',
  'george',
  'ryan',
  'william',
  'liam',
  'connor',
  'daniel',
  'alex',
  'oliver',
  'arthur',
  'aaron',
  'evan',
  'nathan',
  'tom',
  'fred',
  'gordon',
  'lee',
  'malcolm',
  'rishi',
  'matthew',
  'joey',
  'justin',
  'kevin',
  'russell',
  'en-gb-x-gbb',
  'en-gb-x-gbd',
  'en-us-x-iom',
  'en-us-x-tpd',
  'en-us-x-iol',
  'en-au-x-aub',
  'en-au-x-aud',
  'en-in-x-ene',
];

const FEMALE_VOICE_KEYWORDS = [
  'female',
  'google us english',
  'google uk english female',
  'samantha',
  'aria',
  'jenny',
  'ava',
  'emma',
  'michelle',
  'monica',
  'nancy',
  'sara',
  'sonia',
  'libby',
  'mia',
  'clara',
  'neerja',
  'karen',
  'moira',
  'serena',
  'allison',
  'victoria',
  'kate',
  'tessa',
  'fiona',
  'veena',
  'zira',
  'susan',
  'hazel',
  'heera',
  'linda',
  'catherine',
  'martha',
  'nicky',
  'joanna',
  'salli',
  'ivy',
  'kendra',
  'kimberly',
  'ruth',
  'en-gb-x-gba',
  'en-gb-x-gbc',
  'en-us-x-sfg',
  'en-us-x-tpf',
];

function updateSliderFill(slider) {
  const min = parseFloat(slider.min) || 0;
  const max = parseFloat(slider.max) || 100;
  const val = parseFloat(slider.value) || 0;
  const pct = max === min ? 0 : ((val - min) / (max - min)) * 100;
  slider.style.setProperty('--fill', `${pct}%`);
}

function getAvailableRoots(excludeAccidentals) {
  return excludeAccidentals ? ROOTS.filter((r) => r.natural) : ROOTS;
}

/**
 * Format chord text for TTS so root "A" is spoken as the letter name Ā (/eɪ/)
 * using a comma boundary ("A,") with no hyphens.
 */
function formatChordForSpeech(rootDisplay, qualitySpoken = '') {
  const root = ROOTS.find((r) => r.display === rootDisplay);
  const label = root ? root.label : rootDisplay;

  if (rootDisplay === 'A') {
    return qualitySpoken ? `A, ${qualitySpoken}` : 'A,';
  }
  if (rootDisplay === 'A♭') {
    return qualitySpoken ? `A, flat ${qualitySpoken}` : 'A, flat';
  }
  return qualitySpoken ? `${label} ${qualitySpoken}` : label;
}

function buildChord(mode, excludeAccidentals = false) {
  const pool = getAvailableRoots(excludeAccidentals);
  const root = pool[Math.floor(Math.random() * pool.length)];
  if (mode === 'power') {
    return {
      key: `power-${root.display}`,
      symbol: root.display,
      subtitle: `${root.label} power chord`,
      spoken: formatChordForSpeech(root.display),
      hasAccidental: !root.natural,
    };
  }
  if (mode === 'barre') {
    const q = BARRE_QUALITIES[Math.floor(Math.random() * BARRE_QUALITIES.length)];
    return {
      key: `barre-${root.display}-${q.display}`,
      symbol: `${root.display} ${q.label}`,
      subtitle: `${root.label} ${q.spoken}`,
      spoken: formatChordForSpeech(root.display, q.spoken),
      hasAccidental: !root.natural,
    };
  }
  const q = SEVENTH_QUALITIES[Math.floor(Math.random() * SEVENTH_QUALITIES.length)];
  return {
    key: `seventh-${root.display}-${q.display}`,
    symbol: `${root.display} ${q.display}`,
    subtitle: `${root.label} ${q.label}`,
    spoken: formatChordForSpeech(root.display, q.spoken),
    hasAccidental: !root.natural,
  };
}

function hasKeyword(text, keywords) {
  return keywords.some((kw) => {
    if (kw.length <= 4 && !kw.includes('-') && !kw.includes(' ')) {
      return new RegExp(`\\b${kw}\\b`, 'i').test(text);
    }
    return text.includes(kw);
  });
}

function getVoiceGender(voice) {
  const name = `${voice?.name || ''} ${voice?.voiceURI || ''}`.toLowerCase();
  if (name.includes('female')) return 'female';
  if (name.includes('male')) return 'male';
  if (hasKeyword(name, FEMALE_VOICE_KEYWORDS)) return 'female';
  if (hasKeyword(name, MALE_VOICE_KEYWORDS)) return 'male';
  return 'other';
}

function scoreVoiceWithinGroup(voice) {
  const name = `${voice.name || ''} ${voice.voiceURI || ''}`.toLowerCase();
  const lang = (voice.lang || '').toLowerCase();
  let score = 0;
  if (lang.startsWith('en-us')) score += 28;
  else if (lang.startsWith('en-gb') || lang.startsWith('en')) score += 22;

  if (name.includes('natural') || name.includes('neural')) score += 35;
  else if (name.includes('google')) score += 24;
  if (name.includes('enhanced') || name.includes('premium')) score += 18;
  if (voice.localService) score += 4;
  return score;
}

function scoreVoice(voice) {
  const lang = (voice.lang || '').toLowerCase();
  if (!lang.startsWith('en')) return -200;
  const gender = getVoiceGender(voice);
  const genderBonus = gender === 'male' ? 120 : gender === 'female' ? 0 : 40;
  return genderBonus + scoreVoiceWithinGroup(voice);
}

export function initChords({ onStart } = {}) {
  const stageEl = document.getElementById('chordStage');
  const categoryBadgeEl = document.getElementById('chordCategoryBadge');
  const statusTextEl = document.getElementById('chordStatusText');
  const symbolEl = document.getElementById('chordDisplaySymbol');
  const spokenEl = document.getElementById('chordDisplaySpoken');
  const historyEl = document.getElementById('chordHistory');
  const ringFillEl = document.getElementById('chordRingFill');
  const linearFillEl = document.getElementById('chordLinearFill');
  const startStopBtn = document.getElementById('chordStartStopBtn');
  const startStopLabel = document.getElementById('chordStartStopLabel');
  const nextBtn = document.getElementById('chordNextBtn');
  const listboxEl = document.getElementById('chordTypeListbox');
  const options = Array.from(listboxEl.querySelectorAll('.listbox-option'));
  const excludeAccidentalsCheckbox = document.getElementById('excludeAccidentalsCheckbox');
  const subPowerEl = document.getElementById('subPower');
  const subBarreEl = document.getElementById('subBarre');
  const subSeventhEl = document.getElementById('subSeventh');
  const tempoSlider = document.getElementById('chordTempoSlider');
  const tempoValueEl = document.getElementById('chordTempoValue');
  const volumeSlider = document.getElementById('chordVolumeSlider');
  const volumeValueEl = document.getElementById('chordVolumeValue');
  const voiceSelect = document.getElementById('chordVoiceSelect');
  const testVoiceBtn = document.getElementById('testVoiceBtn');
  const noticeEl = document.getElementById('speechNotice');

  const speechSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    'SpeechSynthesisUtterance' in window;

  let mode = localStorage.getItem(STORAGE_KEYS.mode) || 'power';
  if (!MODE_LABELS[mode]) mode = 'power';

  let excludeAccidentals = localStorage.getItem(STORAGE_KEYS.excludeAccidentals) === 'true';

  let intervalSec = parseFloat(localStorage.getItem(STORAGE_KEYS.tempo));
  if (Number.isNaN(intervalSec) || intervalSec < 2 || intervalSec > 10) intervalSec = 4;

  let volume = parseFloat(localStorage.getItem(STORAGE_KEYS.volume));
  if (Number.isNaN(volume) || volume < 0 || volume > 1) volume = 0.85;

  let preferredVoiceURI = localStorage.getItem(STORAGE_KEYS.voice) || '';
  let voices = [];
  let isRunning = false;
  let lastChordKey = '';
  let lastChordHadAccidental = false;
  let history = [];
  let cycleStartedAt = 0;
  let timerId = null;
  let rafId = null;
  let speakDelayId = null;
  let keepAliveIdleTimerId = null;
  let audioCtx = null;
  let keepAliveOsc = null;
  let keepAliveGain = null;
  let audioWarm = false;
  let speakToken = 0;
  // Retain active utterances until end/error to prevent Chrome GC mid-speech drops
  let activeUtterances = [];

  if (!speechSupported) {
    noticeEl.textContent = 'Voice synthesis is not supported in this browser; chords will still display visually.';
    noticeEl.hidden = false;
  }

  /**
   * Keep the OS / Bluetooth audio output stream awake with an inaudible sub-bass
   * carrier (-82 dB) so hardware DACs never swallow the start of a chord name.
   */
  function ensureAudioKeepAlive(autoStopAfterMs = 0) {
    if (keepAliveIdleTimerId !== null) {
      clearTimeout(keepAliveIdleTimerId);
      keepAliveIdleTimerId = null;
    }

    let wasCold = !audioWarm;
    try {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (AudioContextCtor) {
        if (!audioCtx) {
          audioCtx = new AudioContextCtor();
        }
        if (audioCtx.state === 'suspended') {
          wasCold = true;
          audioCtx.resume().catch(() => {});
        }
        if (!keepAliveOsc) {
          keepAliveOsc = audioCtx.createOscillator();
          keepAliveGain = audioCtx.createGain();
          keepAliveOsc.type = 'sine';
          keepAliveOsc.frequency.value = 18; // below human hearing
          keepAliveGain.gain.value = 0.00008; // ~-82 dB, non-zero to prevent auto-suspend
          keepAliveOsc.connect(keepAliveGain);
          keepAliveGain.connect(audioCtx.destination);
          keepAliveOsc.start();
          wasCold = true;
        }
        audioWarm = true;
      }
    } catch {
      // Ignore if AudioContext is unavailable or blocked
    }

    if (autoStopAfterMs > 0 && !isRunning) {
      keepAliveIdleTimerId = setTimeout(() => {
        keepAliveIdleTimerId = null;
        if (!isRunning) stopAudioKeepAlive();
      }, autoStopAfterMs);
    }

    return wasCold;
  }

  function stopAudioKeepAlive() {
    if (keepAliveIdleTimerId !== null) {
      clearTimeout(keepAliveIdleTimerId);
      keepAliveIdleTimerId = null;
    }
    try {
      if (keepAliveOsc) {
        keepAliveOsc.stop();
        keepAliveOsc.disconnect();
        keepAliveOsc = null;
      }
      if (keepAliveGain) {
        keepAliveGain.disconnect();
        keepAliveGain = null;
      }
      if (audioCtx && audioCtx.state === 'running') {
        audioCtx.suspend().catch(() => {});
      }
    } catch {
      // Ignore cleanup errors
    }
    audioWarm = false;
  }

  function updateSubtitles() {
    const subs = excludeAccidentals ? LISTBOX_SUBTITLES.natural : LISTBOX_SUBTITLES.all;
    if (subPowerEl) subPowerEl.textContent = subs.power;
    if (subBarreEl) subBarreEl.textContent = subs.barre;
    if (subSeventhEl) subSeventhEl.textContent = subs.seventh;
  }

  function appendVoiceGroup(label, list) {
    if (list.length === 0) return;
    const group = document.createElement('optgroup');
    group.label = label;
    for (const v of list) {
      const opt = document.createElement('option');
      opt.value = v.voiceURI;
      opt.textContent = `${v.name} (${v.lang})`;
      if (v.voiceURI === preferredVoiceURI) {
        opt.selected = true;
      }
      group.appendChild(opt);
    }
    voiceSelect.appendChild(group);
  }

  function populateVoices() {
    if (!speechSupported) return;
    const allVoices = window.speechSynthesis.getVoices() || [];
    const englishVoices = allVoices.filter((v) => (v.lang || '').toLowerCase().startsWith('en'));
    const pool = englishVoices.length > 0 ? englishVoices : allVoices;

    voices = [...pool].sort((a, b) => scoreVoice(b) - scoreVoice(a));
    voiceSelect.innerHTML = '';

    if (voices.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'System Default English';
      voiceSelect.appendChild(opt);
      return;
    }

    const maleVoices = pool
      .filter((v) => getVoiceGender(v) === 'male')
      .sort((a, b) => scoreVoiceWithinGroup(b) - scoreVoiceWithinGroup(a));
    const femaleVoices = pool
      .filter((v) => getVoiceGender(v) === 'female')
      .sort((a, b) => scoreVoiceWithinGroup(b) - scoreVoiceWithinGroup(a));
    const otherVoices = pool
      .filter((v) => getVoiceGender(v) === 'other')
      .sort((a, b) => scoreVoiceWithinGroup(b) - scoreVoiceWithinGroup(a));

    const selectedExists = pool.some((v) => v.voiceURI === preferredVoiceURI);
    if (!selectedExists) {
      // Prefer a male voice by default while keeping both male and female voices selectable
      preferredVoiceURI = (maleVoices[0] || voices[0]).voiceURI;
    }

    appendVoiceGroup('Male Voices', maleVoices);
    appendVoiceGroup('Female Voices', femaleVoices);
    appendVoiceGroup('Other Voices', otherVoices);

    voiceSelect.value = preferredVoiceURI;
  }

  function getSelectedVoiceLive() {
    if (!speechSupported) return null;
    const liveVoices = window.speechSynthesis.getVoices() || [];
    if (liveVoices.length > 0) {
      const matchByURI = liveVoices.find((v) => v.voiceURI === preferredVoiceURI);
      if (matchByURI) return matchByURI;
      const matchByName = liveVoices.find((v) => v.name === preferredVoiceURI);
      if (matchByName) return matchByName;
      const fallback = voices.find((v) => v.voiceURI === preferredVoiceURI);
      if (fallback) return liveVoices.find((v) => v.name === fallback.name) || fallback;
    }
    return voices[0] || null;
  }

  function trackUtterance(u) {
    activeUtterances.push(u);
    const release = () => {
      activeUtterances = activeUtterances.filter((item) => item !== u);
    };
    u.addEventListener('end', release);
    u.addEventListener('error', release);
  }

  function speak(text) {
    if (!speechSupported) return;
    try {
      const myToken = ++speakToken;
      if (speakDelayId !== null) {
        clearTimeout(speakDelayId);
        speakDelayId = null;
      }

      // Keep audio output awake continuously while running, or briefly for one-off calls
      const wasCold = ensureAudioKeepAlive(isRunning ? 0 : 4000);

      const dispatch = () => {
        if (myToken !== speakToken || volume <= 0.001) return;

        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }

        const voice = getSelectedVoiceLive();
        const lang = voice ? voice.lang || 'en-US' : 'en-US';

        // Muted warmup utterance primes the TTS synthesizer pipeline so the
        // first phoneme of the chord name is never swallowed or clipped.
        const warmup = new SpeechSynthesisUtterance('a');
        warmup.volume = 0;
        warmup.rate = 1.6;
        warmup.pitch = 1.0;
        if (voice) warmup.voice = voice;
        warmup.lang = lang;
        trackUtterance(warmup);

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.volume = volume;
        utterance.rate = 0.94;
        // Keep natural pitch for every voice so both male and female voices sound authentic
        utterance.pitch = 1.0;
        if (voice) utterance.voice = voice;
        utterance.lang = lang;
        trackUtterance(utterance);

        window.speechSynthesis.speak(warmup);
        window.speechSynthesis.speak(utterance);
      };

      const needsCancel = window.speechSynthesis.speaking || window.speechSynthesis.pending;
      if (needsCancel) {
        window.speechSynthesis.cancel();
        activeUtterances = [];
      }

      // Allow hardware DAC / Bluetooth wake-up on cold start, and avoid Chrome's
      // cancel()-followed-immediately-by-speak() voice-reset bug.
      const delayMs = wasCold ? 180 : needsCancel ? 60 : 0;
      if (delayMs > 0) {
        speakDelayId = setTimeout(() => {
          speakDelayId = null;
          dispatch();
        }, delayMs);
      } else {
        dispatch();
      }
    } catch {
      // Ignore synthesis errors gracefully on locked/headless devices
    }
  }

  function formatTempoLabel(sec) {
    const formatted = Number.isInteger(sec) ? String(sec) : sec.toFixed(1);
    return `Every ${formatted} sec`;
  }

  function setMode(nextMode) {
    if (!MODE_LABELS[nextMode]) return;
    mode = nextMode;
    localStorage.setItem(STORAGE_KEYS.mode, mode);
    categoryBadgeEl.textContent = MODE_LABELS[mode];
    options.forEach((opt) => {
      opt.setAttribute('aria-selected', String(opt.dataset.value === mode));
    });
    lastChordKey = '';
    if (isRunning) {
      triggerChordCycle();
    }
  }

  function pickNextChord() {
    let chord = buildChord(mode, excludeAccidentals);
    let attempts = 0;
    while (chord.key === lastChordKey && attempts < 8) {
      chord = buildChord(mode, excludeAccidentals);
      attempts += 1;
    }
    lastChordKey = chord.key;
    lastChordHadAccidental = chord.hasAccidental;
    return chord;
  }

  function renderHistory() {
    historyEl.innerHTML = '';
    for (const item of history) {
      const chip = document.createElement('span');
      chip.className = 'history-chip';
      chip.textContent = item;
      historyEl.appendChild(chip);
    }
  }

  function callOutChord() {
    const chord = pickNextChord();
    if (symbolEl.textContent && symbolEl.textContent !== '—') {
      history.unshift(symbolEl.textContent);
      if (history.length > 5) history = history.slice(0, 5);
      renderHistory();
    }

    symbolEl.textContent = chord.symbol;
    symbolEl.classList.remove('is-pop');
    void symbolEl.offsetWidth;
    symbolEl.classList.add('is-pop');

    spokenEl.textContent = chord.subtitle;
    speak(chord.spoken);
  }

  function clearTimers() {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (speakDelayId !== null) {
      clearTimeout(speakDelayId);
      speakDelayId = null;
    }
  }

  function animateRing() {
    if (!isRunning) return;
    const elapsed = performance.now() - cycleStartedAt;
    const duration = intervalSec * 1000;
    const progress = Math.min(1, Math.max(0, elapsed / duration));
    ringFillEl.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - progress));
    if (linearFillEl) linearFillEl.style.width = `${progress * 100}%`;
    rafId = requestAnimationFrame(animateRing);
  }

  function scheduleNextTick() {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (!isRunning) return;
    cycleStartedAt = performance.now();
    ringFillEl.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
    if (linearFillEl) linearFillEl.style.width = '0%';
    rafId = requestAnimationFrame(animateRing);
    timerId = setTimeout(() => {
      if (!isRunning) return;
      callOutChord();
      scheduleNextTick();
    }, intervalSec * 1000);
  }

  function triggerChordCycle() {
    callOutChord();
    scheduleNextTick();
  }

  function start() {
    if (isRunning) return;
    isRunning = true;
    if (typeof onStart === 'function') onStart();
    stageEl.classList.add('is-active');
    statusTextEl.textContent = 'Active';
    startStopBtn.setAttribute('aria-pressed', 'true');
    startStopLabel.textContent = 'Stop Callouts';
    triggerChordCycle();
  }

  function stop() {
    isRunning = false;
    speakToken += 1;
    clearTimers();
    stopAudioKeepAlive();
    if (speechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    activeUtterances = [];
    ringFillEl.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
    if (linearFillEl) linearFillEl.style.width = '0%';
    stageEl.classList.remove('is-active');
    statusTextEl.textContent = 'Paused';
    startStopBtn.setAttribute('aria-pressed', 'false');
    startStopLabel.textContent = 'Start Callouts';
  }

  // Listbox click & keyboard
  options.forEach((opt) => {
    opt.addEventListener('click', () => {
      setMode(opt.dataset.value);
    });
  });

  listboxEl.addEventListener('keydown', (e) => {
    const idx = options.findIndex((opt) => opt.dataset.value === mode);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = options[(idx + 1) % options.length];
      setMode(next.dataset.value);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = options[(idx - 1 + options.length) % options.length];
      setMode(prev.dataset.value);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setMode(options[0].dataset.value);
    } else if (e.key === 'End') {
      e.preventDefault();
      setMode(options[options.length - 1].dataset.value);
    }
  });

  // Exclude sharps & flats checkbox
  excludeAccidentalsCheckbox.checked = excludeAccidentals;
  updateSubtitles();
  excludeAccidentalsCheckbox.addEventListener('change', () => {
    excludeAccidentals = excludeAccidentalsCheckbox.checked;
    localStorage.setItem(STORAGE_KEYS.excludeAccidentals, String(excludeAccidentals));
    updateSubtitles();
    lastChordKey = '';
    if (isRunning && excludeAccidentals && lastChordHadAccidental) {
      triggerChordCycle();
    }
  });

  // Start/Stop and Call Now
  startStopBtn.addEventListener('click', () => {
    if (isRunning) stop();
    else start();
  });

  nextBtn.addEventListener('click', () => {
    callOutChord();
    if (isRunning) {
      scheduleNextTick();
    }
  });

  // Tempo slider (2s to 10s)
  tempoSlider.value = String(intervalSec);
  tempoValueEl.textContent = formatTempoLabel(intervalSec);
  updateSliderFill(tempoSlider);
  tempoSlider.addEventListener('input', () => {
    intervalSec = parseFloat(tempoSlider.value);
    tempoValueEl.textContent = formatTempoLabel(intervalSec);
    localStorage.setItem(STORAGE_KEYS.tempo, String(intervalSec));
    updateSliderFill(tempoSlider);
    if (isRunning) {
      scheduleNextTick();
    }
  });

  // Voice volume slider (0% to 100%)
  volumeSlider.value = String(volume);
  volumeValueEl.textContent = `${Math.round(volume * 100)}%`;
  updateSliderFill(volumeSlider);
  volumeSlider.addEventListener('input', () => {
    volume = parseFloat(volumeSlider.value);
    volumeValueEl.textContent = `${Math.round(volume * 100)}%`;
    localStorage.setItem(STORAGE_KEYS.volume, String(volume));
    updateSliderFill(volumeSlider);
  });

  // Voice dropdown & preview button
  voiceSelect.addEventListener('change', () => {
    preferredVoiceURI = voiceSelect.value;
    localStorage.setItem(STORAGE_KEYS.voice, preferredVoiceURI);
  });

  if (testVoiceBtn) {
    testVoiceBtn.addEventListener('click', () => {
      speak(formatChordForSpeech('A', 'major'));
    });
  }

  window.addEventListener('beforeunload', stopAudioKeepAlive);

  // Initialize selected mode & voices
  setMode(mode);
  populateVoices();
  if (speechSupported) {
    window.speechSynthesis.addEventListener?.('voiceschanged', populateVoices);
  }
  console.info('[Practice Desk v13] Chords ready — TTS warm-up & audio keep-alive active; A formatting uses "A,".');
}
