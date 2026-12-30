import { assertEquals, assertThrows } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { AiProviderError } from './llmTransport.ts';
import {
  assertNotRefused,
  geminiBlocked,
  isPolicyRejection,
  mayBeRefusal,
} from './policyRefusal.ts';

const REFUSED: Array<[string, unknown]> = [
  ['gemini block reason', { promptFeedback: { blockReason: 'BLOCKLIST' } }],
  ['gemini policy finish', { candidates: [{ finishReason: 'SPII' }] }],
  [
    'gemini blocked rating',
    { candidates: [{ finishReason: 'OTHER', safetyRatings: [{}, { blocked: true }] }] },
  ],
  [
    'gemini blocked rating on text that matched a source',
    { candidates: [{ finishReason: 'RECITATION', safetyRatings: [{ blocked: true }] }] },
  ],
  [
    'gemini policy message with a general finish',
    { candidates: [{ finishReason: 'OTHER', finishMessage: 'Blocked by the content policy.' }] },
  ],
  ['gemini blocked prompt', { promptFeedback: { safetyRatings: [{ blocked: true }] } }],
  ['claude refusal', { stop_reason: 'refusal', content: [] }],
  ['openai content filter', { choices: [{ finish_reason: 'content_filter' }] }],
  ['openai refusal text', { choices: [{ message: { refusal: 'I cannot help with that.' } }] }],
];

for (const [name, json] of REFUSED) {
  Deno.test(`assertNotRefused: ${name}`, () => {
    const err = assertThrows(() => assertNotRefused('gemini', json), AiProviderError);
    assertEquals(isPolicyRejection(err), true);
  });
}

Deno.test('assertNotRefused lets ordinary, empty and unreadable answers through', () => {
  for (const json of [
    null,
    {},
    { candidates: [{ finishReason: 'STOP', safetyRatings: [{ blocked: false }] }] },
    { candidates: [{ finishReason: 'MAX_TOKENS' }] },
    { stop_reason: 'end_turn' },
    { choices: [{ finish_reason: 'stop', message: { refusal: null } }] },
  ]) {
    assertNotRefused('gemini', json);
  }
});

Deno.test('text that matched a source is not used, and is not a refusal of the prompt', () => {
  const err = assertThrows(
    () => assertNotRefused('gemini', { candidates: [{ finishReason: 'RECITATION' }] }),
    AiProviderError
  );
  assertEquals([err.code, isPolicyRejection(err)], ['empty_response', false]);
});

const rejects = (status: number, message: string) =>
  isPolicyRejection(new AiProviderError('gemini', 'bad_request', message, status));

Deno.test(
  'a limited account is not a refusal of the prompt, unless the prompt is blocked too',
  () => {
    const candidate = {
      finishReason: 'PUP_LIMITED_DISABLED',
      finishMessage: 'The account broke the Prohibited Use Policy.',
    };
    const limited = { candidates: [candidate] };
    assertEquals(geminiBlocked(limited), false);
    const err = assertThrows(() => assertNotRefused('gemini', limited), AiProviderError);
    assertEquals(isPolicyRejection(err), false);
    const blocked = { ...limited, promptFeedback: { blockReason: 'SAFETY' } };
    assertEquals(geminiBlocked(blocked), true);
  }
);

Deno.test('isPolicyRejection: a block that only mentions an account word is a refusal', () => {
  for (const message of [
    "Request blocked by your organization's policy.",
    'This account may not request this content.',
    'Blocked for this project.',
    'You do not have permission to create this kind of content.',
    'The caller does not have permission to depict this person.',
    'This image is not allowed on your billing plan or permission level.',
  ]) {
    assertEquals([message, rejects(403, message)], [message, true]);
  }
});

Deno.test('isPolicyRejection: a key, account or region problem is not a refusal', () => {
  for (const [status, message] of [
    [400, 'API key not valid. Please pass a valid API key.'],
    [400, 'API Key not found. Please pass a valid API key.'],
    [400, 'Billing hard limit has been reached.'],
    [400, 'User location is not supported for the API use.'],
    [401, 'Request had invalid authentication credentials.'],
    [401, 'Incorrect API key provided.'],
    [403, 'The caller does not have permission'],
    [403, 'Your API key was reported as leaked. Please use another API key.'],
    [403, 'Your organization must be verified to use this model.'],
    [403, 'This project has a billing account issue.'],
    [403, 'Payment verification is required for this project.'],
    [403, 'Country, region, or territory not supported'],
    [403, 'Your project has been denied access. Please contact support.'],
    [403, 'The Gemini API free tier is not available for this project.'],
    [400, 'Gemini API free tier is not available in your country. Please enable billing.'],
    [403, 'Generative Language API has not been used in project 1 before or it is disabled.'],
    [403, 'Requests to this API generativelanguage.googleapis.com are blocked.'],
    [403, 'You have insufficient permissions for this operation.'],
    [403, 'Permission denied on the service.'],
  ] as Array<[number, string]>) {
    assertEquals([message, rejects(status, message)], [message, false]);
  }
});

Deno.test("isPolicyRejection: Google's reason tells an account problem from a refusal", () => {
  const rejected = (reason: string | null, message = 'This request is not allowed.') =>
    isPolicyRejection(new AiProviderError('gemini', 'auth', message, 403, null, reason));
  assertEquals(
    [
      'FREE_TIER_VERIFICATION_REQUIRED',
      'SERVICE_DISABLED',
      'API_KEY_IP_ADDRESS_BLOCKED',
      'ACCESS_DENIED',
    ].map((reason) => rejected(reason)),
    [false, false, false, false]
  );
  assertEquals(
    [null, 'CONTENT_BLOCKED', 'SECURITY_POLICY_VIOLATED'].map((reason) => rejected(reason)),
    [true, true, true]
  );
  assertEquals(rejected('CONSUMER_SUSPENDED', 'Blocked by the content policy.'), true);
  assertEquals(rejected('ACCESS_DENIED', 'Blocked by the content policy.'), true);
  const limited = new AiProviderError('gemini', 'rate_limited', 'x', 429, null, 'CONTENT_BLOCKED');
  assertEquals(isPolicyRejection(limited), true);
});

Deno.test('mayBeRefusal: a good answer lost on its way may have been one', () => {
  const lost = (code: 'timeout' | 'network', status: number | null) =>
    mayBeRefusal(new AiProviderError('gemini', code, 'lost', status));
  assertEquals([lost('timeout', 200), lost('network', 200)], [true, true]);
  assertEquals([lost('timeout', null), lost('timeout', 503)], [false, false]);
});

Deno.test('isPolicyRejection: an ordinary failure is not a refusal', () => {
  assertEquals(isPolicyRejection(new AiProviderError('gemini', 'timeout', 'timed out')), false);
  assertEquals(
    isPolicyRejection(new AiProviderError('gemini', 'bad_request', 'API key not valid.', 400)),
    false
  );
});
