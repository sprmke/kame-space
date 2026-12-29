/**
 * When a provider refuses a prompt on policy grounds. Marketing images use it to end the whole
 * request, so a prompt one provider refused never goes on to another.
 */

import { AiProviderError, UNREAD_BODY, type AiProvider } from './llmTransport.ts';

/** Every finish reason that is a policy stop, plus the ones that do not say why: in doubt,
 * the prompt goes nowhere else. */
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
  'IMAGE_OTHER',
  'OTHER',
]);

/** Set by `assertNotRefused` on an answer that is itself a refusal. */
const REFUSED = 'refused';

/** Set by `assertNotRefused` on text that only matched a source. */
const MATCHED_SOURCE = 'matched_source';

const POLICY_VENDOR_CODES: ReadonlySet<string> = new Set([
  REFUSED,
  'moderation_blocked',
  'content_policy_violation',
]);

const POLICY_WORDS = /safety|moderation|responsible ai|prohibited|(content|usage) polic/i;

/** What the vendors say about a key, account or region problem. Kept to their own phrases, so
 * "blocked by your organization's policy" stays a refusal. */
const ACCOUNT_WORDS =
  /api[ _-]?key|not have permission|permission[ _]denied|(insufficient|missing) (permission|scope)|authentication credential|invalid authentication|billing|quota|must be verified|location is not supported|region,? or territory not supported|requests to this api|has not been used in project|project has been denied access/i;

/** A policy refusal comes with one of these, and so do key and request problems. */
const REFUSAL_STATUSES: ReadonlySet<number | null> = new Set([400, 401, 403]);

/** A provider refused the prompt or a photo: in its answer, or with an HTTP error. An error or an
 * answer without text that does not say why counts as one, so the prompt goes nowhere else. */
export function isPolicyRejection(err: AiProviderError): boolean {
  if (err.code === 'empty_response') return err.vendorCode !== MATCHED_SOURCE;
  if (err.vendorCode === UNREAD_BODY) return REFUSAL_STATUSES.has(err.status);
  if (err.vendorCode && POLICY_VENDOR_CODES.has(err.vendorCode)) return true;
  if (err.status === null) return false;
  if (POLICY_WORDS.test(err.message)) return true;
  return (
    REFUSAL_STATUSES.has(err.status) &&
    err.vendorCode !== 'invalid_api_key' &&
    err.code !== 'quota_exhausted' &&
    !ACCOUNT_WORDS.test(err.message)
  );
}

type SafetyRatings = Array<{ blocked?: boolean } | null>;

type GeminiAnswer = {
  promptFeedback?: { blockReason?: string; safetyRatings?: SafetyRatings };
  candidates?: Array<{
    finishReason?: string;
    finishMessage?: string;
    safetyRatings?: SafetyRatings;
  }>;
} | null;

/** A block reason, a blocked safety rating or a policy message, whatever the finish reason says. */
function hasBlockSignal(json: unknown): boolean {
  const { promptFeedback, candidates } = (json as GeminiAnswer) ?? {};
  const ratings = [promptFeedback?.safetyRatings, candidates?.[0]?.safetyRatings];
  return (
    Boolean(promptFeedback?.blockReason) ||
    POLICY_WORDS.test(String(candidates?.[0]?.finishMessage ?? '')) ||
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
    throw new AiProviderError(
      provider,
      'empty_response',
      `${provider} matched a source`,
      null,
      null,
      MATCHED_SOURCE
    );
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
