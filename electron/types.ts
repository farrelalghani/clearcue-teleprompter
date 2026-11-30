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
}

export type ShortcutAction =
  | 'toggle-visibility'
  | 'toggle-lock'
  | 'toggle-play'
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
  onShortcutAction: (callback: (action: ShortcutAction) => void) => () => void;
  onStateSync: (callback: (partial: Partial<AppSettings>) => void) => () => void;
}
