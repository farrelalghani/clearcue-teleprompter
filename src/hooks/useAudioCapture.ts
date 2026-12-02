import { useCallback, useEffect, useRef, useState } from 'react';
import type { AudioSourceMode } from '../../electron/types';
import { useAppStore } from '../store/useAppStore';

const MAX_RECORDING_MS = 60_000;

function pickRecorderMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

async function acquireAudioStream(source: AudioSourceMode): Promise<MediaStream> {
  if (source === 'system') {
    const displayStream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: true,
    });

    // Drop video tracks immediately; ClearCue only processes spoken audio.
    for (const videoTrack of displayStream.getVideoTracks()) {
      videoTrack.stop();
      displayStream.removeTrack(videoTrack);
    }

    if (displayStream.getAudioTracks().length === 0) {
      throw new Error(
        'System Audio Loopback tidak tersedia di perangkat ini. Ubah Audio Source ke Microphone di AI Settings.',
      );
    }

    return displayStream;
  }

  return navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });
}

export function useAudioCapture() {
  const [audioLevel, setAudioLevel] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const maxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafLevelRef = useRef<number>(0);

  const aiPhase = useAppStore((s) => s.aiPhase);
  const aiConfig = useAppStore((s) => s.aiConfig);
  const aiStatus = useAppStore((s) => s.aiStatus);
  const setAiPhaseState = useAppStore((s) => s.setAiPhaseState);

  const cleanupMedia = useCallback(() => {
    if (maxTimerRef.current) {
      clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
    if (rafLevelRef.current) {
      cancelAnimationFrame(rafLevelRef.current);
      rafLevelRef.current = 0;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    recorderRef.current = null;
    setAudioLevel(0);
  }, []);

  const stopAndSubmit = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      cleanupMedia();
      return;
    }
    recorder.stop();
  }, [cleanupMedia]);

  const startListening = useCallback(async () => {
    if (!aiStatus.hasGroqKey) {
      setAiPhaseState({
        aiPhase: 'error',
        aiError:
          'Groq API key belum diisi. Klik tombol AI di toolbar untuk memasukkan key gratis dari console.groq.com.',
        viewMode: 'qa',
        isPlaying: false,
      });
      return;
    }

    if (aiConfig.llmProvider === 'gemini' && !aiStatus.hasGeminiKey) {
      setAiPhaseState({
        aiPhase: 'error',
        aiError:
          'Gemini API key belum diisi. Tambahkan key di AI Settings atau pilih Groq sebagai LLM Provider.',
        viewMode: 'qa',
        isPlaying: false,
      });
      return;
    }

    try {
      const stream = await acquireAudioStream(aiConfig.audioSource);
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = pickRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      // Lightweight audio-level meter for visual listening feedback
      try {
        const audioCtx = new AudioContext();
        audioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const sampleLevel = () => {
          analyser.getByteTimeDomainData(data);
          let peak = 0;
          for (let i = 0; i < data.length; i++) {
            const dev = Math.abs((data[i]! - 128) / 128);
            if (dev > peak) peak = dev;
          }
          setAudioLevel(Math.min(1, peak * 2.5));
          rafLevelRef.current = requestAnimationFrame(sampleLevel);
        };
        rafLevelRef.current = requestAnimationFrame(sampleLevel);
      } catch {
        // Level meter is purely visual; continue recording if AudioContext fails
      }

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const recordedMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: recordedMime });
        chunksRef.current = [];
        cleanupMedia();

        if (blob.size < 512) {
          setAiPhaseState({
            aiPhase: 'error',
            aiError: 'Audio terlalu singkat. Tahan lebih lama saat pertanyaan diucapkan.',
            viewMode: 'qa',
          });
          return;
        }

        setAiPhaseState({
          aiPhase: 'transcribing',
          aiTranscript: '',
          aiAnswer: '',
          aiError: null,
          viewMode: 'qa',
          isPlaying: false,
        });

        void blob.arrayBuffer().then((buffer) => {
          void window.clearCueAPI?.processQuestionAudio(buffer, recordedMime);
        });
      };

      recorder.start(250);
      setAiPhaseState({
        aiPhase: 'listening',
        aiError: null,
        viewMode: 'qa',
        isPlaying: false,
      });

      maxTimerRef.current = setTimeout(() => {
        stopAndSubmit();
      }, MAX_RECORDING_MS);
    } catch (err) {
      cleanupMedia();
      const message =
        err instanceof Error
          ? err.message
          : 'Gagal mengakses audio. Cek izin mikrofon atau System Audio Loopback.';
      setAiPhaseState({
        aiPhase: 'error',
        aiError: message,
        viewMode: 'qa',
      });
    }
  }, [
    aiConfig.audioSource,
    aiConfig.llmProvider,
    aiStatus.hasGeminiKey,
    aiStatus.hasGroqKey,
    cleanupMedia,
    setAiPhaseState,
    stopAndSubmit,
  ]);

  const toggleListen = useCallback(() => {
    if (aiPhase === 'listening') {
      stopAndSubmit();
      return;
    }
    if (aiPhase === 'transcribing' || aiPhase === 'streaming') {
      void window.clearCueAPI?.cancelAiStream();
      setAiPhaseState({ aiPhase: 'idle' });
      return;
    }
    void startListening();
  }, [aiPhase, setAiPhaseState, startListening, stopAndSubmit]);

  useEffect(() => {
    return () => {
      cleanupMedia();
    };
  }, [cleanupMedia]);

  return { audioLevel, toggleListen, stopAndSubmit };
}
