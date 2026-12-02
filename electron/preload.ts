import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type {
  AiStreamEvent,
  AppSettings,
  ClearCueAPI,
  ShortcutAction,
} from './types';

const api: ClearCueAPI = {
  toggleClickThrough: (locked: boolean) =>
    ipcRenderer.invoke('clearcue:toggle-click-through', locked),

  toggleContentProtection: (enabled: boolean) =>
    ipcRenderer.invoke('clearcue:toggle-content-protection', enabled),

  setWindowOpacity: (value: number) =>
    ipcRenderer.invoke('clearcue:set-opacity', value),

  getSettings: () => ipcRenderer.invoke('clearcue:get-settings'),

  saveSettings: (settings: Partial<AppSettings>) =>
    ipcRenderer.invoke('clearcue:save-settings', settings),

  resetWindowPosition: () =>
    ipcRenderer.invoke('clearcue:reset-position'),

  getAiStatus: () => ipcRenderer.invoke('clearcue:ai-status'),

  saveApiKeys: (keys) => ipcRenderer.invoke('clearcue:save-api-keys', keys),

  processQuestionAudio: (audioBuffer: ArrayBuffer, mimeType: string) =>
    ipcRenderer.invoke('clearcue:process-question-audio', audioBuffer, mimeType),

  cancelAiStream: () => ipcRenderer.invoke('clearcue:cancel-ai-stream'),

  onShortcutAction: (callback: (action: ShortcutAction) => void) => {
    const listener = (_event: IpcRendererEvent, action: ShortcutAction) => {
      callback(action);
    };
    ipcRenderer.on('clearcue:shortcut-action', listener);
    return () => {
      ipcRenderer.removeListener('clearcue:shortcut-action', listener);
    };
  },

  onStateSync: (callback: (partial: Partial<AppSettings>) => void) => {
    const listener = (
      _event: IpcRendererEvent,
      partial: Partial<AppSettings>,
    ) => {
      callback(partial);
    };
    ipcRenderer.on('clearcue:state-sync', listener);
    return () => {
      ipcRenderer.removeListener('clearcue:state-sync', listener);
    };
  },

  onAiStream: (callback: (event: AiStreamEvent) => void) => {
    const listener = (_event: IpcRendererEvent, payload: AiStreamEvent) => {
      callback(payload);
    };
    ipcRenderer.on('clearcue:ai-stream', listener);
    return () => {
      ipcRenderer.removeListener('clearcue:ai-stream', listener);
    };
  },
};

contextBridge.exposeInMainWorld('clearCueAPI', api);
