/**
 * Auto captions for the Videos editor: one short audio clip in, timed words out.
 *
 * The browser sends only the part of the video that plays (a few hundred KB of mono audio), the
 * function checks it, asks Groq Whisper (OpenAI Whisper when Groq fails) for word timestamps and
 * returns them. Nothing is stored.
 * Pure helpers live here so they are unit tested with a mocked `fetch`.
 *
 * Plan: docs/workflow/in-progress/marketing-video-editor-mobile-first-refine.md §4.9.
 */

import { recordProviderSpend, stepsWithinBudget } from './ai/providerBudget.ts';
import { providerKeys } from './ai/providers.ts';
import {
  SpeechProviderError,
  transcribeSpeech,
  type SpeechProvider,
} from './ai/speechTransport.ts';
import { runAfterResponse } from './backgroundTask.ts';

export const CAPTION_AUDIO_MAX_BYTES = 2 * 1024 * 1024;
/** The editor caps a video at 60 s; allow a little slack for container rounding. */
export const CAPTION_AUDIO_MAX_SECONDS = 65;
export const CAPTION_MAX_WORDS = 600;

export type CaptionStep = {
  provider: SpeechProvider;
  model: string;
  /** List price, USD per hour of audio. */
  usdPerHour: number;
  minBilledSeconds: number;
};

/**
 * Tried in order. Groq bills at least 10 seconds per request. `whisper-1` is the only OpenAI
 * transcription model that returns word timestamps ($0.006 a minute); OpenAI shuts it down on
 * Feb 26, 2027 (developers.openai.com/api/docs/guides/speech-to-text).
 */
export const CAPTION_STEPS: readonly CaptionStep[] = [
  { provider: 'groq', model: 'whisper-large-v3-turbo', usdPerHour: 0.04, minBilledSeconds: 10 },
  { provider: 'openai', model: 'whisper-1', usdPerHour: 0.36, minBilledSeconds: 1 },
];

export type CaptionWord = { text: string; startMs: number; endMs: number };

/**
 * Read a request body but never more than `maxBytes`. `Content-Length` can be missing (chunked) or
 * wrong, so the cap has to be enforced on the bytes actually received. Returns null when the body
 * is empty or over the cap, and stops reading as soon as it is over.
 */
export async function readBoundedBody(req: Request, maxBytes: number): Promise<Uint8Array | null> {
  const reader = req.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  if (total === 0) return null;
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

export type CaptionLanguage = 'auto' | 'en' | 'tl';

export function parseCaptionLanguage(value: unknown): CaptionLanguage {
  return value === 'en' || value === 'tl' ? value : 'auto';
}

/** Audio type from the first bytes, so the file name and MIME header cannot be trusted alone. */
export function sniffAudioMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  const ascii = (start: number, length: number) =>
    String.fromCharCode(...bytes.slice(start, start + length));
  if (ascii(4, 4) === 'ftyp') return 'audio/mp4';
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return 'audio/webm';
  }
  if (ascii(0, 4) === 'OggS') return 'audio/ogg';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WAVE') return 'audio/wav';
  if (ascii(0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0)) {
    return 'audio/mpeg';
  }
  return null;
}

export function extensionForAudioMime(mime: string): string {
  switch (mime) {
    case 'audio/mp4':
      return 'm4a';
    case 'audio/webm':
      return 'webm';
    case 'audio/ogg':
      return 'ogg';
    case 'audio/wav':
      return 'wav';
    default:
      return 'mp3';
  }
}

/** Estimated provider cost for `seconds` of audio (billed in whole seconds, with a minimum). */
export function captionCostUsd(seconds: number, step: CaptionStep): number {
  const billed = Math.max(step.minBilledSeconds, Math.ceil(Math.max(0, seconds)));
  return (billed / 3600) * step.usdPerHour;
}

type RawWord = { word?: unknown; start?: unknown; end?: unknown };

/**
 * Whisper words to clean, ordered, non-overlapping words in milliseconds. Drops empty words,
 * fixes backwards or overlapping times and caps the count.
 */
export function normalizeWords(raw: unknown, maxMs: number): CaptionWord[] {
  if (!Array.isArray(raw)) return [];
  const words: CaptionWord[] = [];
  let cursor = 0;
  for (const entry of raw as RawWord[]) {
    if (words.length >= CAPTION_MAX_WORDS) break;
    const text = typeof entry?.word === 'string' ? entry.word.trim() : '';
    const { start, end } = entry ?? {};
    // A word without both times cannot be placed, and must not look like speech at 0:00.
    if (!text || typeof start !== 'number' || typeof end !== 'number') continue;
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    if (start < 0 && end <= 0) continue; // before the clip
    let startMs = Math.max(cursor, Math.round(start * 1000));
    if (startMs >= maxMs) continue;
    let endMs = Math.max(startMs + 1, Math.round(end * 1000));
    endMs = Math.min(endMs, maxMs);
    if (endMs <= startMs) startMs = Math.max(0, endMs - 1);
    words.push({ text: text.slice(0, 60), startMs, endMs });
    cursor = endMs;
  }
  return words;
}

export type TranscribeResult = {
  words: CaptionWord[];
  language: string | null;
  seconds: number;
  /** The step that answered, for metering. */
  step: CaptionStep;
};

/** Account, key or model problems: the audio is fine, so the next provider can take it. */
const ACCOUNT_STATUSES: ReadonlySet<number | null> = new Set([401, 402, 403, 404]);

function failsOver(error: unknown): boolean {
  return (
    error instanceof SpeechProviderError && (error.retryable || ACCOUNT_STATUSES.has(error.status))
  );
}

/** For a step with another one after it, so a hung Groq still falls back within the caller's limit. */
const CAPTION_STEP_TIMEOUT_MS = 25_000;

/**
 * Speech to clean caption words, through the AI gateway's speech transport: the first configured
 * step in CAPTION_STEPS under its provider's budget cap, then the next one when it fails over.
 */
export async function transcribeCaptions(input: {
  bytes: Uint8Array;
  mime: string;
  language: CaptionLanguage;
  /** Length of the clip; words after it are dropped. Null when the caller does not know it. */
  clipSeconds: number | null;
  keyFor?: (provider: SpeechProvider) => string | undefined;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}): Promise<TranscribeResult> {
  const keyFor = input.keyFor ?? ((provider: SpeechProvider) => providerKeys(provider)[0]);
  const configured = CAPTION_STEPS.flatMap((step) => {
    const apiKey = keyFor(step.provider);
    return apiKey ? [{ provider: step.provider, step, apiKey }] : [];
  });
  if (configured.length === 0) {
    throw new SpeechProviderError('Speech service is not configured', false);
  }
  const steps = await stepsWithinBudget(configured);
  if (steps.length === 0) throw new SpeechProviderError('Speech budget cap is reached', false);

  const clipSeconds = Math.min(
    input.clipSeconds ?? CAPTION_AUDIO_MAX_SECONDS,
    CAPTION_AUDIO_MAX_SECONDS
  );
  let lastError: unknown = null;
  for (const [index, { step, apiKey }] of steps.entries()) {
    const last = index === steps.length - 1;
    try {
      const raw = await transcribeSpeech({
        provider: step.provider,
        apiKey,
        bytes: input.bytes,
        mime: input.mime,
        model: step.model,
        fileName: `audio.${extensionForAudioMime(input.mime)}`,
        language: input.language === 'auto' ? null : input.language,
        fetchImpl: input.fetchImpl,
        signal: AbortSignal.any([
          ...(input.signal ? [input.signal] : []),
          ...(last ? [] : [AbortSignal.timeout(CAPTION_STEP_TIMEOUT_MS)]),
        ]),
      });
      const words = normalizeWords(raw.words, Math.round(clipSeconds * 1000));
      if (words.length === 0 && !raw.silent) {
        throw new SpeechProviderError(
          'Speech service sent no word inside the clip',
          true,
          200,
          raw.seconds
        );
      }
      return {
        words,
        language: raw.language,
        seconds: raw.seconds,
        step,
      };
    } catch (error) {
      if (error instanceof SpeechProviderError && error.status === 200) {
        // An unusable answer is still billed, for the length the provider measured or else the clip.
        const spent = captionCostUsd(error.seconds || clipSeconds, step);
        await runAfterResponse('ai-provider-spend', () =>
          recordProviderSpend(step.provider, spent)
        );
      }
      if (input.signal?.aborted || !failsOver(error)) throw error;
      lastError = error;
    }
  }
  throw lastError;
}
