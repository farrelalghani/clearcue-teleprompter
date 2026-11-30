# ClearCue — Privacy-First Presenter Teleprompter

**ClearCue** is a minimalist, privacy-first floating desktop teleprompter for presenters, educators, and live streamers on Windows and macOS. It positions your speaking notes directly beneath your webcam lens during screen sharing (Zoom, Google Meet, Microsoft Teams, OBS) **without appearing in screen captures** and **without stealing keyboard/mouse focus** from your active presentation window.

---

## Key Features

- **Privacy Shield (Screen Capture Exclusion):** Active by default (`setContentProtection(true)`), keeping the teleprompter invisible to screen shares and recordings.
- **Dual Interaction Modes:**
  - **Edit Mode (Unlocked):** Drag, resize, adjust typography/opacity, and manage scripts.
  - **Presenter Mode (Locked / Click-Through):** Mouse clicks pass right through to the slides or browser behind ClearCue, and the window becomes non-focusable so your active presentation never loses focus.
- **60fps+ Smooth Auto-Scroll:** Subpixel-accurate `requestAnimationFrame` scroll engine with real-time speed adjustment and manual nudging.
- **Multi-Script Markdown Editor:** Collapsible local script drawer supporting `#`–`###` headings, `**bold**`, `*italic*`, bullet lists, and horizontal rules, persisted locally via `electron-store`.
- **Global Shortcuts & System Tray:** Control visibility, lock state, playback, nudging, and scroll speed from anywhere without clicking the teleprompter.

---

## Architecture & Security

### Multi-Process IPC Bridge

```text
Renderer (React + TS + Zustand)
        │  window.clearCueAPI (ContextBridge)
        ▼
Preload (electron/preload.ts — sandbox: true, contextIsolation: true)
        │  ipcRenderer.invoke / ipcRenderer.on
        ▼
Main Process (electron/main.ts — BrowserWindow, Tray, Global Shortcuts, Store)
        │
        ▼
OS Display Layer (Win32 WDA_EXCLUDEFROMCAPTURE / macOS NSWindow)
```

- **Strict Electron Security:** `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, blocked external navigation (`will-navigate`) and popup windows (`setWindowOpenHandler`), and a strict production Content Security Policy.
- **No Raw IPC Exposure:** `electron/preload.ts` exposes only a typed `clearCueAPI` surface via `contextBridge` with proper listener cleanup callbacks.

### How OS-Level Privacy Shield Works

When `mainWindow.setContentProtection(true)` is enabled:
- **Windows (10 build 2004+ / 11):** Electron applies Win32 `SetWindowDisplayAffinity` with `WDA_EXCLUDEFROMCAPTURE`, instructing Windows Desktop Window Manager (DWM) to exclude the window surface from screen capture APIs (Zoom, Teams, Meet, OBS Display/Window Capture).
- **macOS:** Electron sets `NSWindow.sharingType = .none`, preventing the window from being composited into screen recording or screen sharing streams.

> **Note:** Screen-capture APIs and OS/GPU driver configurations can vary across environments; always run a quick test share in OBS, Zoom, or Google Meet before going live.

---

## Global Keyboard Shortcuts

| Windows / Linux | macOS | Action |
| :--- | :--- | :--- |
| `Ctrl + Shift + H` | `Cmd + Shift + H` | Show / Hide teleprompter window |
| `Ctrl + Shift + L` | `Cmd + Shift + L` | Toggle **Presenter Mode** (Click-Through) vs **Edit Mode** |
| `Ctrl + Shift + Space` | `Cmd + Shift + Space` | Play / Pause auto-scroll |
| `Ctrl + Shift + Up` | `Cmd + Shift + Up` | Nudge scroll up (while locked or unlocked) |
| `Ctrl + Shift + Down` | `Cmd + Shift + Down` | Nudge scroll down (while locked or unlocked) |
| `Ctrl + Shift + Plus` | `Cmd + Shift + Plus` | Increase scroll speed |
| `Ctrl + Shift + Minus` | `Cmd + Shift + Minus` | Decrease scroll speed |

All shortcuts are unregistered automatically on `app.on('will-quit')`.

---

## Getting Started

### Prerequisites
- **Node.js** 20+ and **npm**

### Install Dependencies

```bash
npm install
```

### Run in Development Mode

```bash
npm run dev
```

### Type-Check & Build

```bash
npm run typecheck
npm run build
```

### Package Distributables (`.exe` / `.dmg`)

```bash
# Windows NSIS installer (.exe)
npm run dist:win

# macOS disk image (.dmg) — run on macOS
npm run dist:mac

# Unpacked directory test build
npm run pack
```

Build outputs are written to `release/<version>/`.

> **Windows Signing Note:** `build.win.signAndEditExecutable` is set to `false` in `package.json` so local unsigned Windows builds work without requiring Developer Mode symlink privileges for `winCodeSign`. Remove or set it to `true` when building with a Windows code-signing certificate.
