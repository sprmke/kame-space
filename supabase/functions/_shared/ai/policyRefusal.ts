/**
 * When a provider refuses a prompt on policy grounds. Marketing images use it to end the whole
 * request, so a prompt one provider refused never goes on to another.
 */

import { AiProviderError, type AiProvider } from './llmTransport.ts';

/** Every documented Gemini policy stop. */
export const GEMINI_POLICY_FINISH_REASONS: ReadonlySet<string> = new Set([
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

/** A provider refused the prompt or a photo: in its answer, or with an HTTP error. */
export function isPolicyRejection(err: AiProviderError): boolean {
  if (err.vendorCode && POLICY_VENDOR_CODES.has(err.vendorCode)) return true;
  // A 401 or 403 reads as a key problem to the transport, but its message can still be a refusal.
  return (
    (err.code === 'bad_request' || err.code === 'auth') &&
    /safety|moderation|responsible ai|prohibited|(content|usage) polic/i.test(err.message)
  );
}

type TextAnswer = {
  promptFeedback?: { blockReason?: string };
  candidates?: Array<{ finishReason?: string }>;
  stop_reason?: string;
  choices?: Array<{ finish_reason?: string; message?: { refusal?: string | null } }>;
} | null;

/** About the text the model wrote (it matched a source), not about the prompt. */
const OUTPUT_ONLY_STOP = 'RECITATION';

/** Throws when a text answer (Gemini, Claude or OpenAI chat) is a refusal, even with some text. */
export function assertNotRefused(provider: AiProvider, json: unknown): void {
  const answer = json as TextAnswer;
  const choice = answer?.choices?.[0];
  const finishReason = answer?.candidates?.[0]?.finishReason ?? '';
  const refused =
    Boolean(answer?.promptFeedback?.blockReason) ||
    (finishReason !== OUTPUT_ONLY_STOP && GEMINI_POLICY_FINISH_REASONS.has(finishReason)) ||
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
