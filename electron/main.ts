import path from 'node:path';
import zlib from 'node:zlib';
import {
  app,
  BrowserWindow,
  desktopCapturer,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  session,
  Tray,
} from 'electron';
import {
  cancelActiveAiRequest,
  processQuestionAudio,
} from './aiService';
import { registerGlobalShortcuts, unregisterAllShortcuts } from './shortcuts';
import {
  clamp,
  DEFAULT_WINDOW_HEIGHT,
  DEFAULT_WINDOW_WIDTH,
  getAiStatus,
  getStoredSettings,
  saveEncryptedApiKey,
  updateStoredSettings,
} from './store';
import type { AiStreamEvent, AppSettings, ShortcutAction } from './types';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let boundsSaveTimer: NodeJS.Timeout | null = null;

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i]!;
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/**
 * Generates a crisp 16x16 RGBA PNG icon in-memory so the System Tray
 * always renders cleanly across Windows and macOS without external icon files.
 */
function createTrayIcon(): Electron.NativeImage {
  const size = 16;
  const raw = Buffer.alloc(size * (1 + size * 4));

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // PNG filter type 0

    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      const inFrame = x >= 1 && x <= 14 && y >= 2 && y <= 13;
      const isCorner =
        (x === 1 || x === 14) && (y === 2 || y === 13);

      if (!inFrame || isCorner) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
        continue;
      }

      const isBorder = x === 1 || x === 14 || y === 2 || y === 13;
      const isPromptBar = y === 5 && x >= 4 && x <= 11;
      const isSecondBar = y === 8 && x >= 4 && x <= 9;
      const isShieldDot = x >= 10 && x <= 12 && y >= 9 && y <= 11;

      if (isShieldDot) {
        // Emerald privacy-shield indicator
        raw[px] = 52;
        raw[px + 1] = 211;
        raw[px + 2] = 153;
        raw[px + 3] = 255;
      } else if (isPromptBar || isSecondBar) {
        raw[px] = 244;
        raw[px + 1] = 244;
        raw[px + 2] = 245;
        raw[px + 3] = 255;
      } else if (isBorder) {
        raw[px] = 161;
        raw[px + 1] = 161;
        raw[px + 2] = 170;
        raw[px + 3] = 255;
      } else {
        raw[px] = 24;
        raw[px + 1] = 24;
        raw[px + 2] = 27;
        raw[px + 3] = 240;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);

  return nativeImage.createFromBuffer(png);
}

function getTopCenterPosition(width: number): { x: number; y: number } {
  const { workArea } = screen.getPrimaryDisplay();
  const x = Math.round(workArea.x + (workArea.width - width) / 2);
  const y = workArea.y + 12;
  return { x, y };
}

function getSafeInitialBounds(settings: AppSettings): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const width = settings.windowBounds.width || DEFAULT_WINDOW_WIDTH;
  const height = settings.windowBounds.height || DEFAULT_WINDOW_HEIGHT;
  const savedX = settings.windowBounds.x;
  const savedY = settings.windowBounds.y;

  if (typeof savedX === 'number' && typeof savedY === 'number') {
    const display = screen.getDisplayMatching({
      x: savedX,
      y: savedY,
      width,
      height,
    });
    const area = display.workArea;
    const isVisibleOnScreen =
      savedX + width > area.x + 40 &&
      savedX < area.x + area.width - 40 &&
      savedY + height > area.y + 40 &&
      savedY < area.y + area.height - 40;

    if (isVisibleOnScreen) {
      return { x: savedX, y: savedY, width, height };
    }
  }

  const topCenter = getTopCenterPosition(width);
  return { ...topCenter, width, height };
}

function applyPrivacyShield(enabled: boolean): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.setContentProtection(enabled);
}

function applyInteractionMode(locked: boolean): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;

  if (locked) {
    mainWindow.setIgnoreMouseEvents(true, { forward: true });
    mainWindow.setFocusable(false);
  } else {
    mainWindow.setIgnoreMouseEvents(false);
    mainWindow.setFocusable(true);
  }
  applyPrivacyShield(getStoredSettings().privacyShield);
}

function syncRendererState(partial: Partial<AppSettings>): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('clearcue:state-sync', partial);
}

function setLockedState(locked: boolean): void {
  const updated = updateStoredSettings({ isLocked: locked });
  applyInteractionMode(updated.isLocked);
  syncRendererState({ isLocked: updated.isLocked });
  rebuildTrayMenu();
}

function setPrivacyShieldState(enabled: boolean): void {
  const updated = updateStoredSettings({ privacyShield: enabled });
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setContentProtection(updated.privacyShield);
  }
  syncRendererState({ privacyShield: updated.privacyShield });
  rebuildTrayMenu();
}

function toggleWindowVisibility(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;

  if (mainWindow.isVisible()) {
    mainWindow.hide();
  } else {
    const { isLocked, privacyShield } = getStoredSettings();
    if (isLocked) {
      mainWindow.showInactive();
    } else {
      mainWindow.show();
    }
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    applyPrivacyShield(privacyShield);
  }
  rebuildTrayMenu();
}

function resetPositionToTopCenter(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;

  const { width, height } = mainWindow.getBounds();
  const { x, y } = getTopCenterPosition(width);
  mainWindow.setPosition(x, y);
  updateStoredSettings({
    windowBounds: { x, y, width, height },
  });
}

function rebuildTrayMenu(): void {
  if (!tray) return;

  const settings = getStoredSettings();
  const isVisible = mainWindow ? mainWindow.isVisible() : false;

  const menu = Menu.buildFromTemplate([
    {
      label: isVisible ? 'Hide Teleprompter' : 'Show Teleprompter',
      accelerator: 'CommandOrControl+Shift+H',
      click: () => toggleWindowVisibility(),
    },
    {
      label: 'Presenter Mode (Click-Through Lock)',
      type: 'checkbox',
      checked: settings.isLocked,
      accelerator: 'CommandOrControl+Shift+L',
      click: () => setLockedState(!getStoredSettings().isLocked),
    },
    {
      label: 'Privacy Shield (Hide from Capture)',
      type: 'checkbox',
      checked: settings.privacyShield,
      click: () => setPrivacyShieldState(!getStoredSettings().privacyShield),
    },
    {
      label: 'Push-to-Listen AI Q&A',
      accelerator: 'CommandOrControl+Shift+A',
      click: () => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        mainWindow.webContents.send('clearcue:shortcut-action', 'toggle-listen');
      },
    },
    { type: 'separator' },
    {
      label: 'Reset Position to Top-Center',
      click: () => resetPositionToTopCenter(),
    },
    { type: 'separator' },
    {
      label: 'Quit ClearCue',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
}

function createTray(): void {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('ClearCue — Privacy-First Teleprompter');
  tray.on('click', () => {
    toggleWindowVisibility();
  });
  rebuildTrayMenu();
}

function scheduleBoundsSave(): void {
  if (boundsSaveTimer) {
    clearTimeout(boundsSaveTimer);
  }
  boundsSaveTimer = setTimeout(() => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const bounds = mainWindow.getBounds();
    updateStoredSettings({ windowBounds: bounds });
  }, 250);
}

function createMainWindow(): void {
  const settings = getStoredSettings();
  const initialBounds = getSafeInitialBounds(settings);

  mainWindow = new BrowserWindow({
    width: initialBounds.width,
    height: initialBounds.height,
    x: initialBounds.x,
    y: initialBounds.y,
    minWidth: 360,
    minHeight: 130,
    transparent: true,
    frame: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWindow.setOpacity(clamp(settings.opacity, 0.25, 1));
  applyInteractionMode(settings.isLocked);

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const latest = getStoredSettings();
    if (latest.isLocked) {
      mainWindow.showInactive();
    } else {
      mainWindow.show();
    }
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    applyPrivacyShield(latest.privacyShield);
    rebuildTrayMenu();
  });

  mainWindow.on('move', scheduleBoundsSave);
  mainWindow.on('resize', scheduleBoundsSave);

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
      rebuildTrayMenu();
    }
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('clearcue:toggle-click-through', (_event, locked: unknown) => {
    if (typeof locked !== 'boolean') return;
    setLockedState(locked);
  });

  ipcMain.handle(
    'clearcue:toggle-content-protection',
    (_event, enabled: unknown) => {
      if (typeof enabled !== 'boolean') return;
      setPrivacyShieldState(enabled);
    },
  );

  ipcMain.handle('clearcue:set-opacity', (_event, value: unknown) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return;
    const clamped = clamp(value, 0.25, 1);
    const updated = updateStoredSettings({ opacity: clamped });
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setOpacity(clamped);
      applyPrivacyShield(updated.privacyShield);
    }
  });

  ipcMain.handle('clearcue:get-settings', () => {
    return getStoredSettings();
  });

  ipcMain.handle(
    'clearcue:save-settings',
    (_event, partial: Partial<AppSettings>) => {
      if (!partial || typeof partial !== 'object') return;
      const updated = updateStoredSettings(partial);
      if (partial.isLocked !== undefined) {
        applyInteractionMode(updated.isLocked);
      }
      if (partial.privacyShield !== undefined && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setContentProtection(updated.privacyShield);
      }
      if (partial.opacity !== undefined && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setOpacity(updated.opacity);
      }
      rebuildTrayMenu();
    },
  );

  ipcMain.handle('clearcue:reset-position', () => {
    resetPositionToTopCenter();
  });

  ipcMain.handle('clearcue:ai-status', () => {
    return getAiStatus();
  });

  ipcMain.handle(
    'clearcue:save-api-keys',
    (
      _event,
      keys: { groqApiKey?: string; geminiApiKey?: string } | undefined,
    ) => {
      if (keys && typeof keys === 'object') {
        if (typeof keys.groqApiKey === 'string') {
          saveEncryptedApiKey('groq', keys.groqApiKey);
        }
        if (typeof keys.geminiApiKey === 'string') {
          saveEncryptedApiKey('gemini', keys.geminiApiKey);
        }
      }
      return getAiStatus();
    },
  );

  ipcMain.handle(
    'clearcue:process-question-audio',
    (_event, audioBuffer: unknown, mimeType: unknown) => {
      if (!audioBuffer || typeof mimeType !== 'string') return;
      const bytes =
        audioBuffer instanceof ArrayBuffer
          ? Buffer.from(audioBuffer)
          : ArrayBuffer.isView(audioBuffer)
            ? Buffer.from(
                audioBuffer.buffer,
                audioBuffer.byteOffset,
                audioBuffer.byteLength,
              )
            : null;
      if (!bytes) return;

      const emit = (payload: AiStreamEvent) => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        mainWindow.webContents.send('clearcue:ai-stream', payload);
      };

      void processQuestionAudio(bytes, mimeType, emit);
    },
  );

  ipcMain.handle('clearcue:cancel-ai-stream', () => {
    cancelActiveAiRequest();
  });
}

function configureMediaPermissions(): void {
  const allowedPermissions = new Set(['media', 'display-capture', 'audioCapture']);

  session.defaultSession.setPermissionRequestHandler(
    (_webContents, permission, callback) => {
      callback(allowedPermissions.has(permission));
    },
  );

  session.defaultSession.setDisplayMediaRequestHandler(
    (_request, callback) => {
      desktopCapturer
        .getSources({ types: ['screen'] })
        .then((sources) => {
          const primary = sources[0];
          if (!primary) {
            callback({});
            return;
          }
          callback({
            video: primary,
            audio: process.platform === 'win32' ? 'loopback' : undefined,
          });
        })
        .catch(() => {
          callback({});
        });
    },
    { useSystemPicker: false },
  );
}

function configureProductionCsp(): void {
  if (process.env.VITE_DEV_SERVER_URL) return;

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:;",
        ],
      },
    });
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (!mainWindow.isVisible()) {
      toggleWindowVisibility();
    }
  });

  app.whenReady().then(() => {
    configureProductionCsp();
    configureMediaPermissions();
    registerIpcHandlers();
    createMainWindow();
    createTray();

    registerGlobalShortcuts({
      onToggleVisibility: toggleWindowVisibility,
      onToggleLock: () => setLockedState(!getStoredSettings().isLocked),
      onAction: (action: ShortcutAction) => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        mainWindow.webContents.send('clearcue:shortcut-action', action);
      },
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      } else if (mainWindow && !mainWindow.isVisible()) {
        toggleWindowVisibility();
      }
    });
  }).catch((err) => {
    console.error('[ClearCue] Startup failed:', err);
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('will-quit', () => {
    cancelActiveAiRequest();
    unregisterAllShortcuts();
  });
}
