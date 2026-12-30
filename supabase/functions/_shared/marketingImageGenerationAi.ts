/**
 * Image generation for the Marketing Studio Generate tab: the paid Gemini key, the free Gemini pool,
 * then OpenAI (OPENAI_IMAGE_MODEL). A step without its key, or over its provider's budget cap, is
 * skipped. A safety block, or an answer without a picture, ends the call: it can be a refusal in
 * words, so the prompt goes to nobody else.
 *
 * Gemini uses the classic `models/{model}:generateContent` envelope through the shared AI
 * transport (_shared/ai/llmTransport.ts: per-attempt timeout, one same-key retry on 429/5xx, key
 * rotation, key in header). Model ids and prices live in aiModelRouter.ts.
 */

import type { SupabaseClient } from './supabaseJs.ts';

import {
  AiProviderError,
  geminiModelPath,
  geminiRequest,
  openAiImages,
  type AiProvider,
  type TransportOptions,
} from './ai/llmTransport.ts';
import {
  GEMINI_ACCOUNT_LIMITED,
  geminiBlocked,
  isPolicyRejection,
  mayBeRefusal,
} from './ai/policyRefusal.ts';
import { recordProviderSpend, stepsWithinBudget } from './ai/providerBudget.ts';
import { isProviderConfigured, providerKeys, type ProviderId } from './ai/providers.ts';
import {
  type AiImageModelConfig,
  estimateTokenCostUsd,
  OPENAI_IMAGE_MODEL,
} from './aiModelRouter.ts';
import { extractGeminiUsage } from './aiGeminiKeys.ts';
import { runAfterResponse } from './backgroundTask.ts';
import { HOST_FACING_BUSY, HOST_FACING_GENERATION_FAILED } from './hostFacingError.ts';
import { PROPERTY_MEDIA_BUCKET } from './propertyMedia.ts';
import {
  estimateImageCostUsd,
  IMAGE_SIZES,
  isGenerationTier,
  type ImageSize,
} from './marketingGenerationPricing.ts';
import {
  extensionForVisualMime,
  isDegenerateGeneratedImage,
  readImageDimensions,
} from './marketingGenerationStorage.ts';
import { IMAGE_SYSTEM_INSTRUCTION } from './marketingImagePromptBuilder.ts';

/** Google's own wording for a safety stop, surfaced to the host as rephrase-and-retry. */
export class GenerationSafetyError extends Error {
  readonly code = 'safety_blocked';

  constructor(message = 'That prompt was blocked. Try rephrasing.') {
    super(message);
    this.name = 'GenerationSafetyError';
  }
}

export class GenerationProviderError extends Error {
  readonly code = 'provider_error';

  constructor(message: string) {
    super(message);
    this.name = 'GenerationProviderError';
  }
}

/** Phase 4b — the provider returned 200 with bytes that don't look like a valid
 *  image (too small, unreadable dimensions, or wildly wrong shape). Thrown before
 *  upload/billing so the job fails and the reservation is freed instead of storing
 *  and charging for garbage. See isDegenerateGeneratedImage. */
export class GenerationOutputError extends Error {
  readonly code = 'invalid_output';

  constructor(message: string) {
    super(message);
    this.name = 'GenerationOutputError';
  }
}

export function isGenerationSafetyError(error: unknown): error is GenerationSafetyError {
  return error instanceof GenerationSafetyError;
}

export type GeneratedImage = {
  bytes: Uint8Array;
  mimeType: string;
  width: number | null;
  height: number | null;
  inputTokens: number;
  outputTokens: number;
  provider: AiProvider;
  model: string;
  estimatedCostUsd: number;
};

export type ReferenceInlineData = { mimeType: string; data: string };

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Pull reference objects out of the public bucket and inline them for the model. */
export async function loadReferenceInlineData(
  sb: SupabaseClient,
  references: Array<{ storage_path: string; mime_type: string }>
): Promise<ReferenceInlineData[]> {
  // Independent reads (up to 14) — fetch concurrently instead of one round trip at a time.
  return Promise.all(
    references.map(async (reference) => {
      const { data, error } = await sb.storage
        .from(PROPERTY_MEDIA_BUCKET)
        .download(reference.storage_path);
      if (error || !data) {
        throw new Error('One of the reference files could not be read. Remove it and try again.');
      }
      const bytes = new Uint8Array(await data.arrayBuffer());
      return { mimeType: reference.mime_type, data: bytesToBase64(bytes) };
    })
  );
}

/**
 * Gemini's image endpoint has no dedicated negative-prompt channel. Appending
 * "Avoid: X" as prose to a diffusion-style model can paradoxically make it more
 * likely to render X, since the concept is still present in the input. Folding it
 * into the system instruction as a direct, positive-voiced instruction (closer to
 * "never do X" than "please avoid X") is Gemini 3's own preference — direct beats
 * persuasive — and keeps it out of the user-content prompt entirely.
 */
function buildSystemInstruction(negativePrompt?: string | null): string {
  const negative = negativePrompt?.trim();
  if (!negative) return IMAGE_SYSTEM_INSTRUCTION;
  return `${IMAGE_SYSTEM_INSTRUCTION} Additionally, this image must not contain: ${negative}.`;
}

/** Caps a single provider attempt so one hung request can't hold the job open (Phase 4c). A
 *  timed-out key is treated like any other failed attempt and rotation proceeds. The transport
 *  also gives each key one same-key retry on 429/5xx before rotating (Phase 4a). */
const PROVIDER_TIMEOUT_MS = 45_000;

/** OpenAI's larger and `high` quality images take longer than Gemini's. */
const OPENAI_TIMEOUT_MS = 90_000;

/** From the request start; leaves 30 s of the edge function's 150 s to save the image and answer. */
const IMAGE_DEADLINE_MS = 120_000;

/** Kept free for the last step, however slow the ones before it were. */
const LAST_STEP_RESERVE_MS = PROVIDER_TIMEOUT_MS;

/** Kept free for a free Gemini key not asked yet while OpenAI draws; most pictures take less. */
const FREE_KEY_RESERVE_MS = 25_000;

export type GenerateMarketingImageInput = {
  config: AiImageModelConfig;
  prompt: string;
  negativePrompt?: string | null;
  aspectRatio: string;
  imageSize: string;
  references: ReferenceInlineData[];
  /** Who refused this prompt while improving it: no other provider may see it. */
  refusedBy?: AiProvider;
  /** When the request came in, so the work before this call counts toward the deadline too. */
  startedAt?: number;
};

const IMAGE_STEPS = [
  'gemini_paid',
  'gemini_free',
  'openai',
] as const satisfies readonly ProviderId[];

/** What `images/edits` takes. OpenAI chat also reads GIF, so the shared provider list is wider. */
const OPENAI_EDIT_MIME_TYPES: ReadonlySet<string> = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

/** OpenAI gets the photos decoded on top of the base64 copy, so together (as base64 characters,
 *  30 MB of photos) they must stay well under the edge function's 256 MB of memory. */
const OPENAI_MAX_REFERENCE_CHARS = 40 * 1024 * 1024;

/** OpenAI's largest picture is well under Gemini's 4K, and a host must not get less than they chose. */
const OPENAI_SIZES: Record<string, number> = { '512px': 512, '1K': 1024, '2K': 2048 };

function openAiCanRead(references: ReferenceInlineData[]): boolean {
  const chars = references.reduce((sum, reference) => sum + reference.data.length, 0);
  return (
    chars <= OPENAI_MAX_REFERENCE_CHARS &&
    references.every((reference) => OPENAI_EDIT_MIME_TYPES.has(reference.mimeType))
  );
}

/** OpenAI can charge for a picture it made but could not hand over, so it is not asked again. */
const isUnanswered = (err: unknown): boolean =>
  err instanceof AiProviderError &&
  (err.code === 'timeout' ||
    err.code === 'network' ||
    err.status === 408 ||
    (err.status ?? 0) >= 500);

/** Our own limit, or Google's (`DEADLINE_EXCEEDED`). */
const ranOutOfTime = (err: AiProviderError): boolean =>
  err.code === 'timeout' || err.status === 504;

const NO_IMAGE = 'The model did not return an image. Try rephrasing.';

/** The host sees this and it is saved on the job, so a provider's own words stay in the log. */
function hostMessage(err: AiProviderError): string {
  if (err.code === 'timeout') return 'Image generation timed out';
  const busy = err.retryable || err.code === 'rate_limited' || err.code === 'quota_exhausted';
  return busy ? HOST_FACING_BUSY : HOST_FACING_GENERATION_FAILED;
}

/** Unreadable base64 is the provider's fault, so the next step runs. */
function decodeImage(base64: string): Uint8Array<ArrayBuffer> {
  try {
    return base64ToBytes(base64);
  } catch {
    throw new GenerationOutputError('The model returned an unreadable image. Please try again.');
  }
}

async function assertUsableImage(image: GeneratedImage, aspectRatio: string): Promise<void> {
  const { bytes, width, height } = image;
  const result = await isDegenerateGeneratedImage({
    bytes,
    dimensions: width && height ? { width, height } : null,
    requestedAspectRatio: aspectRatio,
  });
  if (result.degenerate) throw new GenerationOutputError(result.reason);
}

export async function generateMarketingImage(
  input: GenerateMarketingImageInput
): Promise<GeneratedImage> {
  const configured = IMAGE_STEPS.filter(isProviderConfigured);
  if (configured.length === 0) {
    throw new GenerationProviderError('Image generation is not configured');
  }
  if (input.refusedBy && input.refusedBy !== 'gemini') throw new GenerationSafetyError();
  const allowed = input.refusedBy ? configured.filter((step) => step !== 'openai') : configured;
  if (allowed.length === 0) throw new GenerationSafetyError();
  const sized = allowed.filter((step) => step !== 'openai' || input.imageSize in OPENAI_SIZES);
  if (sized.length === 0) {
    throw new GenerationProviderError(
      'This size is not available right now. Start a new photo in a smaller size.'
    );
  }
  const usable = sized.filter((step) => step !== 'openai' || openAiCanRead(input.references));
  if (usable.length === 0) {
    throw new GenerationProviderError(
      'These photos cannot be used right now. Use smaller JPEG, PNG or WebP photos.'
    );
  }
  const steps = (await stepsWithinBudget(usable.map((provider) => ({ provider })))).map(
    (step) => step.provider
  );
  if (steps.length === 0) {
    throw new GenerationProviderError('Image generation is not available right now');
  }
  const deadlineAt = (input.startedAt ?? Date.now()) + IMAGE_DEADLINE_MS;
  let geminiTimedOut = false;
  // A key in both lists is asked once, as the paid one.
  const triedFreeKeys = new Set(steps.includes('gemini_paid') ? providerKeys('gemini_paid') : []);
  const untriedFreeKeys = () =>
    providerKeys('gemini_free').filter((key) => !triedFreeKeys.has(key));
  let queue = steps.filter((step) => step !== 'gemini_free' || untriedFreeKeys().length > 0);
  let lastError: unknown = null;
  for (let step = queue.shift(); step; step = queue.shift()) {
    if (Date.now() >= deadlineAt) {
      throw lastError ?? new GenerationProviderError('Image generation timed out');
    }
    const last = queue.length === 0;
    const beforeOpenAi = queue.includes('openai');
    const keys = step === 'gemini_free' ? untriedFreeKeys() : providerKeys(step);
    // After a slow start the reserve is half of what is left, so this step still gets its turn.
    const reserve = Math.min(LAST_STEP_RESERVE_MS, (deadlineAt - Date.now()) / 2);
    let stepDeadline = last || geminiTimedOut ? deadlineAt : deadlineAt - reserve;
    if (step === 'openai' && queue.includes('gemini_free')) {
      const enough = Date.now() + LAST_STEP_RESERVE_MS;
      stepDeadline = Math.min(deadlineAt, Math.max(enough, deadlineAt - FREE_KEY_RESERVE_MS));
    }
    const transport: TransportOptions = {
      timeoutMs: step === 'openai' ? OPENAI_TIMEOUT_MS : PROVIDER_TIMEOUT_MS,
      deadlineAt: stepDeadline,
      brokenAnswerIsLost: true,
      attemptsPerKey: last ? 2 : 1,
      onAttempt: (key) => step === 'gemini_free' && triedFreeKeys.add(key),
      stopOn: (err) => {
        // A refusal ends the request, and the key was charged for an answer that got lost.
        if (mayBeRefusal(err)) return true;
        if (step === 'openai') return isUnanswered(err);
        const otherFreeKey = step === 'gemini_free' && untriedFreeKeys().length > 0;
        return ranOutOfTime(err) && (beforeOpenAi || otherFreeKey);
      },
    };
    try {
      const image =
        step === 'openai'
          ? await generateWithOpenAi(input, keys, transport)
          : await generateWithGemini(input, keys, transport);
      await assertUsableImage(image, input.aspectRatio);
      return image;
    } catch (err) {
      if (err instanceof GenerationSafetyError || err instanceof GenerationProviderError) throw err;
      if (err instanceof AiProviderError) {
        console.warn(`[marketingImageGenerationAi] ${step} failed:`, err.code, err.status);
        if (err.code === 'aborted') throw new GenerationProviderError(hostMessage(err));
        if (isPolicyRejection(err)) throw new GenerationSafetyError();
        lastError = new GenerationProviderError(hostMessage(err));
        if (ranOutOfTime(err) && beforeOpenAi) {
          // Every Gemini key runs the same slow model: OpenAI is next with all the time that is
          // left, and the free keys come after it.
          geminiTimedOut = true;
          const freeKeyLeft = steps.includes('gemini_free') && untriedFreeKeys().length > 0;
          queue = freeKeyLeft ? ['openai', 'gemini_free'] : ['openai'];
        } else if (
          (err.code === 'bad_request' || ranOutOfTime(err) || mayBeRefusal(err)) &&
          step === 'gemini_free' &&
          untriedFreeKeys().length
        ) {
          // One key's own problem, such as its region, or a slow or lost answer: another may work.
          queue.unshift(step);
        }
        // A lost answer may have been a refusal, so only the same provider is asked again.
        if (mayBeRefusal(err)) {
          queue = queue.filter((next) => step !== 'openai' && next !== 'openai');
        }
      } else if (err instanceof GenerationOutputError) {
        lastError = err;
        // A picture that cannot be used: a free key not asked yet draws it before another provider.
        if (step === 'gemini_free' && untriedFreeKeys().length > 0) queue.unshift(step);
      } else {
        // The answer had a shape the parser cannot walk, so it counts as one without a picture.
        console.warn(`[marketingImageGenerationAi] unreadable answer from ${step}:`, err);
        throw new GenerationProviderError(NO_IMAGE);
      }
    }
  }
  throw lastError;
}

async function generateWithGemini(
  input: GenerateMarketingImageInput,
  keys: string[],
  transport: TransportOptions
): Promise<GeneratedImage> {
  const body = {
    systemInstruction: { parts: [{ text: buildSystemInstruction(input.negativePrompt) }] },
    contents: [
      {
        role: 'user',
        parts: [
          { text: input.prompt.trim() },
          ...input.references.map((reference) => ({ inlineData: reference })),
        ],
      },
    ],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: {
        aspectRatio: input.aspectRatio,
        imageSize:
          input.imageSize === '512px' ? (input.config.geminiSmallSize ?? '1K') : input.imageSize,
      },
    },
  };

  const raw = await geminiRequest(geminiModelPath(input.config.model, 'generateContent'), body, {
    ...transport,
    keys,
  });

  const json = raw as {
    candidates?: Array<{
      finishReason?: string;
      content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> };
    }>;
  } | null;
  if (geminiBlocked(json)) throw new GenerationSafetyError();
  if (json?.candidates?.[0]?.finishReason === GEMINI_ACCOUNT_LIMITED) {
    throw new AiProviderError('gemini', 'bad_request', 'The account of this key is limited');
  }

  const imagePart = json?.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data);
  if (!imagePart?.inlineData?.data) {
    throw new GenerationProviderError(NO_IMAGE);
  }

  const bytes = decodeImage(imagePart.inlineData.data);
  const dimensions = readImageDimensions(bytes);
  const { inputTokens, outputTokens } = extractGeminiUsage(json);

  return {
    bytes,
    mimeType: imagePart.inlineData.mimeType ?? 'image/png',
    width: dimensions?.width ?? null,
    height: dimensions?.height ?? null,
    inputTokens,
    outputTokens,
    provider: 'gemini',
    model: input.config.model,
    estimatedCostUsd: estimateTokenCostUsd(input.config, inputTokens, outputTokens),
  };
}

const OPENAI_MIN_PIXELS = 655_360;
const OPENAI_MAX_EDGE = 3840;

/**
 * OpenAI custom size (`WIDTHxHEIGHT`) for a Gemini aspect ratio and size: as many pixels as a square
 * of that size, like Gemini, with edges in multiples of 16 and inside OpenAI's bounds.
 */
export function openAiImageSize(aspectRatio: string, imageSize: string): string {
  const [w, h] = aspectRatio.split(':').map(Number);
  const side = OPENAI_SIZES[imageSize] ?? 1024;
  const pixels = Math.max(side * side, OPENAI_MIN_PIXELS);
  const edge = (length: number) => Math.min(OPENAI_MAX_EDGE, Math.ceil(length / 16) * 16);
  return `${edge(Math.sqrt((pixels * w) / h))}x${edge(Math.sqrt((pixels * h) / w))}`;
}

function openAiImageCostUsd(input: number, imageInput: number, output: number): number {
  return (
    ((input - imageInput) * OPENAI_IMAGE_MODEL.textInputUsdPer1M +
      imageInput * OPENAI_IMAGE_MODEL.imageInputUsdPer1M +
      output * OPENAI_IMAGE_MODEL.outputUsdPer1M) /
    1_000_000
  );
}

/** Output tokens of a 1024 x 1024 image, from OpenAI's image guide. */
const OUTPUT_TOKENS_1K = { low: 824, medium: 1_449, high: 1_756 } as const;
/** OpenAI gives no count for other sizes or for input photos, so these are set high. */
const OUTPUT_MARGIN = 1.5;
const PHOTO_TOKENS = 4_000;
const PROMPT_TOKENS = 2_000;

/** What a request counts for when the answer does not say what it used: rather too much. */
function unreportedCostUsd({ config, imageSize, references }: GenerateMarketingImageInput): number {
  const side = Math.max(1024, OPENAI_SIZES[imageSize] ?? 1024);
  const output = OUTPUT_TOKENS_1K[config.openAiQuality] * OUTPUT_MARGIN * (side / 1024) ** 2;
  const photos = references.length * PHOTO_TOKENS;
  return openAiImageCostUsd(PROMPT_TOKENS + photos, photos, output);
}

async function generateWithOpenAi(
  input: GenerateMarketingImageInput,
  keys: string[],
  transport: TransportOptions
): Promise<GeneratedImage> {
  const fields: Record<string, string> = {
    model: OPENAI_IMAGE_MODEL.model,
    prompt: `${buildSystemInstruction(input.negativePrompt)}\n\n${input.prompt.trim()}`,
    size: openAiImageSize(input.aspectRatio, input.imageSize),
    quality: input.config.openAiQuality,
    output_format: 'png',
  };
  let body: Record<string, unknown> | FormData = { ...fields, n: 1 };
  if (input.references.length > 0) {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.append(name, value);
    for (const [i, reference] of input.references.entries()) {
      const name = `reference-${i}${extensionForVisualMime(reference.mimeType)}`;
      const file = new File([base64ToBytes(reference.data)], name, {
        type: reference.mimeType,
      });
      form.append('image[]', file);
    }
    body = form;
  }
  const countSpend = (usd: number) =>
    runAfterResponse('ai-provider-spend', () => recordProviderSpend('openai', usd));
  const sent = Date.now() < (transport.deadlineAt ?? Infinity);
  const endpoint = input.references.length > 0 ? 'edits' : 'generations';
  const json = (await openAiImages(keys, endpoint, body, transport).catch(async (err) => {
    if (sent && isUnanswered(err)) await countSpend(unreportedCostUsd(input));
    throw err;
  })) as {
    data?: Array<{ b64_json?: string }>;
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
      input_tokens_details?: { image_tokens?: number; text_tokens?: number };
    };
  } | null;
  const inputTokens = json?.usage?.input_tokens ?? 0;
  const outputTokens = json?.usage?.output_tokens ?? 0;
  // Without a split, input counts at the photo price: the higher one.
  const imageInputTokens =
    json?.usage?.input_tokens_details?.image_tokens ??
    (input.references.length > 0 ? inputTokens : 0);
  const image = json?.data?.[0]?.b64_json;
  const costUsd =
    inputTokens > 0 && outputTokens > 0
      ? openAiImageCostUsd(inputTokens, imageInputTokens, outputTokens)
      : unreportedCostUsd(input);
  // Counted even when no image came back: OpenAI still charged for it.
  await countSpend(costUsd);

  if (!image) throw new GenerationProviderError(NO_IMAGE);
  const bytes = decodeImage(image);
  const dimensions = readImageDimensions(bytes);
  return {
    bytes,
    mimeType: 'image/png',
    width: dimensions?.width ?? null,
    height: dimensions?.height ?? null,
    inputTokens,
    outputTokens,
    provider: 'openai',
    model: OPENAI_IMAGE_MODEL.model,
    estimatedCostUsd: Math.round(costUsd * 1_000_000) / 1_000_000,
  };
}

const isImageSize = (value: string): value is ImageSize =>
  (IMAGE_SIZES as readonly string[]).includes(value);

/** What Gemini lists for a 2K image. The estimate table uses the 4K price for that size. */
const GEMINI_2K_LIST_USD = {
  draft: 0.0336,
  standard: 0.101,
  premium: 0.134,
};

/**
 * Host credits for an image a fallback provider answered: at most the estimate the host saw
 * before generating and at most Gemini's own list price, so a fallback never raises what hosts
 * pay (as #856 does for text).
 */
export function imageCreditCapUsd(
  provider: string,
  tier: string,
  size: string
): number | undefined {
  if (provider === 'gemini' || !isGenerationTier(tier) || !isImageSize(size)) return undefined;
  const estimate = estimateImageCostUsd(tier, size);
  return size === '2K' ? Math.min(estimate, GEMINI_2K_LIST_USD[tier]) : estimate;
}
