import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

/*
 * HTTP contract for the public date change request endpoint. Same guard order as the
 * quote: preflight, method, then the booking id before any booking read or write.
 */

const FUNCTIONS_URL = 'http://127.0.0.1:54321';

Deno.env.set('EDGE_HANDLER_TEST', '1');
Deno.env.set('SUPABASE_URL', FUNCTIONS_URL);
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
Deno.env.set('SUPABASE_ANON_KEY', 'test-anon-key');

let calls: string[] = [];

globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  calls.push(`${init?.method ?? 'GET'} ${url}`);
  return Promise.resolve(
    new Response(JSON.stringify({ message: `unexpected fetch ${url}` }), { status: 599 })
  );
}) as typeof fetch;

const { getMountedEdgeHandler } = await import('../../_shared/serveEdge.ts');
await import('../../guest-date-change-request/index.ts');

const request = getMountedEdgeHandler('guest-date-change-request');
assert(request, 'guest-date-change-request must mount through a serve wrapper');

Deno.test('guest-date-change-request answers a CORS preflight without a session', async () => {
  calls = [];
  const response = await request!(
    new Request(`${FUNCTIONS_URL}/guest-date-change-request`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://kamespace.com' },
    })
  );
  assertEquals(response.status, 200);
  assertEquals(calls, []);
});

Deno.test('guest-date-change-request rejects a read and an invalid booking id', async () => {
  calls = [];
  const wrongVerb = await request!(new Request(`${FUNCTIONS_URL}/guest-date-change-request`));
  assertEquals(wrongVerb.status, 405);
  assertEquals(calls, []);

  const badId = await request!(
    new Request(`${FUNCTIONS_URL}/guest-date-change-request`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ bookingId: 'nope', action: 'withdraw' }),
    })
  );
  assertEquals(badId.status, 404);
  assertEquals(calls, []);
});
