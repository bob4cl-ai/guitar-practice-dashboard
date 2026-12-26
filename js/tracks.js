/**
 * Embedded local audio player supporting MP3, M4A, and WAV files.
 * Features queued playlist, file picker + OS drop import, drag-and-drop reorder,
 * right-click context menu to delete, scrubbable progress bar, -10s/+10s skip, and volume.
 */

const VOLUME_STORAGE_KEY = 'pd_tracks_volume';
const REPEAT_STORAGE_KEY = 'pd_tracks_repeat_one';
const ALLOWED_EXTENSIONS = new Set(['mp3', 'm4a', 'wav']);

function updateSliderFill(slider) {
  const min = parseFloat(slider.min) || 0;
  const max = parseFloat(slider.max) || 100;
  const val = parseFloat(slider.value) || 0;
  const pct = max === min ? 0 : ((val - min) / (max - min)) * 100;
  slider.style.setProperty('--fill', `${pct}%`);
}

function formatTrackTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function getExtension(filename) {
  const parts = filename.split('.');
  return parts.length > 1 ? parts.pop().toLowerCase() : '';
}

function stripExtension(filename) {
  return filename.replace(/\.(mp3|m4a|wav)$/i, '');
}

function isSupportedAudioFile(file) {
  const ext = getExtension(file.name || '');
  if (ALLOWED_EXTENSIONS.has(ext)) return true;
  const type = (file.type || '').toLowerCase();
  return (
    type === 'audio/mpeg' ||
    type === 'audio/mp4' ||
    type === 'audio/x-m4a' ||
    type === 'audio/m4a' ||
    type === 'audio/wav' ||
    type === 'audio/wave' ||
    type === 'audio/x-wav'
  );
}

export function initTracks({ onStart } = {}) {
  const audio = document.getElementById('audioElement');
  const fileInput = document.getElementById('trackFileInput');
  const addTracksBtn = document.getElementById('addTracksBtn');
  const clearPlaylistBtn = document.getElementById('clearPlaylistBtn');
  const playlistContainer = document.getElementById('playlistContainer');
  const playlistEmpty = document.getElementById('playlistEmptyState');
  const playlistList = document.getElementById('playlistList');
  const playlistCountEl = document.getElementById('playlistCount');
  const playlistHintEl = document.getElementById('playlistHint');

  const nowPlayingTitleEl = document.getElementById('nowPlayingTitle');
  const nowPlayingMetaEl = document.getElementById('nowPlayingMeta');
  const nowPlayingFormatEl = document.getElementById('nowPlayingFormat');

  const progressSlider = document.getElementById('trackProgressSlider');
  const currentTimeEl = document.getElementById('trackCurrentTime');
  const totalTimeEl = document.getElementById('trackTotalTime');

  const repeatBtn = document.getElementById('trackRepeatBtn');
  const skipBackBtn = document.getElementById('skipBackBtn');
  const playPauseBtn = document.getElementById('trackPlayPauseBtn');
  const skipForwardBtn = document.getElementById('skipForwardBtn');
  const muteBtn = document.getElementById('trackMuteBtn');
  const volumeSlider = document.getElementById('trackVolumeSlider');
  const volumeValueEl = document.getElementById('trackVolumeValue');
  const errorEl = document.getElementById('playerError');

  const contextMenu = document.getElementById('trackContextMenu');
  const ctxPlayBtn = document.getElementById('ctxPlayBtn');
  const ctxDeleteBtn = document.getElementById('ctxDeleteBtn');

  /** @type {Array<{id: string, file: File, url: string, title: string, ext: string, duration: number | null}>} */
  let tracks = [];
  let currentIndex = -1;
  let isScrubbing = false;
  let draggedTrackId = null;
  let contextTargetId = null;
  let idCounter = 0;

  // Repeat current track (default ON)
  let repeatCurrentTrack = localStorage.getItem(REPEAT_STORAGE_KEY) !== 'false';
  audio.loop = repeatCurrentTrack;

  // Restore saved volume
  let savedVolume = parseFloat(localStorage.getItem(VOLUME_STORAGE_KEY));
  if (Number.isNaN(savedVolume) || savedVolume < 0 || savedVolume > 1) savedVolume = 0.9;
  let lastNonZeroVolume = savedVolume > 0 ? savedVolume : 0.9;
  audio.volume = savedVolume;
  volumeSlider.value = String(savedVolume);
  volumeValueEl.textContent = `${Math.round(savedVolume * 100)}%`;
  updateSliderFill(volumeSlider);
  updateSliderFill(progressSlider);

  function showError(msg) {
    if (!msg) {
      errorEl.textContent = '';
      errorEl.hidden = true;
      return;
    }
    errorEl.textContent = msg;
    errorEl.hidden = false;
  }

  function updateRepeatUI() {
    if (!repeatBtn) return;
    repeatBtn.setAttribute('aria-pressed', String(repeatCurrentTrack));
    repeatBtn.setAttribute(
      'aria-label',
      repeatCurrentTrack ? 'Repeat current track: On' : 'Repeat current track: Off'
    );
    repeatBtn.title = repeatCurrentTrack
      ? 'Repeat current track (On)'
      : 'Repeat current track (Off)';
    audio.loop = repeatCurrentTrack;
  }

  function updateMuteUI() {
    const muted = audio.muted || audio.volume === 0;
    muteBtn.setAttribute('aria-pressed', String(muted));
    muteBtn.setAttribute('aria-label', muted ? 'Unmute audio' : 'Mute audio');
  }

  function updatePlayUI() {
    const playing = !audio.paused && !audio.ended;
    playPauseBtn.setAttribute('aria-pressed', String(playing));
    playPauseBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');

    // Sync playing equalizer class in playlist
    playlistList.querySelectorAll('.track-row').forEach((row) => {
      const idx = Number(row.dataset.index);
      const isCurrent = idx === currentIndex;
      row.classList.toggle('is-current', isCurrent);
      row.classList.toggle('is-playing', isCurrent && playing);
    });
  }

  function updateControlsEnabled() {
    const hasTracks = tracks.length > 0;
    const hasLoaded = currentIndex >= 0 && currentIndex < tracks.length;
    clearPlaylistBtn.disabled = !hasTracks;
    playPauseBtn.disabled = !hasTracks;
    skipBackBtn.disabled = !hasLoaded;
    skipForwardBtn.disabled = !hasLoaded;
    progressSlider.disabled = !hasLoaded;
  }

  function updateNowPlayingHeader() {
    if (currentIndex < 0 || !tracks[currentIndex]) {
      nowPlayingTitleEl.textContent = tracks.length > 0 ? 'Ready to play' : 'No track selected';
      nowPlayingMetaEl.textContent =
        tracks.length > 0
          ? 'Click any song or press Play to start'
          : 'Select a track from your playlist to play';
      nowPlayingFormatEl.hidden = true;
      return;
    }
    const track = tracks[currentIndex];
    nowPlayingTitleEl.textContent = track.title;
    nowPlayingMetaEl.textContent = `Track ${currentIndex + 1} of ${tracks.length}`;
    nowPlayingFormatEl.textContent = track.ext.toUpperCase();
    nowPlayingFormatEl.hidden = false;
  }

  function probeDuration(track) {
    const probe = document.createElement('audio');
    probe.preload = 'metadata';
    probe.src = track.url;
    const cleanup = () => {
      probe.removeAttribute('src');
      probe.load();
    };
    probe.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(probe.duration)) {
        track.duration = probe.duration;
        const durEl = playlistList.querySelector(`[data-track-id="${track.id}"] .track-duration`);
        if (durEl) durEl.textContent = formatTrackTime(track.duration);
        if (tracks[currentIndex]?.id === track.id) {
          totalTimeEl.textContent = formatTrackTime(track.duration);
        }
      }
      cleanup();
    });
    probe.addEventListener('error', cleanup);
  }

  function clearDropIndicators() {
    playlistList.querySelectorAll('.track-row').forEach((row) => {
      row.classList.remove('drop-before', 'drop-after');
    });
  }

  function closeContextMenu() {
    contextMenu.hidden = true;
    contextTargetId = null;
  }

  function openContextMenu(clientX, clientY, trackId) {
    contextTargetId = trackId;
    contextMenu.hidden = false;
    const rect = contextMenu.getBoundingClientRect();
    const pad = 8;
    let left = clientX;
    let top = clientY;
    if (left + rect.width > window.innerWidth - pad) {
      left = Math.max(pad, window.innerWidth - rect.width - pad);
    }
    if (top + rect.height > window.innerHeight - pad) {
      top = Math.max(pad, window.innerHeight - rect.height - pad);
    }
    contextMenu.style.left = `${left}px`;
    contextMenu.style.top = `${top}px`;
  }

  function renderPlaylist() {
    const count = tracks.length;
    playlistCountEl.textContent = count === 1 ? '1 track' : `${count} tracks`;
    playlistEmpty.hidden = count > 0;
    playlistList.hidden = count === 0;
    playlistHintEl.hidden = count === 0;

    playlistList.innerHTML = '';

    tracks.forEach((track, idx) => {
      const li = document.createElement('li');
      li.className = 'track-row';
      li.dataset.trackId = track.id;
      li.dataset.index = String(idx);
      li.draggable = true;
      if (idx === currentIndex) {
        li.classList.add('is-current');
        if (!audio.paused && !audio.ended) {
          li.classList.add('is-playing');
        }
      }

      // Grip handle
      const grip = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      grip.setAttribute('viewBox', '0 0 24 24');
      grip.setAttribute('aria-hidden', 'true');
      grip.classList.add('drag-handle');
      grip.innerHTML =
        '<path d="M9 5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3ZM9 10.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3ZM9 16a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z"/>';

      // Track index or equalizer bars
      const indexWrap = document.createElement('span');
      indexWrap.className = 'track-index';
      if (idx === currentIndex) {
        indexWrap.innerHTML = '<span class="eq-bars" aria-hidden="true"><span></span><span></span><span></span></span>';
      } else {
        indexWrap.textContent = String(idx + 1);
      }

      const title = document.createElement('span');
      title.className = 'track-title';
      title.textContent = track.title;
      title.title = track.file.name;

      const format = document.createElement('span');
      format.className = 'track-format';
      format.textContent = track.ext.toUpperCase();

      const duration = document.createElement('span');
      duration.className = 'track-duration';
      duration.textContent = track.duration !== null ? formatTrackTime(track.duration) : '--:--';

      li.append(grip, indexWrap, title, format, duration);

      // Click to load & play track
      li.addEventListener('click', () => {
        loadTrack(idx, true);
      });

      // Right-click context menu
      li.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openContextMenu(e.clientX, e.clientY, track.id);
      });

      // Drag-and-drop reorder
      li.addEventListener('dragstart', (e) => {
        draggedTrackId = track.id;
        li.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', track.id);
      });

      li.addEventListener('dragover', (e) => {
        if (!draggedTrackId || draggedTrackId === track.id) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        const rect = li.getBoundingClientRect();
        const isAfter = e.clientY > rect.top + rect.height / 2;
        clearDropIndicators();
        li.classList.add(isAfter ? 'drop-after' : 'drop-before');
      });

      li.addEventListener('dragleave', () => {
        li.classList.remove('drop-before', 'drop-after');
      });

      li.addEventListener('drop', (e) => {
        if (!draggedTrackId) return;
        e.preventDefault();
        e.stopPropagation();
        const rect = li.getBoundingClientRect();
        const isAfter = e.clientY > rect.top + rect.height / 2;
        reorderTrack(draggedTrackId, track.id, isAfter);
        clearDropIndicators();
      });

      li.addEventListener('dragend', () => {
        draggedTrackId = null;
        li.classList.remove('is-dragging');
        clearDropIndicators();
      });

      playlistList.appendChild(li);
    });

    updateControlsEnabled();
    updateNowPlayingHeader();
  }

  function reorderTrack(sourceId, targetId, insertAfter) {
    if (sourceId === targetId) return;
    const fromIdx = tracks.findIndex((t) => t.id === sourceId);
    const targetIdx = tracks.findIndex((t) => t.id === targetId);
    if (fromIdx < 0 || targetIdx < 0) return;

    const currentTrackId = currentIndex >= 0 ? tracks[currentIndex]?.id : null;
    const [moved] = tracks.splice(fromIdx, 1);

    let toIdx = tracks.findIndex((t) => t.id === targetId);
    if (insertAfter) toIdx += 1;
    tracks.splice(toIdx, 0, moved);

    if (currentTrackId) {
      currentIndex = tracks.findIndex((t) => t.id === currentTrackId);
    }

    renderPlaylist();
  }

  function loadTrack(index, autoplay = false) {
    if (index < 0 || index >= tracks.length) return;
    showError('');
    currentIndex = index;
    const track = tracks[index];

    audio.src = track.url;
    audio.currentTime = 0;
    progressSlider.value = '0';
    progressSlider.max = track.duration && Number.isFinite(track.duration) ? String(track.duration) : '100';
    currentTimeEl.textContent = '0:00';
    totalTimeEl.textContent = track.duration !== null ? formatTrackTime(track.duration) : '0:00';
    updateSliderFill(progressSlider);

    renderPlaylist();

    if (autoplay) {
      audio.play().catch((err) => {
        showError(`Unable to play "${track.file.name}". ${err?.message || 'Check file format support.'}`);
        updatePlayUI();
      });
    }
  }

  function removeTrackById(trackId) {
    const idx = tracks.findIndex((t) => t.id === trackId);
    if (idx < 0) return;
    const wasPlaying = !audio.paused && !audio.ended;
    const removed = tracks[idx];
    URL.revokeObjectURL(removed.url);
    tracks.splice(idx, 1);

    if (tracks.length === 0) {
      stopAndResetPlayer();
      renderPlaylist();
      return;
    }

    if (idx === currentIndex) {
      const nextIdx = Math.min(idx, tracks.length - 1);
      loadTrack(nextIdx, wasPlaying);
    } else if (idx < currentIndex) {
      currentIndex -= 1;
      renderPlaylist();
    } else {
      renderPlaylist();
    }
  }

  function stopAndResetPlayer() {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    currentIndex = -1;
    progressSlider.value = '0';
    progressSlider.max = '100';
    currentTimeEl.textContent = '0:00';
    totalTimeEl.textContent = '0:00';
    updateSliderFill(progressSlider);
    showError('');
    updatePlayUI();
  }

  function addFiles(fileList) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const valid = files.filter(isSupportedAudioFile);
    const skippedCount = files.length - valid.length;

    if (skippedCount > 0) {
      showError(
        skippedCount === 1
          ? 'Skipped 1 unsupported file. Only MP3, M4A, and WAV files are supported.'
          : `Skipped ${skippedCount} unsupported files. Only MP3, M4A, and WAV files are supported.`
      );
    } else {
      showError('');
    }

    if (valid.length === 0) return;

    const firstNewIndex = tracks.length;
    for (const file of valid) {
      idCounter += 1;
      const ext = getExtension(file.name) || 'audio';
      const track = {
        id: `track-${Date.now()}-${idCounter}`,
        file,
        url: URL.createObjectURL(file),
        title: stripExtension(file.name),
        ext,
        duration: null,
      };
      tracks.push(track);
      probeDuration(track);
    }

    if (currentIndex === -1) {
      loadTrack(firstNewIndex, false);
    } else {
      renderPlaylist();
    }
  }

  function clearPlaylist() {
    for (const t of tracks) {
      URL.revokeObjectURL(t.url);
    }
    tracks = [];
    stopAndResetPlayer();
    renderPlaylist();
  }

  function seekRelative(deltaSeconds) {
    if (currentIndex < 0 || !Number.isFinite(audio.duration)) return;
    const target = Math.max(0, Math.min(audio.duration, audio.currentTime + deltaSeconds));
    audio.currentTime = target;
    progressSlider.value = String(target);
    currentTimeEl.textContent = formatTrackTime(target);
    updateSliderFill(progressSlider);
  }

  // Button Events
  addTracksBtn.addEventListener('click', () => {
    fileInput.value = '';
    fileInput.click();
  });

  fileInput.addEventListener('change', () => {
    addFiles(fileInput.files);
  });

  clearPlaylistBtn.addEventListener('click', clearPlaylist);

  playPauseBtn.addEventListener('click', () => {
    if (tracks.length === 0) return;
    if (currentIndex === -1) {
      loadTrack(0, true);
      return;
    }
    if (audio.paused || audio.ended) {
      showError('');
      audio.play().catch((err) => {
        showError(`Playback failed: ${err?.message || 'Unable to start audio.'}`);
        updatePlayUI();
      });
    } else {
      audio.pause();
    }
  });

  skipBackBtn.addEventListener('click', () => seekRelative(-10));
  skipForwardBtn.addEventListener('click', () => seekRelative(10));

  if (repeatBtn) {
    repeatBtn.addEventListener('click', () => {
      repeatCurrentTrack = !repeatCurrentTrack;
      localStorage.setItem(REPEAT_STORAGE_KEY, String(repeatCurrentTrack));
      updateRepeatUI();
    });
  }

  // Scrub slider
  progressSlider.addEventListener('pointerdown', () => {
    isScrubbing = true;
  });
  progressSlider.addEventListener('input', () => {
    isScrubbing = true;
    const val = parseFloat(progressSlider.value) || 0;
    currentTimeEl.textContent = formatTrackTime(val);
    updateSliderFill(progressSlider);
  });
  progressSlider.addEventListener('change', () => {
    const val = parseFloat(progressSlider.value) || 0;
    if (currentIndex >= 0) {
      audio.currentTime = val;
    }
    isScrubbing = false;
  });
  window.addEventListener('pointerup', () => {
    isScrubbing = false;
  });

  // Volume & Mute
  volumeSlider.addEventListener('input', () => {
    const val = parseFloat(volumeSlider.value);
    audio.volume = val;
    if (val > 0) {
      audio.muted = false;
      lastNonZeroVolume = val;
    }
    volumeValueEl.textContent = `${Math.round(val * 100)}%`;
    localStorage.setItem(VOLUME_STORAGE_KEY, String(val));
    updateSliderFill(volumeSlider);
    updateMuteUI();
  });

  muteBtn.addEventListener('click', () => {
    if (audio.muted || audio.volume === 0) {
      audio.muted = false;
      if (audio.volume === 0) {
        audio.volume = lastNonZeroVolume;
      }
      volumeSlider.value = String(audio.volume);
    } else {
      lastNonZeroVolume = audio.volume;
      audio.muted = true;
      volumeSlider.value = '0';
    }
    volumeValueEl.textContent = `${Math.round(parseFloat(volumeSlider.value) * 100)}%`;
    updateSliderFill(volumeSlider);
    updateMuteUI();
  });

  // Native Audio Events
  audio.addEventListener('loadedmetadata', () => {
    if (Number.isFinite(audio.duration)) {
      progressSlider.max = String(audio.duration);
      totalTimeEl.textContent = formatTrackTime(audio.duration);
      if (tracks[currentIndex]) {
        tracks[currentIndex].duration = audio.duration;
        const durEl = playlistList.querySelector(
          `[data-track-id="${tracks[currentIndex].id}"] .track-duration`
        );
        if (durEl) durEl.textContent = formatTrackTime(audio.duration);
      }
    }
  });

  audio.addEventListener('timeupdate', () => {
    if (isScrubbing) return;
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      progressSlider.max = String(audio.duration);
      progressSlider.value = String(audio.currentTime);
      currentTimeEl.textContent = formatTrackTime(audio.currentTime);
      updateSliderFill(progressSlider);
    }
  });

  audio.addEventListener('play', () => {
    updatePlayUI();
    if (typeof onStart === 'function') onStart();
  });
  audio.addEventListener('pause', updatePlayUI);

  audio.addEventListener('ended', () => {
    if (repeatCurrentTrack && currentIndex >= 0 && tracks[currentIndex]) {
      audio.currentTime = 0;
      audio.play().catch(() => updatePlayUI());
      return;
    }
    if (currentIndex + 1 < tracks.length) {
      loadTrack(currentIndex + 1, true);
    } else {
      updatePlayUI();
    }
  });

  audio.addEventListener('error', () => {
    if (currentIndex >= 0 && tracks[currentIndex]) {
      showError(`Could not decode "${tracks[currentIndex].file.name}".`);
      updatePlayUI();
    }
  });

  // OS File Drop onto Playlist Box
  playlistContainer.addEventListener('dragover', (e) => {
    if (draggedTrackId) return; // Internal reorder, handled by rows
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      playlistContainer.classList.add('is-dragover-files');
    }
  });

  playlistContainer.addEventListener('dragleave', (e) => {
    if (!playlistContainer.contains(e.relatedTarget)) {
      playlistContainer.classList.remove('is-dragover-files');
    }
  });

  playlistContainer.addEventListener('drop', (e) => {
    playlistContainer.classList.remove('is-dragover-files');
    if (draggedTrackId) return;
    if (e.dataTransfer?.files?.length) {
      e.preventDefault();
      addFiles(e.dataTransfer.files);
    }
  });

  // Context Menu Actions & Dismissal
  ctxPlayBtn.addEventListener('click', () => {
    if (contextTargetId) {
      const idx = tracks.findIndex((t) => t.id === contextTargetId);
      if (idx >= 0) loadTrack(idx, true);
    }
    closeContextMenu();
  });

  ctxDeleteBtn.addEventListener('click', () => {
    if (contextTargetId) {
      removeTrackById(contextTargetId);
    }
    closeContextMenu();
  });

  document.addEventListener('click', (e) => {
    if (!contextMenu.hidden && !contextMenu.contains(e.target)) {
      closeContextMenu();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !contextMenu.hidden) {
      closeContextMenu();
    }
  });

  window.addEventListener('resize', closeContextMenu);
  playlistContainer.addEventListener('scroll', closeContextMenu);

  // Clean up object URLs on unload
  window.addEventListener('beforeunload', () => {
    tracks.forEach((t) => URL.revokeObjectURL(t.url));
  });

  updateRepeatUI();
  updateMuteUI();
  renderPlaylist();
}
