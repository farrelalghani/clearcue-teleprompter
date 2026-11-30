import { create } from 'zustand';
import type { AppSettings, ScriptItem } from '../../electron/types';

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const FALLBACK_SCRIPT: ScriptItem = {
  id: 'welcome-script',
  title: 'Product Demo Intro',
  updatedAt: Date.now(),
  content: `# Welcome to ClearCue

Keep your **eyes near the camera** while reading naturally.

- **Privacy Shield** is active by default — hidden from Zoom, Meet, Teams, and OBS screen capture.
- Press **Ctrl+Shift+L** (or **Cmd+Shift+L**) to switch between *Edit Mode* and *Presenter Mode (Click-Through)*.
- Press **Ctrl+Shift+Space** to *Play / Pause* smooth auto-scrolling.`,
};

let persistTimer: ReturnType<typeof setTimeout> | null = null;

function persistPartial(partial: Partial<AppSettings>, immediate = false): void {
  const api = window.clearCueAPI;
  if (!api) return;

  if (immediate) {
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    void api.saveSettings(partial);
    return;
  }

  if (persistTimer) {
    clearTimeout(persistTimer);
  }
  persistTimer = setTimeout(() => {
    void api.saveSettings(partial);
  }, 200);
}

export interface AppState {
  isHydrated: boolean;
  isPlaying: boolean;
  isEditorOpen: boolean;

  scrollSpeed: number;
  fontSize: number;
  marginX: number;
  opacity: number;
  privacyShield: boolean;
  isLocked: boolean;
  activeScriptId: string;
  scripts: ScriptItem[];

  hydrate: () => Promise<void>;
  applySyncedState: (partial: Partial<AppSettings>) => void;

  setPlaying: (playing: boolean) => void;
  togglePlay: () => void;
  setEditorOpen: (open: boolean) => void;
  toggleEditor: () => void;

  setLocked: (locked: boolean) => void;
  toggleLock: () => void;
  togglePrivacyShield: () => void;

  setOpacity: (value: number) => void;
  setScrollSpeed: (speed: number) => void;
  adjustScrollSpeed: (delta: number) => void;
  setFontSize: (size: number) => void;
  setMarginX: (margin: number) => void;

  setActiveScript: (id: string) => void;
  createScript: () => void;
  updateScript: (id: string, patch: { title?: string; content?: string }) => void;
  deleteScript: (id: string) => void;
  resetWindowPosition: () => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  isHydrated: false,
  isPlaying: false,
  isEditorOpen: false,

  scrollSpeed: 42,
  fontSize: 22,
  marginX: 28,
  opacity: 0.92,
  privacyShield: true,
  isLocked: false,
  activeScriptId: FALLBACK_SCRIPT.id,
  scripts: [FALLBACK_SCRIPT],

  hydrate: async () => {
    const api = window.clearCueAPI;
    if (!api) {
      set({ isHydrated: true });
      return;
    }

    try {
      const settings = await api.getSettings();
      set({
        isHydrated: true,
        scrollSpeed: settings.scrollSpeed,
        fontSize: settings.fontSize,
        marginX: settings.marginX,
        opacity: settings.opacity,
        privacyShield: settings.privacyShield,
        isLocked: settings.isLocked,
        activeScriptId: settings.activeScriptId,
        scripts: settings.scripts,
      });
    } catch {
      set({ isHydrated: true });
    }
  },

  applySyncedState: (partial) => {
    set((state) => ({
      ...state,
      ...(partial.isLocked !== undefined
        ? {
            isLocked: partial.isLocked,
            isEditorOpen: partial.isLocked ? false : state.isEditorOpen,
          }
        : {}),
      ...(partial.privacyShield !== undefined
        ? { privacyShield: partial.privacyShield }
        : {}),
      ...(partial.opacity !== undefined ? { opacity: partial.opacity } : {}),
    }));
  },

  setPlaying: (playing) => set({ isPlaying: playing }),
  togglePlay: () => set((state) => ({ isPlaying: !state.isPlaying })),

  setEditorOpen: (open) =>
    set((state) => ({
      isEditorOpen: state.isLocked ? false : open,
    })),

  toggleEditor: () =>
    set((state) => ({
      isEditorOpen: state.isLocked ? false : !state.isEditorOpen,
    })),

  setLocked: (locked) => {
    set((state) => ({
      isLocked: locked,
      isEditorOpen: locked ? false : state.isEditorOpen,
    }));
    void window.clearCueAPI?.toggleClickThrough(locked);
  },

  toggleLock: () => {
    const next = !get().isLocked;
    get().setLocked(next);
  },

  togglePrivacyShield: () => {
    const next = !get().privacyShield;
    set({ privacyShield: next });
    void window.clearCueAPI?.toggleContentProtection(next);
  },

  setOpacity: (value) => {
    const clamped = clamp(Number(value.toFixed(2)), 0.25, 1);
    set({ opacity: clamped });
    void window.clearCueAPI?.setWindowOpacity(clamped);
  },

  setScrollSpeed: (speed) => {
    const clamped = clamp(Math.round(speed), 10, 200);
    set({ scrollSpeed: clamped });
    persistPartial({ scrollSpeed: clamped });
  },

  adjustScrollSpeed: (delta) => {
    get().setScrollSpeed(get().scrollSpeed + delta);
  },

  setFontSize: (size) => {
    const clamped = clamp(Math.round(size), 14, 36);
    set({ fontSize: clamped });
    persistPartial({ fontSize: clamped });
  },

  setMarginX: (margin) => {
    const clamped = clamp(Math.round(margin), 12, 120);
    set({ marginX: clamped });
    persistPartial({ marginX: clamped });
  },

  setActiveScript: (id) => {
    const exists = get().scripts.some((s) => s.id === id);
    if (!exists) return;
    set({ activeScriptId: id, isPlaying: false });
    persistPartial({ activeScriptId: id }, true);
  },

  createScript: () => {
    const scripts = get().scripts;
    const newScript: ScriptItem = {
      id: `script-${Date.now()}`,
      title: `Script ${scripts.length + 1}`,
      content: `# Script ${scripts.length + 1}\n\nWrite your talking points here...`,
      updatedAt: Date.now(),
    };
    const nextScripts = [newScript, ...scripts];
    set({
      scripts: nextScripts,
      activeScriptId: newScript.id,
      isPlaying: false,
    });
    persistPartial(
      { scripts: nextScripts, activeScriptId: newScript.id },
      true,
    );
  },

  updateScript: (id, patch) => {
    const nextScripts = get().scripts.map((script) =>
      script.id === id
        ? {
            ...script,
            ...(patch.title !== undefined ? { title: patch.title } : {}),
            ...(patch.content !== undefined ? { content: patch.content } : {}),
            updatedAt: Date.now(),
          }
        : script,
    );
    set({ scripts: nextScripts });
    persistPartial({ scripts: nextScripts });
  },

  deleteScript: (id) => {
    const current = get().scripts;
    if (current.length <= 1) return;

    const nextScripts = current.filter((s) => s.id !== id);
    const nextActiveId =
      get().activeScriptId === id ? nextScripts[0]!.id : get().activeScriptId;

    set({
      scripts: nextScripts,
      activeScriptId: nextActiveId,
      isPlaying: false,
    });
    persistPartial(
      { scripts: nextScripts, activeScriptId: nextActiveId },
      true,
    );
  },

  resetWindowPosition: () => {
    void window.clearCueAPI?.resetWindowPosition();
  },
}));
