import {
  FileText,
  GripHorizontal,
  Lock,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shield,
  ShieldOff,
  Unlock,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { StatusBadge } from './StatusBadge';

interface ControlBarProps {
  onResetScroll: () => void;
}

export function ControlBar({ onResetScroll }: ControlBarProps) {
  const isPlaying = useAppStore((s) => s.isPlaying);
  const isLocked = useAppStore((s) => s.isLocked);
  const privacyShield = useAppStore((s) => s.privacyShield);
  const opacity = useAppStore((s) => s.opacity);
  const fontSize = useAppStore((s) => s.fontSize);
  const scrollSpeed = useAppStore((s) => s.scrollSpeed);
  const marginX = useAppStore((s) => s.marginX);
  const isEditorOpen = useAppStore((s) => s.isEditorOpen);

  const togglePlay = useAppStore((s) => s.togglePlay);
  const toggleLock = useAppStore((s) => s.toggleLock);
  const togglePrivacyShield = useAppStore((s) => s.togglePrivacyShield);
  const setOpacity = useAppStore((s) => s.setOpacity);
  const setFontSize = useAppStore((s) => s.setFontSize);
  const adjustScrollSpeed = useAppStore((s) => s.adjustScrollSpeed);
  const setMarginX = useAppStore((s) => s.setMarginX);
  const toggleEditor = useAppStore((s) => s.toggleEditor);

  if (isLocked) {
    return null;
  }

  return (
    <header className="drag-region flex items-center justify-between gap-2 border-b border-white/10 bg-zinc-900/70 px-2.5 py-1.5 text-xs text-zinc-200">
      {/* Left: Drag Handle & Playback Controls */}
      <div className="flex items-center gap-1.5">
        <span
          className="flex items-center text-zinc-500"
          title="Drag here to move window"
        >
          <GripHorizontal className="h-3.5 w-3.5" />
        </span>

        <button
          type="button"
          onClick={togglePlay}
          className={`no-drag inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition ${
            isPlaying
              ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
              : 'bg-white/10 text-zinc-100 hover:bg-white/20'
          }`}
          title="Play / Pause (Ctrl/Cmd + Shift + Space)"
        >
          {isPlaying ? (
            <Pause className="h-3.5 w-3.5" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">
            {isPlaying ? 'Pause' : 'Play'}
          </span>
        </button>

        <button
          type="button"
          onClick={onResetScroll}
          className="no-drag rounded-md p-1 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
          title="Scroll to top"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        {/* Speed Stepper */}
        <div
          className="no-drag flex items-center rounded-md border border-white/10 bg-zinc-950/60"
          title="Scroll speed (px/sec)"
        >
          <button
            type="button"
            onClick={() => adjustScrollSpeed(-6)}
            className="px-1.5 py-1 text-zinc-400 transition hover:text-zinc-100"
            aria-label="Decrease scroll speed"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="min-w-[38px] text-center text-[11px] tabular-nums text-zinc-300">
            {scrollSpeed}px
          </span>
          <button
            type="button"
            onClick={() => adjustScrollSpeed(6)}
            className="px-1.5 py-1 text-zinc-400 transition hover:text-zinc-100"
            aria-label="Increase scroll speed"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Center: Typography, Margin & Opacity */}
      <div className="flex items-center gap-2">
        {/* Font Size */}
        <div
          className="no-drag flex items-center rounded-md border border-white/10 bg-zinc-950/60"
          title="Font size (14px–36px)"
        >
          <button
            type="button"
            onClick={() => setFontSize(fontSize - 2)}
            className="px-1.5 py-1 text-zinc-400 transition hover:text-zinc-100"
            aria-label="Decrease font size"
          >
            <span className="text-[10px] font-semibold">A-</span>
          </button>
          <span className="min-w-[26px] text-center text-[11px] tabular-nums text-zinc-300">
            {fontSize}
          </span>
          <button
            type="button"
            onClick={() => setFontSize(fontSize + 2)}
            className="px-1.5 py-1 text-zinc-400 transition hover:text-zinc-100"
            aria-label="Increase font size"
          >
            <span className="text-[11px] font-semibold">A+</span>
          </button>
        </div>

        {/* Margin Width */}
        <div
          className="no-drag hidden md:flex items-center rounded-md border border-white/10 bg-zinc-950/60"
          title="Horizontal margin (px)"
        >
          <button
            type="button"
            onClick={() => setMarginX(marginX - 8)}
            className="px-1.5 py-1 text-[10px] text-zinc-400 transition hover:text-zinc-100"
            aria-label="Decrease horizontal margin"
          >
            ↔-
          </button>
          <span className="min-w-[24px] text-center text-[11px] tabular-nums text-zinc-300">
            {marginX}
          </span>
          <button
            type="button"
            onClick={() => setMarginX(marginX + 8)}
            className="px-1.5 py-1 text-[10px] text-zinc-400 transition hover:text-zinc-100"
            aria-label="Increase horizontal margin"
          >
            ↔+
          </button>
        </div>

        {/* Opacity Slider */}
        <label
          className="no-drag flex items-center gap-1.5 text-[11px] text-zinc-400"
          title={`Window opacity: ${Math.round(opacity * 100)}%`}
        >
          <span className="hidden sm:inline">Opacity</span>
          <input
            type="range"
            min={0.25}
            max={1}
            step={0.05}
            value={opacity}
            onChange={(e) => setOpacity(parseFloat(e.target.value))}
            className="h-1 w-14 cursor-pointer accent-emerald-400"
            aria-label="Window opacity"
          />
        </label>
      </div>

      {/* Right: Privacy Shield, Script Editor & Presenter Mode Lock */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={togglePrivacyShield}
          className="no-drag flex items-center gap-1 rounded-md p-1 transition hover:bg-white/10"
          title="Toggle Privacy Shield (Hide from screen capture)"
        >
          <StatusBadge privacyShield={privacyShield} isLocked={isLocked} />
          <span className="sr-only">
            {privacyShield ? (
              <Shield className="h-3.5 w-3.5" />
            ) : (
              <ShieldOff className="h-3.5 w-3.5" />
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleEditor}
          className={`no-drag inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
            isEditorOpen
              ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
              : 'bg-white/10 text-zinc-200 hover:bg-white/20'
          }`}
          title="Open / Close Script Editor"
        >
          <FileText className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Scripts</span>
        </button>

        <button
          type="button"
          onClick={toggleLock}
          className="no-drag inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-zinc-100 transition hover:bg-emerald-500/25 hover:text-emerald-200"
          title="Enter Presenter Mode / Click-Through Lock (Ctrl/Cmd + Shift + L)"
        >
          {isLocked ? (
            <Lock className="h-3.5 w-3.5" />
          ) : (
            <Unlock className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">Lock</span>
        </button>
      </div>
    </header>
  );
}
