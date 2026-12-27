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

Deno.test('matchOperation refuses a value of the wrong type', () => {
  const property = 'property_id=p';
  const patch = (payload: unknown) =>
    match('update-booking-details', 'POST', property, {
      bookingId: 'b',
      operation: 'patch',
      payload,
    });
  assertEquals(patch({ booking_rate: 5000, has_pets: true, pet_name: null }), 'bookings.update');
  assertEquals(patch({ booking_rate: {} }), 'payload.booking_rate must be a number');
  assertEquals(patch({ booking_rate: '5000' }), 'payload.booking_rate must be a number');
  assertEquals(patch({ has_pets: 'yes' }), 'payload.has_pets must be a boolean');
  assertEquals(patch({ pet_name: ['x'] }), 'payload.pet_name must be a string');
  assertEquals(patch(null), 'payload is required');
  assertEquals(patch([]), 'payload must be an object');
  assertEquals(
    match('property-pricing', 'PATCH', property, { unblockDateKeys: '2027-01-01' }),
    'unblockDateKeys must be an array'
  );
});

Deno.test(
  'matchOperation checks numbers and booleans in the query, and refuses a repeated key',
  () => {
    const list = (query: string) => match('list-bookings', 'GET', `property_id=p&${query}`);
    assertEquals(list('page=2&limit=50&has_pets=true'), 'bookings.list');
    assertEquals(list('page=two'), 'page must be a number');
    assertEquals(list('page='), 'page must be a number');
    assertEquals(list('has_pets=1'), 'has_pets must be true or false');
    assertEquals(
      match('get-booking', 'GET', 'property_id=p&booking_id=b&format=x&format=row'),
      'format is repeated'
    );
  }
);

Deno.test('price overrides from a token must be numbers by date', () => {
  const save = (dateOverrides: unknown) =>
    match('property-pricing', 'PATCH', 'property_id=p', { dateOverrides });
  assertEquals(save({ '2027-01-01': 3000 }), 'pricing.update');
  assertEquals(save({ '2027-01-01': '3000' }), 'dateOverrides.2027-01-01 must be a number');
  assertEquals(save({ '2027-01-01': [] }), 'dateOverrides.2027-01-01 must be a number');
  assertEquals(save({ '2027-01-01': null }), 'dateOverrides.2027-01-01 must be a number');
});

Deno.test('a token cannot change where the messages for a guest go', () => {
  for (const field of ['guest_email', 'guest_phone_number']) {
    assertEquals(
      match('update-booking-details', 'POST', 'property_id=p', {
        bookingId: 'b',
        operation: 'patch',
        payload: { [field]: 'x' },
      }),
      `payload.${field} is not available to agent tokens`
    );
  }
});

Deno.test('a cancellation from a token always follows the refund policy', () => {
  const cancel = { bookingId: 'b', confirm: true };
  assertEquals(match('cancel-booking', 'POST', 'property_id=p', cancel), 'bookings.cancel');
  for (const field of ['refundOverridePhp', 'overrideNote']) {
    assertEquals(
      match('cancel-booking', 'POST', 'property_id=p', { ...cancel, [field]: 1 }),
      `${field} is not available to agent tokens`
    );
  }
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

Deno.test('redactForAgent hides how a refund is paid out, not how much', () => {
  assertEquals(
    redactForAgent({
      sd_refund_method: 'cash',
      sd_refund_cash_pickup_note: 'x',
      sd_refund_amount: 1500,
    }),
    { sd_refund_amount: 1500 }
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
