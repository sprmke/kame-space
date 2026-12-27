import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { addToken, callFunction, db, OWN, OWN_BOOKING, resetDb } from '../harness/agentAccess.ts';

Deno.test('agent-summary needs an agent token', async () => {
  resetDb();
  assertEquals((await callFunction('agent-summary')).status, 401);
  assertEquals((await callFunction('agent-summary', { token: 'browser-session' })).status, 401);
});

Deno.test('agent-summary covers only the user listings and names no guest', async () => {
  resetDb();
  for (const row of db.bookings) {
    row.check_in_date_sql = '2027-01-10';
    row.check_out_date_sql = '2027-01-12';
  }
  const response = await callFunction('agent-summary', { token: await addToken() });
  assertEquals(response.status, 200);
  const text = await response.text();
  const summary = JSON.parse(text);
  assertEquals(summary.properties, [{ id: OWN.property, name: 'Own place' }]);
  assertEquals(summary.upcoming, [
    {
      booking_id: OWN_BOOKING,
      property: 'Own place',
      status: 'PENDING_REVIEW',
      check_in: '2027-01-10',
      check_out: '2027-01-12',
      nights: 2,
      url: `https://kamespace.com/org/own/property/own-place/bookings/${OWN_BOOKING}`,
    },
  ]);
  assertEquals(summary.needs_action, {
    pending_review: 1,
    pending_documents: 0,
    unread_threads: 0,
  });
  assertEquals(summary.open_threads, []);
  assert(!text.includes('Test Guest'));

  const stays = db.calls.find(
    (call) => call.path === 'guest_submissions' && call.query.has('check_out_date_sql')
  );
  assert(!/name|email|phone|\*/.test(stays!.query.get('select')!));
});

Deno.test('threads the user cannot see never push out the ones they can', async () => {
  resetDb();
  const thread = (id: string, over: Record<string, unknown>) => ({
    id,
    organization_id: OWN.org,
    conversation_type: 'dm',
    platform: 'web',
    property_id: null,
    connection_id: null,
    unread_count: 1,
    reply_status: 'pending',
    last_message_at: '2027-01-02T00:00:00Z',
    ...over,
  });
  db.channels = [
    { id: 'mine', organization_id: OWN.org, property_id: OWN.property, parking_id: null },
    { id: 'parking', organization_id: OWN.org, property_id: null, parking_id: 'p' },
  ].map((row) => ({ ...row, platform: 'facebook', status: 'connected' }));
  db.threads = [
    ...Array.from({ length: 300 }, (_, i) => thread(`hidden-web-${i}`, { property_id: 'gone' })),
    ...Array.from({ length: 300 }, (_, i) =>
      thread(`hidden-meta-${i}`, { platform: 'facebook', connection_id: 'parking' })
    ),
    thread('web', { property_id: OWN.property }),
    thread('meta', { platform: 'facebook', connection_id: 'mine' }),
  ];
  const response = await callFunction('agent-summary', { token: await addToken() });
  const summary = await response.json();
  assertEquals(summary.needs_action.unread_threads, 2);
  assertEquals(
    summary.open_threads.map((row: { id: string }) => row.id),
    ['web', 'meta']
  );
});
