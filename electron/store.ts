import { safeStorage } from 'electron';
import Store from 'electron-store';
import type {
  AiConfig,
  AiStatus,
  AppSettings,
  LlmProvider,
  ScriptItem,
} from './types';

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
- Press **Ctrl+Shift+A** for **Push-to-Listen AI Q&A** — capture a question and stream concise bullet-point answers.
- Use **Ctrl+Shift+Plus / -** to fine-tune scroll speed on the fly.`,
};

const DEFAULT_AI_CONFIG: AiConfig = {
  audioSource: process.platform === 'win32' ? 'system' : 'microphone',
  llmProvider: 'groq',
  language: 'auto',
  userContext: '',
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
  ai: DEFAULT_AI_CONFIG,
};

interface SecretStoreShape {
  groqEncrypted?: string;
  geminiEncrypted?: string;
}

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const store = new Store<AppSettings>({
  name: 'clearcue-settings',
  defaults: DEFAULT_SETTINGS,
});

const secretStore = new Store<SecretStoreShape>({
  name: 'clearcue-secrets',
  defaults: {},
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
    ai: {
      audioSource:
        current.ai?.audioSource === 'microphone' ||
        current.ai?.audioSource === 'system'
          ? current.ai.audioSource
          : DEFAULT_AI_CONFIG.audioSource,
      llmProvider:
        current.ai?.llmProvider === 'gemini' ||
        current.ai?.llmProvider === 'groq'
          ? current.ai.llmProvider
          : DEFAULT_AI_CONFIG.llmProvider,
      language:
        current.ai?.language === 'id' ||
        current.ai?.language === 'en' ||
        current.ai?.language === 'auto'
          ? current.ai.language
          : DEFAULT_AI_CONFIG.language,
      userContext:
        typeof current.ai?.userContext === 'string'
          ? current.ai.userContext.slice(0, 6000)
          : '',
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
    ai: partial.ai
      ? {
          ...current.ai,
          ...partial.ai,
          userContext:
            partial.ai.userContext !== undefined
              ? partial.ai.userContext.slice(0, 6000)
              : current.ai.userContext,
        }
      : current.ai,
  };

  if (!next.scripts.some((s) => s.id === next.activeScriptId)) {
    next.activeScriptId = next.scripts[0]!.id;
  }

  store.set(next);
  return next;
}

export function saveEncryptedApiKey(
  provider: LlmProvider,
  rawKey: string,
): void {
  const trimmed = rawKey.trim();
  const field = provider === 'groq' ? 'groqEncrypted' : 'geminiEncrypted';

  if (!trimmed) {
    secretStore.delete(field);
    return;
  }

  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('OS encryption (safeStorage) is unavailable on this device.');
  }

  const encryptedBase64 = safeStorage.encryptString(trimmed).toString('base64');
  secretStore.set(field, encryptedBase64);
}

export function getDecryptedApiKey(provider: LlmProvider): string | null {
  const field = provider === 'groq' ? 'groqEncrypted' : 'geminiEncrypted';
  const encryptedBase64 = secretStore.get(field);
  if (!encryptedBase64) return null;

  if (!safeStorage.isEncryptionAvailable()) {
    return null;
  }

  try {
    const buffer = Buffer.from(encryptedBase64, 'base64');
    const decrypted = safeStorage.decryptString(buffer).trim();
    return decrypted || null;
  } catch {
    return null;
  }
}

export function getAiStatus(): AiStatus {
  const encryptionAvailable = safeStorage.isEncryptionAvailable();
  return {
    hasGroqKey: Boolean(getDecryptedApiKey('groq')),
    hasGeminiKey: Boolean(getDecryptedApiKey('gemini')),
    encryptionAvailable,
  };
}
