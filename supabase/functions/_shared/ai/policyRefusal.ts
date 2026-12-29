/**
 * When a provider refuses a prompt on policy grounds. Marketing images use it to end the whole
 * request, so a prompt one provider refused never goes on to another.
 */

import { AiProviderError, UNREAD_BODY, type AiProvider } from './llmTransport.ts';

/** Every documented Gemini policy stop. */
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

/** Set by `assertNotRefused` on an answer that is itself a refusal. */
const REFUSED = 'refused';

const POLICY_VENDOR_CODES: ReadonlySet<string> = new Set([
  REFUSED,
  'moderation_blocked',
  'content_policy_violation',
]);

/** A policy refusal comes with one of these, and so do key and request problems. */
const REFUSAL_STATUSES: ReadonlySet<number | null> = new Set([400, 401, 403]);

/** A provider refused the prompt or a photo: in its answer, or with an HTTP error. An error that
 * could be a refusal but does not say why counts as one, so the prompt goes nowhere else. */
export function isPolicyRejection(err: AiProviderError): boolean {
  if (err.vendorCode === UNREAD_BODY) return REFUSAL_STATUSES.has(err.status);
  if (err.vendorCode && POLICY_VENDOR_CODES.has(err.vendorCode)) return true;
  // A 401 or 403 reads as a key problem to the transport, but its message can still be a refusal.
  return (
    (err.code === 'bad_request' || err.code === 'auth') &&
    /safety|moderation|responsible ai|prohibited|(content|usage) polic/i.test(err.message)
  );
}

type SafetyRatings = Array<{ blocked?: boolean } | null>;

type GeminiAnswer = {
  promptFeedback?: { blockReason?: string; safetyRatings?: SafetyRatings };
  candidates?: Array<{ finishReason?: string; safetyRatings?: SafetyRatings }>;
} | null;

/** A block reason or a blocked safety rating, whatever the finish reason says. */
function hasBlockSignal(json: unknown): boolean {
  const { promptFeedback, candidates } = (json as GeminiAnswer) ?? {};
  const ratings = [promptFeedback?.safetyRatings, candidates?.[0]?.safetyRatings];
  return (
    Boolean(promptFeedback?.blockReason) ||
    ratings.some((list) => Array.isArray(list) && list.some((rating) => rating?.blocked))
  );
}

/** Gemini blocked the prompt or its answer: a block signal or a policy finish. */
export function geminiBlocked(json: unknown): boolean {
  const finishReason = (json as GeminiAnswer)?.candidates?.[0]?.finishReason ?? '';
  return hasBlockSignal(json) || GEMINI_POLICY_FINISH_REASONS.has(finishReason);
}

type TextAnswer = {
  candidates?: Array<{ finishReason?: string }>;
  stop_reason?: string;
  choices?: Array<{ finish_reason?: string; message?: { refusal?: string | null } }>;
} | null;

/** About the text the model wrote (it matched a source), not about the prompt. */
const OUTPUT_ONLY_STOP = 'RECITATION';

/** Throws when a text answer (Gemini, Claude or OpenAI chat) is a refusal, even with some text. Text
 * that only matched a source is thrown as an empty answer, not as a refusal of the prompt. */
export function assertNotRefused(provider: AiProvider, json: unknown): void {
  const answer = json as TextAnswer;
  const choice = answer?.choices?.[0];
  const finishReason = answer?.candidates?.[0]?.finishReason ?? '';
  if (finishReason === OUTPUT_ONLY_STOP && !hasBlockSignal(json)) {
    throw new AiProviderError(provider, 'empty_response', `${provider} matched a source`);
  }
  const refused =
    geminiBlocked(json) ||
    answer?.stop_reason === 'refusal' ||
    choice?.finish_reason === 'content_filter' ||
    Boolean(choice?.message?.refusal);
  if (refused) {
    throw new AiProviderError(
      provider,
      'empty_response',
      `${provider} refused the prompt`,
      null,
      null,
      REFUSED
    );
  }
}
