# Practice Desk (PWA)

A Googlebook OS / Material You-inspired music practice studio built as an installable Progressive Web App with zero build dependencies.

## Features

- **Installable PWA & Offline Support**: Includes `manifest.webmanifest`, `sw.js` network-first service worker with offline cache fallback, and 192px/512px/maskable icons. Works standalone on ChromeOS / Googlebook OS, Chrome, Edge, and Safari.
- **Session Stopwatch (Left 1/3 Pane)**: Large, high-contrast tabular digital stopwatch (`MM:SS`, automatically showing `HH:MM:SS` when hours > 0; no fractional seconds) with Start/Pause and Reset controls, a 2-column **Last 5 Days** end-of-day reading list (newest first), and automatic start when chord callouts begin or a track starts playing.
- **Chords Trainer (Right 2/3 Pane — Tab 1)**:
  - Accessible list box to select **Power Chords**, **Barre Chords**, or **Seventh Chords** (`maj7`, `m7`, `7`, `m7♭5`), plus an **Exclude sharps & flats** checkbox to practice natural notes only (`A–G`).
  - Speaks random chord names aloud via the Web Speech API with **Male Voices** and **Female Voices** grouped in the **Voice** selector (plus a preview button), natural pitch for each voice, and comma-separated speech formatting (`A,`, `A, major`, `A, flat`) for long `Ā` pronunciation.
  - Voice volume slider (`0%–100%`) and Tempo interval slider (`2s–10s`).
  - Live countdown indicator, Start/Stop callouts button, Call Now preview button, and recent chord history strip.
- **Tracks Audio Player (Right 2/3 Pane — Tab 2)**:
  - Plays local `.mp3`, `.m4a`, and `.wav` files directly in the browser.
  - Queued playlist box with **Add Files** picker (plus drag-and-drop import from the OS file manager) and **Clear** button.
  - Drag-and-drop song reordering with visual drop indicator lines.
  - Right-click any track to open the context menu to **Play track** or **Delete from playlist**.
  - Scrubbable track progress slider, volume slider with mute toggle, **Repeat track** toggle (repeats the current track only; defaults to **On**), centered Play/Pause button, **-10s** skip back button on the left, and **+10s** skip forward button on the right.
- **Light & Dark Material You Themes**: Follows system preference by default and persists toggle state locally.

## Running Locally

Serve the folder over `localhost` (or HTTPS for full PWA installation):

```bash
cd practice-desk
python3 -m http.server 4173
```

Then open `http://localhost:4173` in Chrome / ChromeOS and click the **Install** button in the top bar (or the browser address bar install icon).
