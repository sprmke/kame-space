import { assert, assertEquals, assertMatch } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import {
  agentEmail,
  functionNameFromUrl,
  generateAgentToken,
  hashAgentToken,
} from './agentAuth.ts';
import { redactForAgent } from './redact.ts';
import { AGENT_OPERATIONS, manifestOperation, matchOperation, operationsFor } from './registry.ts';
import { manilaDate, threadListing } from './summary.ts';

Deno.test('generateAgentToken: 32 random bytes, a matching hash and a short prefix', async () => {
  const first = await generateAgentToken();
  const second = await generateAgentToken();
  assertMatch(first.token, /^kame_agt_[A-Za-z0-9_-]{43}$/);
  assert(first.token !== second.token);
  assertEquals(first.hash, await hashAgentToken(first.token));
  assertMatch(first.hash, /^[0-9a-f]{64}$/);
  assertEquals(first.prefix, first.token.slice(0, 15));
  assertEquals(agentEmail(first.prefix), `agent+${first.token.slice(9, 15)}@agents.kame.invalid`);
});

Deno.test('functionNameFromUrl accepts only a bare function path', () => {
  const name = (path: string) => functionNameFromUrl(`https://x.test${path}`);
  assertEquals(name('/list-bookings'), 'list-bookings');
  assertEquals(name('/functions/v1/list-bookings?a=1'), 'list-bookings');
  assertEquals(name('/functions/v1/list-bookings/'), 'list-bookings');
  for (const path of ['/', '/a/b', '/list-bookings/x', '//list-bookings', '/list%2Dbookings']) {
    assertEquals(name(path), null, path);
  }
});

const match = (fn: string, method: string, query: string, body?: unknown) => {
  const result = matchOperation(operationsFor(fn, method), new URLSearchParams(query), body);
  return result.ok ? result.operation.id : result.reason;
};

Deno.test('matchOperation tells apart operations that share a function and method', () => {
  const property = 'property_id=p';
  assertEquals(
    match('property-pricing', 'PATCH', property, { unblockDateKeys: ['2027-01-01'] }),
    'calendar.unblock'
  );
  assertEquals(
    match('property-pricing', 'PATCH', property, { weekdayNightlyRate: 1 }),
    'pricing.update'
  );
  assertEquals(
    match('update-booking-details', 'POST', property, {
      bookingId: 'b',
      operation: 'patch',
      payload: { sd_refund_bank: 'x' },
    }),
    'payload.sd_refund_bank is not available to agent tokens'
  );
  const dates = { checkInDate: '2027-01-01', checkOutDate: '2027-01-02' };
  assertEquals(
    match('update-booking-details', 'POST', property, {
      bookingId: 'b',
      operation: 'reschedule',
      ...dates,
    }),
    'bookings.reschedule'
  );
});

Deno.test('matchOperation refuses unknown keys, missing fields and odd bodies', () => {
  const inbox = 'property_id=p';
  const reply = { conversationId: 'c', text: 'Hi' };
  assertEquals(match('social-inbox-send', 'POST', inbox, reply), 'inbox.reply');
  for (const body of [
    { ...reply, attachments: [] },
    { ...reply, templateKey: 'k' },
    { conversationId: 'c' },
    JSON.parse('{"conversationId":"c","text":"Hi","__proto__":{"templateKey":"k"}}'),
    null,
    [],
    'text',
  ]) {
    assert(match('social-inbox-send', 'POST', inbox, body) !== 'inbox.reply', JSON.stringify(body));
  }
  assertEquals(
    match('get-booking', 'GET', 'booking_id=b&parking_id=p'),
    'parking_id is not available to agent tokens'
  );
  assertEquals(match('property-pricing', 'GET', ''), 'property_id is required');
});

Deno.test('redactForAgent removes nested secrets in either case style and keeps the rest', () => {
  assertEquals(
    redactForAgent({
      id: 1,
      settings: { gcash: '09' },
      refund: { accountNumber: '1', accountName: 'A', amount: 5, bank: 'GCash' },
      guests: [{ name: 'A', guest2_valid_id_url: 'u', primaryIdentityVerificationId: 'v' }],
      changes: [
        { field: 'sd_refund_account_number', from: '1', to: '2' },
        { field: 'status', from: 'a', to: 'b' },
      ],
      attachments: [{ kind: 'image', url: 'u', name: 'id.png' }],
      nextCursor: 'c',
      logoUrl: 'l',
    }),
    {
      id: 1,
      refund: { amount: 5 },
      guests: [{ name: 'A' }],
      changes: [{ field: 'sd_refund_account_number' }, { field: 'status', from: 'a', to: 'b' }],
      attachments: [{ kind: 'image', name: 'id.png' }],
      nextCursor: 'c',
      logoUrl: 'l',
    }
  );
});

Deno.test('redactForAgent leaves the manifest untouched', () => {
  const manifest = JSON.parse(JSON.stringify(AGENT_OPERATIONS.map(manifestOperation)));
  assertEquals(redactForAgent(manifest), manifest);
});

Deno.test('threadListing follows the inbox scope rule', () => {
  const listings = [{ id: 'a' }, { id: 'b' }];
  const channels = [
    { id: 'org', property_id: null, parking_id: null },
    { id: 'own-a', property_id: 'a', parking_id: null },
    { id: 'parking', property_id: null, parking_id: 'k' },
    { id: 'hidden', property_id: 'z', parking_id: null },
  ];
  const listing = (platform: string, property_id: string | null, connection_id: string | null) =>
    threadListing({ platform, property_id, connection_id }, channels, listings)?.id ?? null;
  assertEquals(listing('web', 'b', null), 'b');
  assertEquals(listing('web', 'z', null), null);
  assertEquals(listing('facebook', null, 'own-a'), 'a');
  assertEquals(listing('facebook', null, 'org'), 'b');
  assertEquals(listing('facebook', null, 'parking'), null);
  assertEquals(listing('facebook', null, 'hidden'), null);
  assertEquals(listing('facebook', null, 'unknown'), null);
});

Deno.test('manilaDate turns over at Manila midnight', () => {
  assertEquals(manilaDate(new Date('2027-01-01T15:59:00Z')), '2027-01-01');
  assertEquals(manilaDate(new Date('2027-01-01T16:00:00Z')), '2027-01-02');
});
