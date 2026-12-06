# Timer & Stopwatch

A clean, dark-mode Timer & Stopwatch web application built with vanilla HTML, CSS, and JavaScript.

**Live Demo:** https://iotsuka1958.github.io/stop-watch-app/

## Features

- **Mode Switcher:** Switch between **Timer** and **Stopwatch** tabs without losing active state.
- **Countdown Timer:**
  - Circular SVG progress ring with status colors
  - Quick preset buttons (`1m`, `3m`, `5m`, `10m`, `15m`, `30m`) and custom `MM:SS` input
  - Built-in Web Audio API alarm (`Beep`, `Chime`, `Bell`) with toggle and test playback
- **Stopwatch:**
  - High-precision `MM:SS.mmm` display and current lap preview
  - Start, Pause, Lap, and Reset controls
  - Lap list ordered newest-first with split differences (`+MM:SS.mmm`) and fastest/slowest badges
- **Keyboard Shortcuts:**
  - `1` / `2`: Switch between Timer and Stopwatch
  - `Space`: Start / Pause
  - `L`: Record lap (Stopwatch)
  - `R`: Reset

## Local Usage

Open `index.html` directly in a browser, or serve the directory with any static server:

```bash
python3 -m http.server 8000
```
