import { useEffect, useRef } from 'react';
import { AiSettingsDrawer } from './components/AiSettingsDrawer';
import { ControlBar } from './components/ControlBar';
import { PrompterView } from './components/PrompterView';
import { ScriptEditor } from './components/ScriptEditor';
import { StatusBadge } from './components/StatusBadge';
import { useAudioCapture } from './hooks/useAudioCapture';
import { useAutoScroll } from './hooks/useAutoScroll';
import { useAppStore } from './store/useAppStore';

const MANUAL_NUDGE_PX = 64;
const SPEED_STEP_PX = 8;

export function App() {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const hydrate = useAppStore((s) => s.hydrate);
  const applySyncedState = useAppStore((s) => s.applySyncedState);
  const handleAiStreamEvent = useAppStore((s) => s.handleAiStreamEvent);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const scrollSpeed = useAppStore((s) => s.scrollSpeed);
  const isLocked = useAppStore((s) => s.isLocked);
  const privacyShield = useAppStore((s) => s.privacyShield);
  const aiPhase = useAppStore((s) => s.aiPhase);
  const setPlaying = useAppStore((s) => s.setPlaying);
  const togglePlay = useAppStore((s) => s.togglePlay);
  const adjustScrollSpeed = useAppStore((s) => s.adjustScrollSpeed);

  const { audioLevel, toggleListen } = useAudioCapture();

  const { nudge, resetScroll, syncFromElement } = useAutoScroll({
    containerRef: scrollContainerRef,
    isPlaying,
    speedPxPerSec: scrollSpeed,
    onReachEnd: () => setPlaying(false),
  });

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    const api = window.clearCueAPI;
    if (!api) return;

    const unsubscribeShortcuts = api.onShortcutAction((action) => {
      switch (action) {
        case 'toggle-play':
          togglePlay();
          break;
        case 'toggle-listen':
          toggleListen();
          break;
        case 'nudge-up':
          nudge(-MANUAL_NUDGE_PX);
          break;
        case 'nudge-down':
          nudge(MANUAL_NUDGE_PX);
          break;
        case 'speed-up':
          adjustScrollSpeed(SPEED_STEP_PX);
          break;
        case 'speed-down':
          adjustScrollSpeed(-SPEED_STEP_PX);
          break;
        default:
          break;
      }
    });

    const unsubscribeSync = api.onStateSync((partial) => {
      applySyncedState(partial);
    });

    const unsubscribeAiStream = api.onAiStream((event) => {
      handleAiStreamEvent(event);
    });

    return () => {
      unsubscribeShortcuts();
      unsubscribeSync();
      unsubscribeAiStream();
    };
  }, [
    adjustScrollSpeed,
    applySyncedState,
    handleAiStreamEvent,
    nudge,
    toggleListen,
    togglePlay,
  ]);

  return (
    <main className="relative flex h-screen w-screen flex-col overflow-hidden rounded-xl border border-white/10 bg-zinc-950/75 text-zinc-100 backdrop-blur-md">
      <ControlBar
        onResetScroll={resetScroll}
        onToggleListen={toggleListen}
        audioLevel={audioLevel}
      />

      <PrompterView
        scrollContainerRef={scrollContainerRef}
        onUserScroll={syncFromElement}
      />

      <ScriptEditor />
      <AiSettingsDrawer />

      {/* Minimal corner badge visible in Presenter Mode (Click-Through Locked) */}
      {isLocked && (
        <div className="pointer-events-none absolute right-2.5 top-2 z-20">
          <StatusBadge
            privacyShield={privacyShield}
            isLocked={isLocked}
            aiPhase={aiPhase}
            compact
          />
        </div>
      )}
    </main>
  );
}

export default App;
