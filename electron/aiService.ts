import { getDecryptedApiKey, getStoredSettings } from './store';
import type { AiLanguage, AiStreamEvent } from './types';

const GROQ_STT_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODELS_URL = 'https://api.groq.com/openai/v1/models';
const GEMINI_STREAM_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:streamGenerateContent?alt=sse';

const GROQ_STT_MODEL = 'whisper-large-v3-turbo';
const PREFERRED_GROQ_CHAT_MODELS = [
  'openai/gpt-oss-20b',
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
  'qwen/qwen3.8-27b',
  'qwen/qwen3-32b',
  'openai/gpt-oss-120b',
  'meta-llama/llama-4-scout-17b-16e-instruct',
];

let cachedGroqModel: string | null = null;
let cachedGroqKeyHint: string | null = null;
let activeController: AbortController | null = null;

export function cancelActiveAiRequest(): void {
  if (activeController) {
    activeController.abort();
    activeController = null;
  }
}

function getFileExtension(mimeType: string): string {
  if (mimeType.includes('ogg')) return 'ogg';
  if (mimeType.includes('mp4') || mimeType.includes('m4a')) return 'm4a';
  if (mimeType.includes('wav')) return 'wav';
  return 'webm';
}

function buildSystemPrompt(userContext: string, language: AiLanguage): string {
  const langInstruction =
    language === 'id'
      ? 'Respond in Indonesian.'
      : language === 'en'
        ? 'Respond in English.'
        : 'Respond in the same language as the spoken question (Indonesian or English).';

  const contextBlock = userContext.trim()
    ? `\n\nSpeaker background / context to reference naturally when relevant:\n${userContext.trim()}`
    : '';

  return [
    'You are ClearCue, a real-time floating teleprompter assistant for live Q&A and interviews.',
    langInstruction,
    'Formatting rules for fast glance reading:',
    '- Reply with 3 to 4 concise bullet points using `- ` and **bold** key phrases.',
    '- Keep the total answer under 90 words.',
    '- No preamble, no filler, no meta commentary—start immediately with the answer points.',
    '- Prioritize concrete actions, metrics, or examples over generic textbook definitions.',
  ].join('\n') + contextBlock;
}

async function parseErrorMessage(response: Response, providerName: string): Promise<string> {
  if (response.status === 401 || response.status === 403) {
    return `${providerName} API key tidak valid atau ditolak (HTTP ${response.status}). Periksa kembali key di AI Settings.`;
  }
  if (response.status === 429) {
    return `${providerName} mencapai batas rate limit Free Tier (HTTP 429). Tunggu beberapa detik lalu coba lagi.`;
  }
  try {
    const text = await response.text();
    const parsed = JSON.parse(text) as { error?: { message?: string } };
    if (parsed.error?.message) {
      return `${providerName} error: ${parsed.error.message}`;
    }
  } catch {
    // Fallback to HTTP status
  }
  return `${providerName} gagal merespons (HTTP ${response.status}).`;
}

async function transcribeWithGroq(
  audioBytes: Buffer,
  mimeType: string,
  language: AiLanguage,
  groqKey: string,
  signal: AbortSignal,
): Promise<string> {
  const ext = getFileExtension(mimeType);
  const cleanMime = mimeType.split(';')[0] || 'audio/webm';
  const form = new FormData();
  const blob = new Blob([new Uint8Array(audioBytes)], { type: cleanMime });

  form.append('file', blob, `question.${ext}`);
  form.append('model', GROQ_STT_MODEL);
  form.append('response_format', 'json');
  if (language !== 'auto') {
    form.append('language', language);
  }

  const response = await fetch(GROQ_STT_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${groqKey}`,
    },
    body: form,
    signal,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Groq Whisper'));
  }

  const data = (await response.json()) as { text?: string };
  return (data.text ?? '').trim();
}

async function consumeSseStream(
  body: ReadableStream<Uint8Array>,
  onJsonEvent: (payload: unknown) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') continue;

      try {
        onJsonEvent(JSON.parse(dataStr));
      } catch {
        // Ignore partial or non-JSON keepalive frames
      }
    }
  }
}

async function resolveGroqChatModel(
  groqKey: string,
  signal: AbortSignal,
): Promise<string> {
  const keyHint = groqKey.slice(-8);
  if (cachedGroqModel && cachedGroqKeyHint === keyHint) {
    return cachedGroqModel;
  }

  try {
    const response = await fetch(GROQ_MODELS_URL, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${groqKey}`,
      },
      signal,
    });

    if (response.ok) {
      const data = (await response.json()) as {
        data?: Array<{ id?: string; active?: boolean }>;
      };
      const availableIds = (data.data ?? [])
        .filter((m) => m.id && m.active !== false)
        .map((m) => m.id!)
        .filter(
          (id) =>
            !/whisper|guard|safeguard|orpheus|tts|embed|audio|prompt/i.test(id),
        );

      for (const preferred of PREFERRED_GROQ_CHAT_MODELS) {
        if (availableIds.includes(preferred)) {
          cachedGroqModel = preferred;
          cachedGroqKeyHint = keyHint;
          return preferred;
        }
      }

      if (availableIds[0]) {
        cachedGroqModel = availableIds[0];
        cachedGroqKeyHint = keyHint;
        return availableIds[0];
      }
    }
  } catch (err) {
    if (signal.aborted) throw err;
  }

  return PREFERRED_GROQ_CHAT_MODELS[0]!;
}

async function streamFromGroq(
  transcript: string,
  systemPrompt: string,
  groqKey: string,
  signal: AbortSignal,
  onDelta: (text: string) => void,
): Promise<string> {
  const model = await resolveGroqChatModel(groqKey, signal);

  const response = await fetch(GROQ_CHAT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${groqKey}`,
    },
    body: JSON.stringify({
      model,
      stream: true,
      temperature: 0.4,
      max_tokens: 700,
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: `Spoken question / prompt:\n"${transcript}"`,
        },
      ],
    }),
    signal,
  });

  if (!response.ok || !response.body) {
    cachedGroqModel = null;
    throw new Error(await parseErrorMessage(response, 'Groq LLM'));
  }

  let fullAnswer = '';
  await consumeSseStream(response.body, (payload) => {
    const chunk = (
      payload as {
        choices?: Array<{ delta?: { content?: string } }>;
      }
    ).choices?.[0]?.delta?.content;

    if (chunk) {
      fullAnswer += chunk;
      onDelta(chunk);
    }
  });

  return fullAnswer.trim();
}

async function streamFromGemini(
  transcript: string,
  systemPrompt: string,
  geminiKey: string,
  signal: AbortSignal,
  onDelta: (text: string) => void,
): Promise<string> {
  const response = await fetch(GEMINI_STREAM_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': geminiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: `Spoken question / prompt:\n"${transcript}"` }],
        },
      ],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 300,
      },
    }),
    signal,
  });

  if (!response.ok || !response.body) {
    throw new Error(await parseErrorMessage(response, 'Gemini API'));
  }

  let fullAnswer = '';
  await consumeSseStream(response.body, (payload) => {
    const parts = (
      payload as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      }
    ).candidates?.[0]?.content?.parts;

    if (!parts) return;
    for (const part of parts) {
      if (part.text) {
        fullAnswer += part.text;
        onDelta(part.text);
      }
    }
  });

  return fullAnswer.trim();
}

export async function processQuestionAudio(
  audioBytes: Buffer,
  mimeType: string,
  emit: (event: AiStreamEvent) => void,
): Promise<void> {
  cancelActiveAiRequest();
  const controller = new AbortController();
  activeController = controller;

  try {
    if (audioBytes.byteLength < 512) {
      emit({
        type: 'error',
        message: 'Rekaman audio terlalu singkat. Tahan lebih lama saat pertanyaan diucapkan.',
      });
      return;
    }

    const groqKey = getDecryptedApiKey('groq');
    if (!groqKey) {
      emit({
        type: 'error',
        message: 'Groq API key belum diisi. Buka AI Settings untuk menambahkan key gratis (console.groq.com).',
      });
      return;
    }

    const { ai } = getStoredSettings();
    if (ai.llmProvider === 'gemini' && !getDecryptedApiKey('gemini')) {
      emit({
        type: 'error',
        message: 'Gemini API key belum diisi, atau ubah LLM Provider ke Groq di AI Settings.',
      });
      return;
    }

    emit({ type: 'transcribing' });

    const transcript = await transcribeWithGroq(
      audioBytes,
      mimeType,
      ai.language,
      groqKey,
      controller.signal,
    );

    if (transcript.length < 2) {
      emit({
        type: 'error',
        message: 'Tidak ada ucapan yang tertangkap. Pastikan sumber audio (System Audio / Mic) sudah sesuai.',
      });
      return;
    }

    emit({ type: 'transcript', text: transcript });

    const systemPrompt = buildSystemPrompt(ai.userContext, ai.language);
    let answer = '';

    if (ai.llmProvider === 'gemini') {
      const geminiKey = getDecryptedApiKey('gemini')!;
      answer = await streamFromGemini(
        transcript,
        systemPrompt,
        geminiKey,
        controller.signal,
        (text) => emit({ type: 'delta', text }),
      );
    } else {
      answer = await streamFromGroq(
        transcript,
        systemPrompt,
        groqKey,
        controller.signal,
        (text) => emit({ type: 'delta', text }),
      );
    }

    emit({ type: 'done', transcript, answer });
  } catch (err) {
    if (controller.signal.aborted) {
      return;
    }
    const message =
      err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses AI Q&A.';
    emit({ type: 'error', message });
  } finally {
    if (activeController === controller) {
      activeController = null;
    }
  }
}
