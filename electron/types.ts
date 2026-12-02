export interface ScriptItem {
  id: string;
  title: string;
  content: string;
  updatedAt: number;
}

export interface WindowBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
}

export type AudioSourceMode = 'system' | 'microphone';
export type LlmProvider = 'groq' | 'gemini';
export type AiLanguage = 'auto' | 'id' | 'en';

export interface AiConfig {
  audioSource: AudioSourceMode;
  llmProvider: LlmProvider;
  language: AiLanguage;
  userContext: string;
}

export interface AiStatus {
  hasGroqKey: boolean;
  hasGeminiKey: boolean;
  encryptionAvailable: boolean;
}

export type AiStreamEvent =
  | { type: 'transcribing' }
  | { type: 'transcript'; text: string }
  | { type: 'delta'; text: string }
  | { type: 'done'; transcript: string; answer: string }
  | { type: 'error'; message: string };

export interface AppSettings {
  scrollSpeed: number;
  fontSize: number;
  marginX: number;
  opacity: number;
  privacyShield: boolean;
  isLocked: boolean;
  activeScriptId: string;
  scripts: ScriptItem[];
  windowBounds: WindowBounds;
  ai: AiConfig;
}

export type ShortcutAction =
  | 'toggle-visibility'
  | 'toggle-lock'
  | 'toggle-play'
  | 'toggle-listen'
  | 'nudge-up'
  | 'nudge-down'
  | 'speed-up'
  | 'speed-down';

export interface ClearCueAPI {
  toggleClickThrough: (locked: boolean) => Promise<void>;
  toggleContentProtection: (enabled: boolean) => Promise<void>;
  setWindowOpacity: (value: number) => Promise<void>;
  getSettings: () => Promise<AppSettings>;
  saveSettings: (settings: Partial<AppSettings>) => Promise<void>;
  resetWindowPosition: () => Promise<void>;
  getAiStatus: () => Promise<AiStatus>;
  saveApiKeys: (keys: {
    groqApiKey?: string;
    geminiApiKey?: string;
  }) => Promise<AiStatus>;
  processQuestionAudio: (
    audioBuffer: ArrayBuffer,
    mimeType: string,
  ) => Promise<void>;
  cancelAiStream: () => Promise<void>;
  onShortcutAction: (callback: (action: ShortcutAction) => void) => () => void;
  onStateSync: (callback: (partial: Partial<AppSettings>) => void) => () => void;
  onAiStream: (callback: (event: AiStreamEvent) => void) => () => void;
}
