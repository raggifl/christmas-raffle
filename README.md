# 🎟️ Company Party Raffle

A standalone, party-ready web application for company raffle prize drawings. Features high-energy deceleration animations, synthesized sound effects (Web Audio API), realistic confetti explosions, guaranteed unique draws, live number tracking, and customizable pools.

---

## 🚀 How to Run

Because this is a **100% standalone website with zero dependencies**, you can run it in multiple easy ways:

### Option 1: One-Click Python Launcher (Recommended)
From your terminal, run:
```bash
./start_raffle.py
```
*(or `python3 start_raffle.py`)*

This starts a lightweight local server and immediately opens the raffle in your default browser.

### Option 2: Direct Browser Open
Simply double-click [`index.html`](file:///Users/ragnarlarusson/Documents/antigravity/prufa1/index.html) or run:
```bash
open index.html
```
The app works completely offline without needing any internet connection or web server.

### Option 3: Standard Local Server
```bash
python3 -m http.server 8080
```
Then visit `http://localhost:8080` in your web browser.

---

## ✨ Features

- **Decelerating Suspense Tumbler**: Numbers spin at high speed with mechanical ticking that slows down gradually before landing dramatically on the winning number.
- **Grand Reveal & Celebration**: Scale burst, celebratory golden glow, multi-oscillator victory fanfare chord, and high-performance dual-cannon confetti blasts.
- **Strict Unique Draws**: Every number is picked **at most once**. Picked numbers are eliminated from the pool.
- **Configurable Number Pool**:
  - Defaults to **1–50**.
  - Quick presets: **1–25**, **1–30**, **1–50**, **1–100**, or any custom Min/Max range.
  - Can exclude specific numbers at any time by clicking them on the live board.
- **Prize Tiers / Rounds**: Optionally list prize names (e.g. *Grand Prize*, *Door Prize #1*, etc.) to display them automatically on stage for each round.
- **Safety Confirmations**: Starting a new raffle requires explicit confirmation to prevent accidental resets during your party.
- **State Auto-Save**: Raffle progress (drawn numbers, history, remaining pool) is saved automatically in `localStorage`, so accidental page reloads or laptop sleep won't lose game data.
- **Undo Last Draw**: Easily undo a draw if someone was away or a redraw was requested.
- **Export Winners**: One-click copy or download of winners in CSV format.
- **Synthesized Sound Effects**: No external audio files needed; generated dynamically with the browser's Web Audio API.

---

## ⌨️ Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| <kbd>Space</kbd> or <kbd>Enter</kbd> | **Draw Winner** |
| <kbd>F</kbd> | **Toggle Fullscreen / Projector Mode** |
| <kbd>M</kbd> | **Toggle Mute / Unmute Sound** |
| <kbd>Esc</kbd> | **Close Modals / Settings** |

---

## 📁 File Structure

- [`index.html`](file:///Users/ragnarlarusson/Documents/antigravity/prufa1/index.html) - Main semantic HTML5 structure.
- [`style.css`](file:///Users/ragnarlarusson/Documents/antigravity/prufa1/style.css) - Modern dark festive theme with neon accents and projector optimization.
- [`app.js`](file:///Users/ragnarlarusson/Documents/antigravity/prufa1/app.js) - Core game logic, state management, and Fisher-Yates cryptographically secure draws.
- [`sound.js`](file:///Users/ragnarlarusson/Documents/antigravity/prufa1/sound.js) - Web Audio API sound synthesizer (ticking, drumroll, victory fanfare, confetti pops).
- [`confetti.js`](file:///Users/ragnarlarusson/Documents/antigravity/prufa1/confetti.js) - 60 FPS HTML5 Canvas particle confetti system.
- [`start_raffle.py`](file:///Users/ragnarlarusson/Documents/antigravity/prufa1/start_raffle.py) - Quick launcher script.
