/*
 * Agent access (#933): what a `kame_agt_` token can and cannot reach, through the real handlers.
 */
import {
  assert,
  assertEquals,
  assertNotEquals,
  assertRejects,
  assertStringIncludes,
} from 'https://deno.land/std@0.224.0/assert/mod.ts';

import {
  addToken,
  ADMIN_EMAIL,
  buildRequest,
  type CallOptions,
  callFunction,
  dataCalls,
  db,
  OTHER,
  OTHER_BOOKING,
  OWN,
  OWN_BOOKING,
  resetDb,
  USER_ID,
} from './harness/agentAccess.ts';
import { verifyAdminJwt } from '../_shared/auth.ts';
import { tryGetAuthenticatedUser, verifyAuthenticatedUser } from '../_shared/orgAuth.ts';
import { verifySuperAdminJwt } from '../_shared/superAdminAuth.ts';
import { AGENT_OPERATIONS } from '../_shared/agentAccess/registry.ts';

const readOwnBookings: CallOptions = { query: { property_id: OWN.property } };
const DAY_MS = 86_400_000;

function agentTest(name: string, run: () => Promise<void>): void {
  Deno.test(`agent access: ${name}`, async () => {
    resetDb();
    await run();
  });
}

agentTest('a valid read token lists its own bookings', async () => {
  const response = await callFunction('list-bookings', {
    ...readOwnBookings,
    token: await addToken(),
  });
  assertEquals(response.status, 200);
  const { data } = await response.json();
  assertEquals(
    data.map((row: { id: string }) => row.id),
    [OWN_BOOKING]
  );
});

// ── 401 ─────────────────────────────────────────────────────────────────────────────────────

agentTest('no token is 401', async () => {
  assertEquals((await callFunction('list-bookings', readOwnBookings)).status, 401);
});

agentTest('a wrong token is 401 and reads nothing', async () => {
  await addToken();
  for (const token of [`kame_agt_${'z'.repeat(43)}`, 'kame_agt_short', 'KAME_AGT_x']) {
    const response = await callFunction('list-bookings', { ...readOwnBookings, token });
    assertEquals(response.status, 401, token);
  }
  assertEquals(dataCalls(), []);
});

agentTest('an expired token is 401', async () => {
  const token = await addToken({ expires_at: new Date(Date.now() - 1000).toISOString() });
  assertEquals((await callFunction('list-bookings', { ...readOwnBookings, token })).status, 401);
  assertEquals(dataCalls(), []);
});

agentTest('a revoked token stops on the very next request, with no cache window', async () => {
  const token = await addToken();
  assertEquals((await callFunction('list-bookings', { ...readOwnBookings, token })).status, 200);
  db.tokens[0].revoked_at = new Date().toISOString();
  assertEquals((await callFunction('list-bookings', { ...readOwnBookings, token })).status, 401);
});

// ── 403 ─────────────────────────────────────────────────────────────────────────────────────

const blockDates: CallOptions = {
  method: 'PATCH',
  query: { property_id: OWN.property },
  body: { blockRange: { startDate: '2027-02-01', endDate: '2027-02-03' } },
};

agentTest('a read token on a write is 403 and nothing is written or recorded', async () => {
  const token = await addToken();
  assertEquals((await callFunction('property-pricing', { ...blockDates, token })).status, 403);
  assertEquals(dataCalls(), []);
});

agentTest('an unlisted function is 403 behind every kind of wrapper', async () => {
  const token = await addToken({ scopes: ['read', 'write'] });
  for (const [fn, method] of [
    ['org-team-members', 'GET'],
    ['org-billing-details', 'GET'],
    ['delete-property', 'POST'],
    ['get-session-context', 'GET'],
    ['get-booked-dates', 'GET'],
    ['dashboard-assistant-chat', 'POST'],
    ['telegram-admin-cron', 'POST'],
    ['submit-form', 'POST'],
  ]) {
    const response = await callFunction(fn, {
      method,
      token,
      ...(method === 'POST' ? { body: {} } : {}),
    });
    assertEquals(response.status, 403, fn);
  }
  assertEquals(dataCalls(), []);
});

agentTest('a listed function refuses methods and fields that are not listed', async () => {
  const token = await addToken({ scopes: ['read', 'write'] });
  const query = { property_id: OWN.property };
  const update = { bookingId: OWN_BOOKING };
  const refused: Array<[string, CallOptions]> = [
    ['finance-line-items', { method: 'DELETE', query: { ...query, id: 'x' } }],
    ['finance-line-items', { method: 'POST', query, body: { action: 'extend_series' } }],
    ['social-inbox-messages', { method: 'POST', query, body: { action: 'unsend' } }],
    ['get-booking', { query: { booking_id: OWN_BOOKING, parking_id: 'p' } }],
    [
      'transition-booking',
      {
        method: 'POST',
        query,
        body: { ...update, toStatus: 'COMPLETED', devControls: {} },
      },
    ],
    [
      'transition-booking',
      {
        method: 'POST',
        query,
        body: { ...update, toStatus: 'COMPLETED', payload: { sd_refund_account_number: '1' } },
      },
    ],
    [
      'update-booking-details',
      {
        method: 'POST',
        query,
        body: { ...update, operation: 'review_document', requirementId: 'gaf' },
      },
    ],
    [
      'update-booking-details',
      {
        method: 'POST',
        query,
        body: { ...update, operation: 'patch', payload: { sd_refund_bank: 'GCash' } },
      },
    ],
    [
      'property-pricing',
      {
        method: 'PATCH',
        query,
        body: { unblockDateKeys: ['2027-02-01'], weekdayNightlyRate: 1 },
      },
    ],
  ];
  for (const [fn, options] of refused) {
    const response = await callFunction(fn, { ...options, token });
    assertEquals(response.status, 403, `${fn} ${JSON.stringify(options)}`);
  }
  assertEquals(dataCalls(), []);
});

agentTest('the URL cannot name a listed function while another one is mounted', async () => {
  const token = await addToken();
  for (const path of ['/list-bookings', '/org-team-members/list-bookings', '/list-bookings/x']) {
    const response = await callFunction('org-team-members', { token, path });
    assertEquals(response.status, 403, path);
  }
});

// ── Admin emails give a token nothing ────────────────────────────────────────────────────────

agentTest('an admin host token cannot read another organization', async () => {
  const token = await addToken();
  const other = { property_id: OTHER.property };
  const reads: Array<[string, Record<string, string>]> = [
    ['list-bookings', other],
    ['get-booking', { ...other, booking_id: OTHER_BOOKING, format: 'row' }],
    ['get-booking', { org_id: OTHER.org, booking_id: OTHER_BOOKING }],
    ['property-pricing', other],
    ['list-properties', { orgId: OTHER.org }],
    ['agent-summary', other],
  ];
  for (const [fn, query] of reads) {
    assertEquals((await callFunction(fn, { token, query })).status, 403, fn);
  }
  const wrongProperty = await callFunction('get-booking', {
    token,
    query: { property_id: OWN.property, booking_id: OTHER_BOOKING },
  });
  assertEquals(wrongProperty.status, 404);
});

agentTest('the same host does reach the other organization with a browser session', async () => {
  const response = await callFunction('list-bookings', {
    token: 'browser-session',
    query: { property_id: OTHER.property },
  });
  assertEquals(response.status, 200);
});

agentTest('an admin host token lists only its own organizations', async () => {
  const response = await callFunction('list-organizations', { token: await addToken() });
  assertEquals(response.status, 200);
  const { data } = await response.json();
  assertEquals(data.isSuperAdmin, false);
  assertEquals(
    data.organizations.map((org: { id: string }) => org.id),
    [OWN.org]
  );
});

agentTest('a super admin function refuses an admin host token', async () => {
  const token = await addToken({ scopes: ['read', 'write'] });
  assertEquals((await callFunction('super-admin-overview', { token })).status, 403);
  assertEquals((await callFunction('list-hosts', { token })).status, 403);
});

agentTest('the auth helpers refuse a token on their own, without the wrapper', async () => {
  const token = await addToken({ scopes: ['read', 'write'] });
  const status = async (verify: (req: Request) => Promise<unknown>, fn: string) => {
    const thrown = await assertRejects(() => verify(buildRequest(fn, { token })));
    return (thrown as unknown as Response).status;
  };
  for (const fn of ['list-bookings', 'super-admin-overview']) {
    assertEquals(await status(verifyAdminJwt, fn), 403);
    assertEquals(await status(verifySuperAdminJwt, fn), 403);
    assertEquals(await status(tryGetAuthenticatedUser, fn), 403);
  }
  assertEquals(await status(verifyAuthenticatedUser, 'org-team-members'), 403);
});

agentTest('handlers get the real user id and an email that matches no list', async () => {
  const token = await addToken();
  const user = await verifyAuthenticatedUser(
    buildRequest('list-bookings', { ...readOwnBookings, token })
  );
  assertEquals(user.id, USER_ID);
  assertNotEquals(user.email, ADMIN_EMAIL);
  assertStringIncludes(user.email, '@agents.kame.invalid');
});

// ── Token management ─────────────────────────────────────────────────────────────────────────

agentTest('a token cannot list, create or revoke tokens', async () => {
  const token = await addToken({ scopes: ['read', 'write'] });
  assertEquals((await callFunction('agent-tokens', { token })).status, 403);
  for (const body of [
    { action: 'create', name: 'Another', access: 'write' },
    { action: 'revoke', id: 'token-0' },
  ]) {
    const response = await callFunction('agent-tokens', { method: 'POST', token, body });
    assertEquals(response.status, 403);
  }
  assertEquals(db.tokens.length, 1);
  assertEquals(db.tokens[0].revoked_at, null);
});

// ── Response fields ──────────────────────────────────────────────────────────────────────────

agentTest('booking reads leave out ID documents, bank details and access links', async () => {
  const token = await addToken();
  const responses = [
    await callFunction('list-bookings', { ...readOwnBookings, token }),
    await callFunction('get-booking', {
      token,
      query: { property_id: OWN.property, booking_id: OWN_BOOKING, format: 'row' },
    }),
  ];
  for (const response of responses) {
    const { data } = await response.json();
    const row = Array.isArray(data) ? data[0] : data;
    assertEquals(row.primary_guest_name, 'Test Guest');
    for (const field of [
      'valid_id_url',
      'guest2_valid_id_ai_summary',
      'payment_receipt_url',
      'sd_refund_bank',
      'sd_refund_account_name',
      'sd_refund_account_number',
      'stay_guide_token',
      'guest_essentials_override',
    ]) {
      assert(!(field in row), field);
    }
  }
});

agentTest('a browser session still gets every booking field', async () => {
  const response = await callFunction('list-bookings', {
    ...readOwnBookings,
    token: 'browser-session',
  });
  const { data } = await response.json();
  assertEquals(data[0].sd_refund_account_number, '000111222');
});

// ── Writes ───────────────────────────────────────────────────────────────────────────────────

agentTest('a write is recorded with its operation and status, never its body', async () => {
  const token = await addToken({ scopes: ['read', 'write'] });
  const response = await callFunction('property-pricing', { ...blockDates, token });
  assertEquals(db.events, [
    {
      id: 1,
      token_id: 'token-0',
      user_id: USER_ID,
      operation: 'calendar.block',
      method: 'PATCH',
      path: '/property-pricing',
      status: response.status,
    },
  ]);
});

agentTest('a write that cannot be recorded does not run', async () => {
  const token = await addToken({ scopes: ['read', 'write'] });
  db.failEventInsert = true;
  assertEquals((await callFunction('property-pricing', { ...blockDates, token })).status, 503);
  assertEquals(
    dataCalls().map((call) => call.path),
    ['agent_write_events']
  );
});

agentTest('a write to another organization is refused and still recorded', async () => {
  const token = await addToken({ scopes: ['read', 'write'] });
  const response = await callFunction('property-pricing', {
    ...blockDates,
    query: { property_id: OTHER.property },
    token,
  });
  assertEquals(response.status, 403);
  assertEquals(
    db.events.map((event) => event.status),
    [403]
  );
});

async function assertClaimIsScopedToToken(): Promise<void> {
  const token = await addToken({ scopes: ['read', 'write'] });
  await callFunction('transition-booking', {
    method: 'POST',
    token,
    query: { property_id: OWN.property },
    headers: { 'Idempotency-Key': 'key-1' },
    body: { bookingId: OWN_BOOKING, toStatus: 'NOT_A_STATUS' },
  });
  const claim = db.calls.find(
    (call) => call.path === 'request_idempotency' && call.method === 'POST'
  );
  assertEquals((claim?.body as { key: string }).key, 'agent:token-0:key-1');
}

agentTest(
  'an idempotency key from a token cannot collide with another caller',
  assertClaimIsScopedToToken
);

agentTest('the claim stays token scoped when the expired-row clean-up runs first', async () => {
  const random = Math.random;
  Math.random = () => 0;
  try {
    await assertClaimIsScopedToToken();
  } finally {
    Math.random = random;
  }
  assertEquals(db.calls.find((call) => call.path === 'request_idempotency')?.method, 'DELETE');
});

agentTest('a token over its rate limit is 429', async () => {
  const token = await addToken();
  db.rateCount = 121;
  const response = await callFunction('list-bookings', { ...readOwnBookings, token });
  assertEquals(response.status, 429);
  assert(Number(response.headers.get('Retry-After')) > 0);
  assertEquals(dataCalls(), []);
});

agentTest('last use is saved at most once a minute', async () => {
  const token = await addToken();
  const saves = () =>
    db.calls.filter((call) => call.path === 'agent_tokens' && call.method === 'PATCH').length;
  await callFunction('list-bookings', { ...readOwnBookings, token });
  await callFunction('list-bookings', { ...readOwnBookings, token });
  assertEquals(saves(), 1);
  db.tokens[0].last_used_at = new Date(Date.now() - DAY_MS).toISOString();
  await callFunction('list-bookings', { ...readOwnBookings, token });
  assertEquals(saves(), 2);
});

// ── Registry ─────────────────────────────────────────────────────────────────────────────────

const FUNCTIONS_DIR = new URL('../', import.meta.url);

Deno.test(
  'agent registry: every listed function exists, is host scoped and mounts by name',
  async () => {
    const config = await Deno.readTextFile(new URL('../config.toml', FUNCTIONS_DIR));
    for (const fn of new Set(AGENT_OPERATIONS.map((operation) => operation.fn))) {
      const source = await Deno.readTextFile(new URL(`${fn}/index.ts`, FUNCTIONS_DIR));
      assert(new RegExp(`serveAuthenticated\\(\\s*'${fn}'`).test(source), `${fn} wrapper`);
      assert(!/verify(Super)?AdminJwt\(/.test(source), `${fn} uses an admin check`);
      // The gateway would reject a bearer that is not a JWT before the function runs.
      assert(config.includes(`[functions.${fn}]\nverify_jwt = false`), `${fn} verify_jwt`);
    }
  }
);

Deno.test('agent registry: ids are unique and nothing off limits is listed', () => {
  const ids = AGENT_OPERATIONS.map((operation) => operation.id);
  assertEquals(new Set(ids).size, ids.length);
  const offLimits =
    /token|team|role|invit|billing|plan|subscription|payment|verification|identity|settings|admin|cron|webhook|delete|assistant|public|guest-|upload|export|import|meta-inbox|telegram/;
  assertEquals(
    AGENT_OPERATIONS.map((operation) => operation.fn).filter((fn) => offLimits.test(fn)),
    []
  );
});

Deno.test(
  'agent registry: a write that moves money, messages a guest or cannot be undone is high risk',
  () => {
    const lowRiskWrites = AGENT_OPERATIONS.filter(
      (operation) => operation.access === 'write' && operation.risk === 'low'
    ).map((operation) => operation.id);
    assertEquals(lowRiskWrites, [
      'calendar.block',
      'calendar.unblock',
      'maintenance.items.create',
      'maintenance.items.update',
    ]);
    assert(AGENT_OPERATIONS.every((op) => op.access === 'write' || op.method === 'GET'));
  }
);
