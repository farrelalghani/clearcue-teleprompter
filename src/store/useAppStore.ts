import { create } from 'zustand';
import type {
  AiConfig,
  AiStatus,
  AiStreamEvent,
  AppSettings,
  ScriptItem,
} from '../../electron/types';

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
- Press **Ctrl+Shift+Space** to *Play / Pause* smooth auto-scrolling.
- Press **Ctrl+Shift+A** for **Push-to-Listen AI Q&A** — capture a question and stream concise bullet-point answers.`,
};

const DEFAULT_AI_CONFIG: AiConfig = {
  audioSource: 'system',
  llmProvider: 'groq',
  language: 'auto',
  userContext: '',
};

const DEFAULT_AI_STATUS: AiStatus = {
  hasGroqKey: false,
  hasGeminiKey: false,
  encryptionAvailable: true,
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

export type AiPhase =
  | 'idle'
  | 'listening'
  | 'transcribing'
  | 'streaming'
  | 'ready'
  | 'error';

export type PrompterViewMode = 'script' | 'qa';

export interface AppState {
  isHydrated: boolean;
  isPlaying: boolean;
  isEditorOpen: boolean;
  isAiSettingsOpen: boolean;
  viewMode: PrompterViewMode;

  scrollSpeed: number;
  fontSize: number;
  marginX: number;
  opacity: number;
  privacyShield: boolean;
  isLocked: boolean;
  activeScriptId: string;
  scripts: ScriptItem[];

  aiConfig: AiConfig;
  aiStatus: AiStatus;
  aiPhase: AiPhase;
  aiTranscript: string;
  aiAnswer: string;
  aiError: string | null;

  hydrate: () => Promise<void>;
  applySyncedState: (partial: Partial<AppSettings>) => void;

  setPlaying: (playing: boolean) => void;
  togglePlay: () => void;
  setEditorOpen: (open: boolean) => void;
  toggleEditor: () => void;
  setAiSettingsOpen: (open: boolean) => void;
  toggleAiSettings: () => void;
  setViewMode: (mode: PrompterViewMode) => void;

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

  updateAiConfig: (patch: Partial<AiConfig>) => void;
  saveApiKeys: (keys: {
    groqApiKey?: string;
    geminiApiKey?: string;
  }) => Promise<void>;
  setAiPhaseState: (patch: {
    aiPhase?: AiPhase;
    aiTranscript?: string;
    aiAnswer?: string;
    aiError?: string | null;
    viewMode?: PrompterViewMode;
    isPlaying?: boolean;
  }) => void;
  handleAiStreamEvent: (event: AiStreamEvent) => void;
  clearAiSession: () => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  isHydrated: false,
  isPlaying: false,
  isEditorOpen: false,
  isAiSettingsOpen: false,
  viewMode: 'script',

  scrollSpeed: 42,
  fontSize: 22,
  marginX: 28,
  opacity: 0.92,
  privacyShield: true,
  isLocked: false,
  activeScriptId: FALLBACK_SCRIPT.id,
  scripts: [FALLBACK_SCRIPT],

  aiConfig: DEFAULT_AI_CONFIG,
  aiStatus: DEFAULT_AI_STATUS,
  aiPhase: 'idle',
  aiTranscript: '',
  aiAnswer: '',
  aiError: null,

  hydrate: async () => {
    const api = window.clearCueAPI;
    if (!api) {
      set({ isHydrated: true });
      return;
    }

    try {
      const [settings, aiStatus] = await Promise.all([
        api.getSettings(),
        api.getAiStatus(),
      ]);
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
        aiConfig: settings.ai ?? DEFAULT_AI_CONFIG,
        aiStatus,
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
            isAiSettingsOpen: partial.isLocked ? false : state.isAiSettingsOpen,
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
      isAiSettingsOpen: open ? false : state.isAiSettingsOpen,
    })),

  toggleEditor: () =>
    set((state) => {
      const next = state.isLocked ? false : !state.isEditorOpen;
      return {
        isEditorOpen: next,
        isAiSettingsOpen: next ? false : state.isAiSettingsOpen,
      };
    }),

  setAiSettingsOpen: (open) =>
    set((state) => ({
      isAiSettingsOpen: state.isLocked ? false : open,
      isEditorOpen: open ? false : state.isEditorOpen,
    })),

  toggleAiSettings: () =>
    set((state) => {
      const next = state.isLocked ? false : !state.isAiSettingsOpen;
      return {
        isAiSettingsOpen: next,
        isEditorOpen: next ? false : state.isEditorOpen,
      };
    }),

  setViewMode: (mode) => set({ viewMode: mode, isPlaying: false }),

  setLocked: (locked) => {
    set((state) => ({
      isLocked: locked,
      isEditorOpen: locked ? false : state.isEditorOpen,
      isAiSettingsOpen: locked ? false : state.isAiSettingsOpen,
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
    set({ activeScriptId: id, isPlaying: false, viewMode: 'script' });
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
      viewMode: 'script',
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

  updateAiConfig: (patch) => {
    const nextAi: AiConfig = {
      ...get().aiConfig,
      ...patch,
    };
    set({ aiConfig: nextAi });
    persistPartial({ ai: nextAi });
  },

  saveApiKeys: async (keys) => {
    const api = window.clearCueAPI;
    if (!api) return;
    const status = await api.saveApiKeys(keys);
    set({ aiStatus: status });
  },

  setAiPhaseState: (patch) => set((state) => ({ ...state, ...patch })),

  handleAiStreamEvent: (event) => {
    switch (event.type) {
      case 'transcribing':
        set({
          aiPhase: 'transcribing',
          aiTranscript: '',
          aiAnswer: '',
          aiError: null,
          viewMode: 'qa',
          isPlaying: false,
        });
        break;
      case 'transcript':
        set({
          aiPhase: 'streaming',
          aiTranscript: event.text,
          aiAnswer: '',
          aiError: null,
          viewMode: 'qa',
        });
        break;
      case 'delta':
        set((state) => ({
          aiPhase: 'streaming',
          aiAnswer: state.aiAnswer + event.text,
        }));
        break;
      case 'done':
        set({
          aiPhase: 'ready',
          aiTranscript: event.transcript,
          aiAnswer: event.answer,
          aiError: null,
          viewMode: 'qa',
        });
        break;
      case 'error':
        set({
          aiPhase: 'error',
          aiError: event.message,
          viewMode: 'qa',
        });
        break;
    }
  },

  clearAiSession: () => {
    void window.clearCueAPI?.cancelAiStream();
    set({
      aiPhase: 'idle',
      aiTranscript: '',
      aiAnswer: '',
      aiError: null,
      viewMode: 'script',
      isPlaying: false,
    });
  },
}));
