/**
 * When a provider refuses a prompt on policy grounds. Marketing images use it to end the whole
 * request, so a prompt one provider refused never goes on to another.
 */

import {
  ACCOUNT_ERROR_TYPES,
  AiProviderError,
  UNREAD_BODY,
  type AiProvider,
} from './llmTransport.ts';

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
  'IMAGE_OTHER',
  'OTHER',
]);

/** Google limited or disabled the account behind the key: nothing about this prompt. */
export const GEMINI_ACCOUNT_LIMITED = 'PUP_LIMITED_DISABLED';

/** Set by `assertNotRefused` on an answer that is itself a refusal. */
const REFUSED = 'refused';

/** Set by `assertNotRefused` on text that only matched a source. */
const MATCHED_SOURCE = 'matched_source';

const POLICY_VENDOR_CODES: ReadonlySet<string> = new Set([
  REFUSED,
  'moderation_blocked',
  'content_policy_violation',
]);

const POLICY_WORDS =
  /safety|moderation|responsible ai|prohibited|content_blocked|(content|usage)[ _]polic/i;

/** How the vendors' own key, account and region errors begin. Any other 400, 401 or 403 may be about
 * the content, whatever words it uses. */
const ACCOUNT_ERROR = new RegExp(
  `^(${[
    'API key (not valid|not found|expired)',
    'Your API key was reported',
    'Incorrect API key provided',
    "You didn't provide an API key",
    'Request (had invalid|is missing required) authentication credential',
    'The caller does not have permission\\.?$',
    'Permission denied: Consumer',
    'Permission denied on the service\\.?$',
    'You have insufficient permissions for this operation',
    'Your project has been denied access',
    '(The )?Gemini API free tier is not available',
    'Your organization must be verified',
    'Requests to this API \\S+ .*are blocked',
    '[\\w ]+ API has not been used in project',
    'This API method requires billing to be enabled',
    'Billing hard limit has been reached',
    '[^.]*\\b(billing|payment)\\b[^.]*\\b(issue|verif\\w+|required|needed|overdue)\\b',
    'User location is not supported for the API use',
    'Country, region, or territory not supported',
  ].join('|')})`,
  'i'
);

/** The same problems, as the reason Google gives apart from its message. */
const ACCOUNT_REASON =
  /^(ACCESS_DENIED$|API_KEY_|ACCESS_TOKEN_|CONSUMER_|CREDENTIALS_MISSING$|SERVICE_DISABLED$|BILLING_DISABLED$|GCP_SUSPENDED$|IAM_PERMISSION_DENIED$|USER_PROJECT_DENIED$|FREE_TIER_VERIFICATION_REQUIRED$)/;

/** A policy refusal comes with one of these, and so do key and request problems. */
const REFUSAL_STATUSES: ReadonlySet<number | null> = new Set([400, 401, 403]);

/** A provider refused the prompt or a photo: in its answer, or with an HTTP error. An error or an
 * answer without text that does not say why counts as one, so the prompt goes nowhere else. */
export function isPolicyRejection(err: AiProviderError): boolean {
  if (err.code === 'empty_response') {
    return err.vendorCode !== MATCHED_SOURCE && err.vendorCode !== GEMINI_ACCOUNT_LIMITED;
  }
  if (err.vendorCode === UNREAD_BODY) return REFUSAL_STATUSES.has(err.status);
  if (err.vendorCode && POLICY_VENDOR_CODES.has(err.vendorCode)) return true;
  if (err.status === null) return false;
  if (POLICY_WORDS.test(`${err.vendorCode} ${err.message}`)) return true;
  return (
    REFUSAL_STATUSES.has(err.status) &&
    err.vendorCode !== 'invalid_api_key' &&
    err.code !== 'quota_exhausted' &&
    !ACCOUNT_ERROR_TYPES.has(err.vendorCode) &&
    !ACCOUNT_REASON.test(err.vendorCode ?? '') &&
    !ACCOUNT_ERROR.test(err.message)
  );
}

/** Like `isPolicyRejection`, and a good answer that was lost on its way: vendors refuse in those too,
 * and nobody read it. */
export function mayBeRefusal(err: AiProviderError): boolean {
  const lost = err.status === 200 && (err.code === 'timeout' || err.code === 'network');
  return lost || isPolicyRejection(err);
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
  // The message about a limited account names the use policy, but it is not about this prompt.
  const aboutAccount = candidates?.[0]?.finishReason === GEMINI_ACCOUNT_LIMITED;
  return (
    Boolean(promptFeedback?.blockReason) ||
    (!aboutAccount && POLICY_WORDS.test(String(candidates?.[0]?.finishMessage ?? ''))) ||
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
  const matchedSource = finishReason === OUTPUT_ONLY_STOP;
  if ((matchedSource || finishReason === GEMINI_ACCOUNT_LIMITED) && !hasBlockSignal(json)) {
    throw new AiProviderError(
      provider,
      'empty_response',
      `${provider} stopped with ${finishReason}`,
      null,
      null,
      matchedSource ? MATCHED_SOURCE : GEMINI_ACCOUNT_LIMITED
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
