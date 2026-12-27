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
