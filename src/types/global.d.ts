import type { ClearCueAPI } from '../../electron/types';

declare global {
  interface Window {
    clearCueAPI?: ClearCueAPI;
  }
}

export {};
