import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { AppSettings, ClearCueAPI, ShortcutAction } from './types';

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
};

contextBridge.exposeInMainWorld('clearCueAPI', api);
