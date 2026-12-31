<div align="center">

<img src="icons/logo.svg" alt="UniTools Studio Logo" width="84" height="84" />

# UniTools Studio

**Minimal, client-side web studio for turning videos into GIFs, removing image backgrounds, and crafting animated stickers.**

[![License](https://img.shields.io/badge/License-MIT-0F52BA)](LICENSE)
[![Engine](https://img.shields.io/badge/Engine-FFmpeg.wasm%20v0.12-0E7C5B)](ffmpeg-engine.js)
[![Stack](https://img.shields.io/badge/Stack-Vanilla%20JS%20%7C%20Zero%20Build-111318)](index.html)
[![Website](https://img.shields.io/badge/Website-github.io-0F52BA)](https://thinh1234-cyber.github.io/unitools-studio/)

[Website](https://thinh1234-cyber.github.io/unitools-studio/) ·
[Run Locally](#run-locally) ·
[Highlights](#highlights) ·
[Workflow](#workflow) ·
[Privacy](#privacy)

</div>

---

## Overview

UniTools Studio bundles three fast media utilities into one clean, static web app hosted directly on GitHub Pages. Everything runs in your browser with no server uploads, no accounts, and no build step required.

## Highlights

- **Video to GIF (`FFmpeg.wasm v0.12` single-thread)** — runs directly on GitHub Pages without COOP/COEP headers, with automatic `gifshot` Canvas fallback if WASM fails to load.
- **Precision timeline trimmer** — dual-handle range selector with live duration readout, looping segment preview, `44px` touch targets, and keyboard nudging (`←`/`→` for `0.1s`, `Shift` for `1s`, `Home`/`End`).
- **2-pass PaletteGen output** — customize aspect ratio (`16:9`, `Original`, `1:1`, `9:16`, `4:3`), speed (`0.5x`–`3x`), FPS (`10`–`24`), and quality preset.
- **AI Background Remover** — client-side subject extraction powered by `@imgly/background-removal`, paired with Eraser, Restore, Magic Wand, zoom, and undo/redo tools.
- **Animated Sticker GIF** — crisp die-cut white border using a cached offscreen silhouette canvas and lightweight motion presets. *(GIF exports via Canvas flatten partial alpha; export PNG for full transparency.)*
- **Responsive light-studio UI** — hairline-bordered "Precision Lightroom" theme down to `360px`, unified SVG sprite, full ARIA labels, non-blocking toasts, and `Esc`-dismissible modals.

## Run Locally

1. Clone or download this repository:
   ```bash
   git clone https://github.com/thinh1234-cyber/unitools-studio.git
   cd unitools-studio
   ```
2. Start the local dev server (binds strictly to `127.0.0.1`, default port `3000`):
   ```bash
   python server.py
   ```
   On Windows, you can also double-click [run.bat](run.bat).
3. Or use the hosted version directly at [thinh1234-cyber.github.io/unitools-studio](https://thinh1234-cyber.github.io/unitools-studio/) with zero setup.

## Workflow

1. **Video to GIF** — drop a video (or load the built-in demo), trim the range with the handles or arrow keys, choose ratio/speed/FPS/quality, and export.
2. **Remove Background** — upload an image, run AI auto-removal, refine edges with Eraser / Restore / Magic Wand, then download PNG or send straight to Sticker GIF.
3. **Sticker GIF** — pick border width, motion preset, and optional caption, preview live, and export.

## Privacy

- **100% client-side processing** — videos and images are processed inside your browser memory and never uploaded to any backend server.
- **Zero accounts or tracking** — no login, no analytics, no cookies, and no watermarks.
- **Safe local server** — `server.py` binds to `127.0.0.1`, omits wildcard CORS, and restricts `/api/shutdown` to same-origin `POST` requests. The **Exit** button is hidden automatically on hosted domains.

---

<div align="center">
  Built by <b>Kyle</b>
</div>
