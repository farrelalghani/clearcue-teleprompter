import { globalShortcut } from 'electron';
import type { ShortcutAction } from './types';

export interface ShortcutHandlers {
  onToggleVisibility: () => void;
  onToggleLock: () => void;
  onAction: (action: ShortcutAction) => void;
}

interface ShortcutBinding {
  accelerators: string[];
  handler: () => void;
}

/**
 * Registers global keyboard shortcuts that work even when ClearCue is locked
 * (non-focusable / click-through) and another presentation window is active.
 */
export function registerGlobalShortcuts(handlers: ShortcutHandlers): void {
  globalShortcut.unregisterAll();

  const bindings: ShortcutBinding[] = [
    {
      accelerators: ['CommandOrControl+Shift+H'],
      handler: handlers.onToggleVisibility,
    },
    {
      accelerators: ['CommandOrControl+Shift+L'],
      handler: handlers.onToggleLock,
    },
    {
      accelerators: ['CommandOrControl+Shift+Space'],
      handler: () => handlers.onAction('toggle-play'),
    },
    {
      accelerators: ['CommandOrControl+Shift+A'],
      handler: () => handlers.onAction('toggle-listen'),
    },
    {
      accelerators: ['CommandOrControl+Shift+Up'],
      handler: () => handlers.onAction('nudge-up'),
    },
    {
      accelerators: ['CommandOrControl+Shift+Down'],
      handler: () => handlers.onAction('nudge-down'),
    },
    {
      // Support both Plus and '=' since '+' is Shift+'=' on standard US keyboards
      accelerators: [
        'CommandOrControl+Shift+Plus',
        'CommandOrControl+Shift+=',
        'CommandOrControl+Shift+numadd',
      ],
      handler: () => handlers.onAction('speed-up'),
    },
    {
      // Electron Accelerator uses '-' / '_' / 'numsub' rather than 'Minus'
      accelerators: [
        'CommandOrControl+Shift+-',
        'CommandOrControl+Shift+_',
        'CommandOrControl+Shift+numsub',
      ],
      handler: () => handlers.onAction('speed-down'),
    },
  ];

  for (const binding of bindings) {
    for (const accelerator of binding.accelerators) {
      try {
        if (globalShortcut.register(accelerator, binding.handler)) {
          break;
        }
      } catch {
        // Ignore unsupported accelerator strings on specific OS/keyboard layouts
      }
    }
  }
}

export function unregisterAllShortcuts(): void {
  globalShortcut.unregisterAll();
}
