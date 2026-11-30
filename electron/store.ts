import Store from 'electron-store';
import type { AppSettings, ScriptItem } from './types';

export const DEFAULT_WINDOW_WIDTH = 680;
export const DEFAULT_WINDOW_HEIGHT = 210;

const DEFAULT_SCRIPT: ScriptItem = {
  id: 'welcome-script',
  title: 'Product Demo Intro',
  updatedAt: Date.now(),
  content: `# Welcome to ClearCue

Keep your **eyes near the camera** while reading naturally.

- **Privacy Shield** is active by default — hidden from Zoom, Meet, Teams, and OBS screen capture.
- Press **Ctrl+Shift+L** (or **Cmd+Shift+L**) to switch between *Edit Mode* and *Presenter Mode (Click-Through)*.
- Press **Ctrl+Shift+Space** to *Play / Pause* smooth auto-scrolling.
- Use **Ctrl+Shift+Plus / Minus** to fine-tune scroll speed on the fly.

---

Take a steady breath, pause on key points, and speak directly to your audience.`,
};

const DEFAULT_SETTINGS: AppSettings = {
  scrollSpeed: 42,
  fontSize: 22,
  marginX: 28,
  opacity: 0.92,
  privacyShield: true,
  isLocked: false,
  activeScriptId: DEFAULT_SCRIPT.id,
  scripts: [DEFAULT_SCRIPT],
  windowBounds: {
    width: DEFAULT_WINDOW_WIDTH,
    height: DEFAULT_WINDOW_HEIGHT,
  },
};

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const store = new Store<AppSettings>({
  name: 'clearcue-settings',
  defaults: DEFAULT_SETTINGS,
});

export function getStoredSettings(): AppSettings {
  const current = store.store;
  const scripts =
    Array.isArray(current.scripts) && current.scripts.length > 0
      ? current.scripts
      : [DEFAULT_SCRIPT];

  const activeScriptId = scripts.some((s) => s.id === current.activeScriptId)
    ? current.activeScriptId
    : scripts[0]!.id;

  return {
    scrollSpeed: clamp(current.scrollSpeed ?? DEFAULT_SETTINGS.scrollSpeed, 10, 200),
    fontSize: clamp(current.fontSize ?? DEFAULT_SETTINGS.fontSize, 14, 36),
    marginX: clamp(current.marginX ?? DEFAULT_SETTINGS.marginX, 12, 120),
    opacity: clamp(current.opacity ?? DEFAULT_SETTINGS.opacity, 0.25, 1),
    privacyShield: current.privacyShield ?? true,
    isLocked: current.isLocked ?? false,
    activeScriptId,
    scripts,
    windowBounds: {
      x: current.windowBounds?.x,
      y: current.windowBounds?.y,
      width: clamp(
        current.windowBounds?.width ?? DEFAULT_WINDOW_WIDTH,
        360,
        1400,
      ),
      height: clamp(
        current.windowBounds?.height ?? DEFAULT_WINDOW_HEIGHT,
        130,
        800,
      ),
    },
  };
}

export function updateStoredSettings(partial: Partial<AppSettings>): AppSettings {
  const current = getStoredSettings();
  const next: AppSettings = {
    ...current,
    ...partial,
    scrollSpeed:
      partial.scrollSpeed !== undefined
        ? clamp(partial.scrollSpeed, 10, 200)
        : current.scrollSpeed,
    fontSize:
      partial.fontSize !== undefined
        ? clamp(partial.fontSize, 14, 36)
        : current.fontSize,
    marginX:
      partial.marginX !== undefined
        ? clamp(partial.marginX, 12, 120)
        : current.marginX,
    opacity:
      partial.opacity !== undefined
        ? clamp(partial.opacity, 0.25, 1)
        : current.opacity,
    scripts:
      partial.scripts && partial.scripts.length > 0
        ? partial.scripts
        : current.scripts,
    windowBounds: partial.windowBounds
      ? {
          ...current.windowBounds,
          ...partial.windowBounds,
        }
      : current.windowBounds,
  };

  if (!next.scripts.some((s) => s.id === next.activeScriptId)) {
    next.activeScriptId = next.scripts[0]!.id;
  }

  store.set(next);
  return next;
}
