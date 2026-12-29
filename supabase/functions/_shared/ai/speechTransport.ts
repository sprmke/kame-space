/**
 * Speech-to-text transport (Groq Whisper, OpenAI Whisper). Lives in the AI gateway directory so the provider host,
 * key handling and error shaping stay in one place (scripts/dev/check-ai-gateway.mjs).
 *
 * It returns what the provider said and nothing else: callers own limits, metering and cleaning.
 * Provider error bodies are never forwarded; they can name models, keys and quotas.
 */

export const TRANSCRIPTION_URLS = {
  groq: 'https://api.groq.com/openai/v1/audio/transcriptions',
  openai: 'https://api.openai.com/v1/audio/transcriptions',
} as const;

/** Groq 400s about the account or the model, not the audio: the monthly spend limit is reached, or
 * the model is gone. */
const GROQ_FAILOVER_CODES: ReadonlySet<unknown> = new Set([
  'blocked_api_access',
  'model_decommissioned',
]);

export type SpeechProvider = keyof typeof TRANSCRIPTION_URLS;

export class SpeechProviderError extends Error {
  readonly retryable: boolean;
  /** HTTP status the provider answered with, null when it never answered. */
  readonly status: number | null;
  /** Audio length the provider measured for an answer that cannot be used, 0 when it did not say. */
  readonly seconds: number;
  constructor(message: string, retryable: boolean, status: number | null = null, seconds = 0) {
    super(message);
    this.name = 'SpeechProviderError';
    this.retryable = retryable;
    this.status = status;
    this.seconds = seconds;
  }
}

export type RawSpeechResult = {
  /** Words as the provider sent them, in seconds. Not yet cleaned. */
  words: unknown;
  /** The provider heard no speech. */
  silent: boolean;
  language: string | null;
  /** Audio length the provider measured, 0 when it did not say. */
  seconds: number;
};

export async function transcribeSpeech(input: {
  provider: SpeechProvider;
  apiKey: string;
  bytes: Uint8Array;
  mime: string;
  model: string;
  fileName: string;
  /** ISO code, or null to let the provider detect it. */
  language: string | null;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}): Promise<RawSpeechResult> {
  const form = new FormData();
  form.append('file', new File([input.bytes as BlobPart], input.fileName, { type: input.mime }));
  form.append('model', input.model);
  form.append('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'word');
  form.append('temperature', '0');
  if (input.language) form.append('language', input.language);

  let response: Response;
  try {
    response = await (input.fetchImpl ?? fetch)(TRANSCRIPTION_URLS[input.provider], {
      method: 'POST',
      headers: { Authorization: `Bearer ${input.apiKey}` },
      body: form,
      signal: input.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new SpeechProviderError('Speech service unreachable', true);
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const retryable =
      response.status === 429 ||
      response.status >= 500 ||
      GROQ_FAILOVER_CODES.has(body?.error?.code);
    throw new SpeechProviderError(
      `Speech service returned ${response.status}`,
      retryable,
      response.status
    );
  }

  let json: { text?: unknown; words?: unknown; language?: unknown; duration?: unknown };
  try {
    json = await response.json();
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    // An answer cut off by a timeout is not counted as spend, so it carries no status.
    const timedOut = error instanceof DOMException && error.name === 'TimeoutError';
    throw new SpeechProviderError(
      'Speech service sent an unreadable answer',
      true,
      timedOut ? null : response.status
    );
  }
  const seconds =
    typeof json?.duration === 'number' && Number.isFinite(json.duration) ? json.duration : 0;
  const text = typeof json?.text === 'string' ? json.text.trim() : null;
  const silent = text === '';
  const timed =
    Array.isArray(json?.words) &&
    json.words.some(
      (word) =>
        Number.isFinite(word?.start) &&
        Number.isFinite(word.end) &&
        typeof word.word === 'string' &&
        word.word.trim()
    );
  if (!silent && !timed) {
    throw new SpeechProviderError(
      'Speech service sent an answer without word timings',
      true,
      response.status,
      seconds
    );
  }
  return {
    words: json.words,
    silent,
    language: typeof json.language === 'string' ? json.language.slice(0, 12) : null,
    seconds,
  };
}
