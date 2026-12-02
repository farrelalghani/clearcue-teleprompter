import { useState } from 'react';
import { Check, KeyRound, ShieldCheck, Sparkles, X } from 'lucide-react';
import type {
  AiLanguage,
  AudioSourceMode,
  LlmProvider,
} from '../../electron/types';
import { useAppStore } from '../store/useAppStore';

export function AiSettingsDrawer() {
  const isAiSettingsOpen = useAppStore((s) => s.isAiSettingsOpen);
  const isLocked = useAppStore((s) => s.isLocked);
  const aiConfig = useAppStore((s) => s.aiConfig);
  const aiStatus = useAppStore((s) => s.aiStatus);

  const setAiSettingsOpen = useAppStore((s) => s.setAiSettingsOpen);
  const updateAiConfig = useAppStore((s) => s.updateAiConfig);
  const saveApiKeys = useAppStore((s) => s.saveApiKeys);

  const [groqInput, setGroqInput] = useState('');
  const [geminiInput, setGeminiInput] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);

  if (!isAiSettingsOpen || isLocked) {
    return null;
  }

  const handleSaveKeys = async () => {
    setKeyError(null);
    const payload: { groqApiKey?: string; geminiApiKey?: string } = {};
    if (groqInput.trim()) payload.groqApiKey = groqInput.trim();
    if (geminiInput.trim()) payload.geminiApiKey = geminiInput.trim();

    if (!payload.groqApiKey && !payload.geminiApiKey) return;

    try {
      await saveApiKeys(payload);
      setGroqInput('');
      setGeminiInput('');
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    } catch (err) {
      setKeyError(
        err instanceof Error ? err.message : 'Gagal menyimpan API key.',
      );
    }
  };

  const handleClearKey = async (provider: LlmProvider) => {
    setKeyError(null);
    try {
      await saveApiKeys(
        provider === 'groq' ? { groqApiKey: '' } : { geminiApiKey: '' },
      );
    } catch (err) {
      setKeyError(
        err instanceof Error ? err.message : 'Gagal menghapus API key.',
      );
    }
  };

  return (
    <aside className="no-drag editor-scrollbar absolute inset-x-0 bottom-0 top-[41px] z-20 overflow-y-auto bg-zinc-950/95 p-3 text-xs text-zinc-200 backdrop-blur-lg">
      <div className="mb-2.5 flex items-center justify-between border-b border-white/10 pb-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
          <span className="font-semibold text-zinc-100">
            Live AI Q&amp;A Settings (Free Tier BYOK)
          </span>
          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-zinc-400">
            Ctrl/Cmd+Shift+A
          </span>
        </div>
        <button
          type="button"
          onClick={() => setAiSettingsOpen(false)}
          className="rounded-md p-1 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
          title="Close AI settings"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Left Column: Audio & Model Selection */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                Audio Input
              </span>
              <select
                value={aiConfig.audioSource}
                onChange={(e) =>
                  updateAiConfig({
                    audioSource: e.target.value as AudioSourceMode,
                  })
                }
                className="w-full rounded-md border border-white/10 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-100 outline-none focus:border-emerald-400/50"
              >
                <option value="system">System Audio</option>
                <option value="microphone">Microphone</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                LLM Answer
              </span>
              <select
                value={aiConfig.llmProvider}
                onChange={(e) =>
                  updateAiConfig({
                    llmProvider: e.target.value as LlmProvider,
                  })
                }
                className="w-full rounded-md border border-white/10 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-100 outline-none focus:border-emerald-400/50"
              >
                <option value="groq">Groq Llama 3.3</option>
                <option value="gemini">Gemini Flash</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                Language
              </span>
              <select
                value={aiConfig.language}
                onChange={(e) =>
                  updateAiConfig({ language: e.target.value as AiLanguage })
                }
                className="w-full rounded-md border border-white/10 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-100 outline-none focus:border-emerald-400/50"
              >
                <option value="auto">Auto (ID/EN)</option>
                <option value="id">Indonesia</option>
                <option value="en">English</option>
              </select>
            </label>
          </div>

          {/* API Keys */}
          <div className="space-y-2 rounded-lg border border-white/10 bg-zinc-900/50 p-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-300">
                <KeyRound className="h-3 w-3 text-emerald-400" />
                API Keys (Encrypted via OS safeStorage)
              </span>
              {aiStatus.encryptionAvailable && (
                <span title="OS-level encryption active">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  type="password"
                  value={groqInput}
                  onChange={(e) => setGroqInput(e.target.value)}
                  placeholder={
                    aiStatus.hasGroqKey
                      ? 'Groq Key saved (enter new to replace)'
                      : 'Groq API Key (required for Whisper STT)'
                  }
                  className="flex-1 rounded border border-white/10 bg-zinc-950/80 px-2 py-1 text-[11px] text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-emerald-400/50"
                />
                {aiStatus.hasGroqKey && (
                  <button
                    type="button"
                    onClick={() => void handleClearKey('groq')}
                    className="rounded border border-white/10 px-1.5 py-1 text-[10px] text-zinc-400 hover:border-rose-400/40 hover:text-rose-300"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="password"
                  value={geminiInput}
                  onChange={(e) => setGeminiInput(e.target.value)}
                  placeholder={
                    aiStatus.hasGeminiKey
                      ? 'Gemini Key saved (enter new to replace)'
                      : 'Gemini API Key (optional, if LLM = Gemini)'
                  }
                  className="flex-1 rounded border border-white/10 bg-zinc-950/80 px-2 py-1 text-[11px] text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-emerald-400/50"
                />
                {aiStatus.hasGeminiKey && (
                  <button
                    type="button"
                    onClick={() => void handleClearKey('gemini')}
                    className="rounded border border-white/10 px-1.5 py-1 text-[10px] text-zinc-400 hover:border-rose-400/40 hover:text-rose-300"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between pt-0.5">
              <span className="text-[10px] text-zinc-500">
                Free keys: console.groq.com / aistudio.google.com
              </span>
              <button
                type="button"
                onClick={() => void handleSaveKeys()}
                disabled={!groqInput.trim() && !geminiInput.trim()}
                className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/30 disabled:opacity-40"
              >
                {savedNotice ? (
                  <>
                    <Check className="h-3 w-3" /> Saved
                  </>
                ) : (
                  'Save Keys'
                )}
              </button>
            </div>
            {keyError && (
              <p className="text-[10px] text-rose-400">{keyError}</p>
            )}
          </div>
        </div>

        {/* Right Column: Personal Context / CV / Role Notes */}
        <div className="flex flex-col space-y-1">
          <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
            Speaker Context / Resume Notes (Optional)
          </span>
          <textarea
            value={aiConfig.userContext}
            onChange={(e) => updateAiConfig({ userContext: e.target.value })}
            placeholder="Paste your role, tech stack, achievements, or project notes (e.g. Full-Stack TS/React/Electron, built ClearCue...) so AI answers match your real background."
            className="editor-scrollbar min-h-[122px] flex-1 resize-none rounded-lg border border-white/10 bg-zinc-900/70 p-2 text-[11px] leading-relaxed text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-emerald-400/50"
          />
        </div>
      </div>
    </aside>
  );
}
