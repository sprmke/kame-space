/**
 * Image generation for the Marketing Studio Generate tab: the paid Gemini key, then OpenAI
 * (OPENAI_IMAGE_MODEL), then the free Gemini pool. A step without its key, or over its provider's
 * budget cap, is skipped; a safety block ends the call (the same prompt would be blocked again).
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

export type ReferenceImage = { mimeType: string; bytes: Uint8Array<ArrayBuffer> };

export type ReferenceInlineData = { mimeType: string; data: string };

/** A request body holds the photos again as base64, so together they must stay well under the
 *  edge function's 256 MB of memory. */
export const MAX_REFERENCE_TOTAL_BYTES = 30 * 1024 * 1024;

export function referencesFit(references: Array<{ byte_size: number }>): boolean {
  const total = references.reduce((sum, reference) => sum + reference.byte_size, 0);
  return total <= MAX_REFERENCE_TOTAL_BYTES;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function toInlineData(reference: ReferenceImage): ReferenceInlineData {
  return { mimeType: reference.mimeType, data: bytesToBase64(reference.bytes) };
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Pull reference objects out of the public bucket; each provider encodes them its own way. */
export async function loadReferenceImages(
  sb: SupabaseClient,
  references: Array<{ storage_path: string; mime_type: string }>
): Promise<ReferenceImage[]> {
  // Independent reads (up to 14) — fetch concurrently instead of one round trip at a time.
  return Promise.all(
    references.map(async (reference) => {
      const { data, error } = await sb.storage
        .from(PROPERTY_MEDIA_BUCKET)
        .download(reference.storage_path);
      if (error || !data) {
        throw new Error('One of the reference files could not be read. Remove it and try again.');
      }
      return { mimeType: reference.mime_type, bytes: new Uint8Array(await data.arrayBuffer()) };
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

/** Kept free for the last step, so two slow providers cannot use up the whole deadline. */
const LAST_STEP_RESERVE_MS = 20_000;

export type GenerateMarketingImageInput = {
  config: AiImageModelConfig;
  prompt: string;
  negativePrompt?: string | null;
  aspectRatio: string;
  imageSize: string;
  references: ReferenceImage[];
  /** When the request came in, so the work before this call counts toward the deadline too. */
  startedAt?: number;
};

const IMAGE_STEPS = [
  'gemini_paid',
  'openai',
  'gemini_free',
] as const satisfies readonly ProviderId[];

/** What `images/edits` takes. OpenAI chat also reads GIF, so the shared provider list is wider. */
const OPENAI_EDIT_MIME_TYPES: ReadonlySet<string> = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

type ImageStep = (typeof IMAGE_STEPS)[number];

/** Every documented policy stop. The prompt and photos must not go on to another provider. */
const GEMINI_POLICY_FINISH_REASONS: ReadonlySet<string> = new Set([
  'SAFETY',
  'PROHIBITED_CONTENT',
  'IMAGE_SAFETY',
  'IMAGE_PROHIBITED_CONTENT',
  'BLOCKLIST',
  'SPII',
  'RECITATION',
  'IMAGE_RECITATION',
  'ESCALATION',
  'PUP_LIMITED_DISABLED',
]);

const POLICY_VENDOR_CODES: ReadonlySet<string> = new Set([
  'moderation_blocked',
  'content_policy_violation',
]);

/** Either vendor refused the prompt or a photo with an HTTP error instead of a finish reason. */
function isPolicyRejection(err: AiProviderError): boolean {
  if (err.vendorCode && POLICY_VENDOR_CODES.has(err.vendorCode)) return true;
  // A 401 or 403 reads as a key problem to the transport, but its message can still be a refusal.
  return (
    (err.code === 'bad_request' || err.code === 'auth') &&
    /safety|moderation|responsible ai|prohibited|(content|usage) polic/i.test(err.message)
  );
}

/** The model could not produce an image this time; another provider may. */
class NoImageError extends GenerationProviderError {}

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
    throw new NoImageError('The model returned an unreadable image. Please try again.');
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
  const openAiCanRead = input.references.every((reference) =>
    OPENAI_EDIT_MIME_TYPES.has(reference.mimeType)
  );
  const usable = configured.filter((step) => step !== 'openai' || openAiCanRead);
  if (usable.length === 0) {
    throw new GenerationProviderError(
      'A GIF or HEIC photo cannot be used right now. Replace it with a JPEG, PNG or WebP photo.'
    );
  }
  const steps = (await stepsWithinBudget(usable.map((provider) => ({ provider })))).map(
    (step) => step.provider
  );
  if (steps.length === 0) {
    throw new GenerationProviderError('Image generation is not available right now');
  }
  const deadlineAt = (input.startedAt ?? Date.now()) + IMAGE_DEADLINE_MS;
  let lastError: unknown = null;
  for (const [index, step] of steps.entries()) {
    const last = index === steps.length - 1;
    const transport: TransportOptions = {
      timeoutMs: step === 'openai' ? OPENAI_TIMEOUT_MS : PROVIDER_TIMEOUT_MS,
      deadlineAt: last ? deadlineAt : deadlineAt - LAST_STEP_RESERVE_MS,
      attemptsPerKey: last ? 2 : 1,
      stopOn: isPolicyRejection,
    };
    try {
      const image =
        step === 'openai'
          ? await generateWithOpenAi(input, transport)
          : await generateWithGemini(step, input, transport);
      await assertUsableImage(image, input.aspectRatio);
      return image;
    } catch (err) {
      if (err instanceof GenerationSafetyError) throw err;
      if (err instanceof AiProviderError) {
        console.warn(`[marketingImageGenerationAi] ${step} failed:`, err.code, err.message);
        if (err.code === 'aborted') throw new GenerationProviderError(hostMessage(err));
        if (isPolicyRejection(err)) throw new GenerationSafetyError();
        lastError = new GenerationProviderError(hostMessage(err));
      } else if (err instanceof NoImageError || err instanceof GenerationOutputError) {
        lastError = err;
      } else {
        // The answer had a shape the parser cannot walk: that provider's fault, so move on.
        console.warn(`[marketingImageGenerationAi] unreadable answer from ${step}:`, err);
        lastError = new NoImageError('The model did not return an image. Try rephrasing.');
      }
    }
  }
  throw lastError;
}

async function generateWithGemini(
  step: Exclude<ImageStep, 'openai'>,
  input: GenerateMarketingImageInput,
  transport: TransportOptions
): Promise<GeneratedImage> {
  const body = {
    systemInstruction: { parts: [{ text: buildSystemInstruction(input.negativePrompt) }] },
    contents: [
      {
        role: 'user',
        parts: [
          { text: input.prompt.trim() },
          ...input.references.map((reference) => ({ inlineData: toInlineData(reference) })),
        ],
      },
    ],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: {
        aspectRatio: input.aspectRatio,
        imageSize: input.imageSize,
      },
    },
  };

  const raw = await geminiRequest(geminiModelPath(input.config.model, 'generateContent'), body, {
    ...transport,
    keys: providerKeys(step),
  });

  const json = raw as {
    candidates?: Array<{
      finishReason?: string;
      content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> };
    }>;
    promptFeedback?: { blockReason?: string };
  } | null;
  if (json?.promptFeedback?.blockReason) {
    throw new GenerationSafetyError();
  }

  const candidate = json?.candidates?.[0];
  const finishReason = candidate?.finishReason ?? '';
  if (GEMINI_POLICY_FINISH_REASONS.has(finishReason)) {
    throw new GenerationSafetyError();
  }

  const imagePart = candidate?.content?.parts?.find((part) => part.inlineData?.data);
  if (!imagePart?.inlineData?.data) {
    throw new NoImageError('The model did not return an image. Try rephrasing.');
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
const OPENAI_MAX_PIXELS = 8_294_400;
const OPENAI_MAX_EDGE = 3840;
const LONG_EDGE: Record<string, number> = { '512px': 512, '1K': 1024, '2K': 2048, '4K': 3840 };

/**
 * OpenAI custom size (`WIDTHxHEIGHT`) for a Gemini aspect ratio and size: the long edge from the
 * size, edges in multiples of 16, total pixels inside OpenAI's bounds.
 */
export function openAiImageSize(aspectRatio: string, imageSize: string): string {
  const [w, h] = aspectRatio.split(':').map(Number);
  const longEdge = LONG_EDGE[imageSize] ?? 1024;
  let width = w >= h ? longEdge : (longEdge * w) / h;
  let height = w >= h ? (longEdge * h) / w : longEdge;
  const pixels = width * height;
  const scale =
    pixels < OPENAI_MIN_PIXELS
      ? Math.sqrt(OPENAI_MIN_PIXELS / pixels)
      : pixels > OPENAI_MAX_PIXELS
        ? Math.sqrt(OPENAI_MAX_PIXELS / pixels)
        : 1;
  const round = scale >= 1 ? Math.ceil : Math.floor;
  width = Math.min(OPENAI_MAX_EDGE, round((width * scale) / 16) * 16);
  height = Math.min(OPENAI_MAX_EDGE, round((height * scale) / 16) * 16);
  return `${width}x${height}`;
}

function openAiImageCostUsd(input: number, imageInput: number, output: number): number {
  return (
    ((input - imageInput) * OPENAI_IMAGE_MODEL.textInputUsdPer1M +
      imageInput * OPENAI_IMAGE_MODEL.imageInputUsdPer1M +
      output * OPENAI_IMAGE_MODEL.outputUsdPer1M) /
    1_000_000
  );
}

const TIER_BY_QUALITY = { low: 'draft', medium: 'standard', high: 'premium' } as const;

/** What an image counts for when the answer does not say what it used. */
function listPriceUsd({ config, imageSize }: GenerateMarketingImageInput): number {
  return isImageSize(imageSize)
    ? estimateImageCostUsd(TIER_BY_QUALITY[config.openAiQuality], imageSize)
    : 0;
}

async function generateWithOpenAi(
  input: GenerateMarketingImageInput,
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
      const file = new File([reference.bytes], name, {
        type: reference.mimeType,
      });
      form.append('image[]', file);
    }
    body = form;
  }
  const json = (await openAiImages(
    providerKeys('openai'),
    input.references.length > 0 ? 'edits' : 'generations',
    body,
    transport
  )) as {
    data?: Array<{ b64_json?: string }>;
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
      input_tokens_details?: { image_tokens?: number; text_tokens?: number };
    };
  } | null;
  const inputTokens = json?.usage?.input_tokens ?? 0;
  const outputTokens = json?.usage?.output_tokens ?? 0;
  const imageInputTokens = json?.usage?.input_tokens_details?.image_tokens ?? 0;
  const image = json?.data?.[0]?.b64_json;
  const costUsd =
    image && !(outputTokens > 0)
      ? listPriceUsd(input)
      : openAiImageCostUsd(inputTokens, imageInputTokens, outputTokens);
  // Counted even when no image came back: OpenAI still charged for it.
  await runAfterResponse('ai-provider-spend', () => recordProviderSpend('openai', costUsd));

  if (!image) throw new NoImageError('The model did not return an image. Try rephrasing.');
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

/**
 * Host credits for an image a fallback provider answered: at most the estimate the host saw
 * before generating, so a fallback never raises what hosts pay (as #856 does for text).
 */
export function imageCreditCapUsd(
  provider: string,
  tier: string,
  size: string
): number | undefined {
  if (provider === 'gemini' || !isGenerationTier(tier) || !isImageSize(size)) return undefined;
  return estimateImageCostUsd(tier, size);
}
