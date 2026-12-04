# ClearCue — Privacy-First Presenter Teleprompter

![Electron](https://img.shields.io/badge/Electron-33-47848F?logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?logo=tailwindcss&logoColor=white)
![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS-zinc)
![License](https://img.shields.io/badge/License-MIT-emerald)

**ClearCue** is a minimalist, privacy-first floating desktop teleprompter and **Live AI Q&A assistant** for presenters, educators, and live streamers on Windows and macOS. It positions your speaking notes directly beneath your webcam lens during screen sharing (Zoom, Google Meet, Microsoft Teams, Discord, OBS) **without appearing in screen captures** and **without stealing keyboard or mouse focus** from your active presentation window.

---

## Preview

### Edit Mode (Unlocked)
Adjust scroll speed, font size, horizontal margin, window opacity, trigger **Listen** (`Ctrl/Cmd + Shift + A`), open **AI** settings, or drag/resize freely below your webcam eye-line.

![ClearCue Edit Mode](./docs/preview-edit-mode.png)

### Presenter Mode (Click-Through Locked)
Hides the control bar and leaves only your script and a minimal emerald **Privacy Shield** dot. Mouse clicks pass straight through to the slides or browser underneath without stealing focus.

![ClearCue Presenter Mode](./docs/preview-presenter-mode.png)

### Live AI Q&A (Push-to-Listen)
Press `Ctrl/Cmd + Shift + A` (or click **Listen**) when a question is asked, then press again when finished. ClearCue transcribes the spoken question via **Groq Whisper** and streams concise Markdown bullet points tailored to your speaker context.

![ClearCue Live AI Q&A](./docs/preview-ai-qa.png)

### AI Settings (Free Tier BYOK & Speaker Context)
Choose **System Audio** (Windows loopback) or **Microphone**, pick **Groq LLM** or **Gemini Flash**, store API keys encrypted via OS `safeStorage`, and add optional resume/project notes.

![ClearCue AI Settings](./docs/preview-ai-settings.png)

### Multi-Script Markdown Editor
Manage multiple presentation scripts locally with live Markdown formatting (`#`–`###`, `**bold**`, `*italic*`, bullet lists, and horizontal dividers).

![ClearCue Script Editor](./docs/preview-script-editor.png)

---

## Key Features

- **Privacy Shield (Screen Capture Exclusion):** Active by default (`setContentProtection(true)`), keeping the teleprompter hidden from screen shares and recordings.
- **Dual Interaction Modes:**
  - **Edit Mode (Unlocked):** Drag, resize, adjust typography/opacity, and edit scripts.
  - **Presenter Mode (Locked / Click-Through):** Mouse events pass through (`setIgnoreMouseEvents(true, { forward: true })`) and the window becomes non-focusable (`setFocusable(false)`) so your presentation never loses focus.
- **60fps+ Smooth Auto-Scroll:** Subpixel-accurate `requestAnimationFrame` scroll engine with real-time speed control (`10–200 px/s`) and manual nudging.
- **Live AI Q&A (Push-to-Listen, Free Tier BYOK):** Press `Ctrl/Cmd + Shift + A` to capture a spoken question (via Windows System Audio Loopback or Microphone), transcribe it with **Groq Whisper (`whisper-large-v3-turbo`)**, and stream concise bullet-point talking points from **Groq** (automatically selecting the best active chat model on your key) or **Gemini (`gemini-3.5-flash-lite`)** tailored to your saved speaker/resume context.
- **OS-Encrypted API Keys:** API keys are stored only locally on each user's machine in the Electron Main Process using `safeStorage` OS encryption—never embedded in `.exe` installers and never exposed to the renderer process.
- **Local Multi-Script Persistence:** Powered by `electron-store` + Zustand to store scripts, window bounds, and user preferences offline.
- **Global Shortcuts & System Tray:** Control visibility, lock mode, playback, AI listening, nudging, and scroll speed from anywhere—even while locked over another fullscreen app.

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
Main Process (electron/main.ts — BrowserWindow, Tray, Global Shortcuts, AI, Store)
        │
        ▼
OS Display Layer (Win32 WDA_EXCLUDEFROMCAPTURE / macOS NSWindow)
```

- **Strict Electron Security:** `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, blocked external navigation (`will-navigate`) and popup windows (`setWindowOpenHandler`), plus a strict production Content Security Policy.
- **Typed ContextBridge API:** `electron/preload.ts` exposes only `window.clearCueAPI` with listener cleanup functions—never raw `ipcRenderer`.

### How OS-Level Privacy Shield Works

When `mainWindow.setContentProtection(true)` is applied (and re-applied on `ready-to-show`, show/hide transitions, interaction mode changes, and opacity updates):
- **Windows (10 build 2004+ / 11):** Electron calls Win32 `SetWindowDisplayAffinity` with `WDA_EXCLUDEFROMCAPTURE` (`0x11`), instructing Desktop Window Manager (DWM) to omit the window surface from screen capture pipelines (Zoom, Google Meet, Microsoft Teams, Discord, OBS, Snipping Tool).
- **macOS:** Electron sets `NSWindow.sharingType = .none`, excluding the window from screen sharing and recording streams.

> **Note:** Capture behavior can vary slightly depending on OS build, GPU drivers, and capture APIs. Always run a quick test share in OBS, Zoom, or Google Meet before going live.

---

## Global Keyboard Shortcuts

| Windows / Linux | macOS | Action |
| :--- | :--- | :--- |
| `Ctrl + Shift + H` | `Cmd + Shift + H` | Show / Hide teleprompter window |
| `Ctrl + Shift + L` | `Cmd + Shift + L` | Toggle **Presenter Mode** (Click-Through) vs **Edit Mode** |
| `Ctrl + Shift + Space` | `Cmd + Shift + Space` | Play / Pause auto-scroll |
| `Ctrl + Shift + A` | `Cmd + Shift + A` | Start / Stop **Push-to-Listen AI Q&A** |
| `Ctrl + Shift + Up` | `Cmd + Shift + Up` | Nudge scroll up (works while locked) |
| `Ctrl + Shift + Down` | `Cmd + Shift + Down` | Nudge scroll down (works while locked) |
| `Ctrl + Shift + Plus` | `Cmd + Shift + Plus` | Increase scroll speed |
| `Ctrl + Shift + -` | `Cmd + Shift + -` | Decrease scroll speed |

All global shortcuts are automatically unregistered on `app.on('will-quit')`.

---

## Live AI Q&A Setup (Free Tier BYOK)

The core teleprompter works **100% offline with no API key**. To enable **Push-to-Listen AI Q&A**:

1. Create a free API key (no credit card required) at [console.groq.com/keys](https://console.groq.com/keys). One Groq key powers both **Whisper STT** and **Groq LLM** answers.
2. *(Optional)* Create a free Gemini API key at [aistudio.google.com](https://aistudio.google.com) if you prefer **Gemini Flash** for answer generation.
3. Click **AI** in ClearCue's toolbar, paste your key, and click **Save Keys** (encrypted locally on your device via `safeStorage`).
4. Set **Audio Input** to **System Audio** to capture meeting/interviewer output on Windows, or **Microphone** when testing solo or on macOS without a loopback driver.

---

## Project Structure

```text
clearcue-teleprompter/
├── docs/                        # README preview screenshots
├── electron/
│   ├── aiService.ts             # Groq Whisper STT & Groq/Gemini SSE streaming
│   ├── main.ts                  # Window lifecycle, Privacy Shield, System Tray, IPC
│   ├── preload.ts               # Secure ContextBridge API
│   ├── shortcuts.ts             # Global shortcut registration & cleanup
│   ├── store.ts                 # Persistent settings, scripts & safeStorage keys
│   └── types.ts                 # Shared IPC, AI & settings TypeScript types
├── src/
│   ├── components/
│   │   ├── AiSettingsDrawer.tsx # Audio source, BYOK encrypted keys & speaker context
│   │   ├── ControlBar.tsx       # Floating draggable mini toolbar
│   │   ├── PrompterView.tsx     # Smooth rAF Markdown & Live AI Q&A viewport
│   │   ├── ScriptEditor.tsx     # Collapsible multi-script Markdown drawer
│   │   └── StatusBadge.tsx      # Privacy Shield, AI & Presenter Lock indicator
│   ├── hooks/
│   │   ├── useAudioCapture.ts   # System Audio Loopback / Microphone recorder
│   │   └── useAutoScroll.ts     # Subpixel requestAnimationFrame scroll engine
│   ├── store/
│   │   └── useAppStore.ts       # Zustand client state & IPC sync
│   ├── types/
│   │   └── global.d.ts          # Window clearCueAPI ambient typing
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
├── index.html
├── package.json
├── tailwind.config.js
├── tsconfig.json
├── tsconfig.electron.json
└── vite.config.ts
```

---

## Download & Getting Started

### Prebuilt Windows Installer
Download `ClearCue-Setup-1.0.0.exe` from the [GitHub Releases](https://github.com/farrelalghani/clearcue-teleprompter/releases) page.

> **Windows SmartScreen Note:** Local builds are unsigned. If Windows Defender SmartScreen shows *"Windows protected your PC"* on first launch, click **More info → Run anyway**.

### Build From Source

#### Prerequisites
- **Node.js** 20+ and **npm**

```bash
# Install dependencies
npm install

# Run in development mode
npm run dev

# Type-check & build
npm run typecheck
npm run build
```

#### Package Distributables (`.exe` / `.dmg`)

```bash
# Windows NSIS installer (.exe)
npm run dist:win

# macOS disk image (.dmg) — run on macOS
npm run dist:mac

# Unpacked directory build
npm run pack
```

Build outputs are written to `release/<version>/`.

> **Windows Signing Note:** `build.win.signAndEditExecutable` is set to `false` in `package.json` so local unsigned Windows builds succeed without requiring Developer Mode symlink privileges for `winCodeSign`. Remove or set it to `true` when signing with a Windows certificate.
