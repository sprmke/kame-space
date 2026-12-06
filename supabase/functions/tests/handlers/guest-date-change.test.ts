import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

/*
 * HTTP contract for the two public date change endpoints.
 *
 * Both are anonymous-reachable when called with a booking access token, so the
 * order of guards is the contract: preflight, method, then the booking id before
 * any booking read or rate-limit table access. These cases pin that order without
 * touching a booking, a quote, or the request table.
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

await import('../../guest-date-change-quote/index.ts');
await import('../../guest-date-change-request/index.ts');

const quote = getMountedEdgeHandler('guest-date-change-quote');
const request = getMountedEdgeHandler('guest-date-change-request');
assert(quote, 'guest-date-change-quote must mount through a serve wrapper');
assert(request, 'guest-date-change-request must mount through a serve wrapper');

function reset() {
  calls = [];
}

Deno.test('guest-date-change-quote answers a CORS preflight without a session', async () => {
  reset();
  const response = await quote!(
    new Request(`${FUNCTIONS_URL}/guest-date-change-quote`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://kamespace.com' },
    })
  );
  assertEquals(response.status, 200);
  assertEquals(response.headers.get('access-control-allow-origin'), 'https://kamespace.com');
  assertEquals(calls, []);
});

Deno.test('guest-date-change-quote rejects a POST and a missing booking id', async () => {
  reset();
  const wrongVerb = await quote!(
    new Request(`${FUNCTIONS_URL}/guest-date-change-quote?bookingId=not-a-uuid`, { method: 'POST' })
  );
  assertEquals(wrongVerb.status, 405);
  assertEquals(calls, [], 'the method guard runs before any I/O');

  const badId = await quote!(
    new Request(`${FUNCTIONS_URL}/guest-date-change-quote?bookingId=nope`, { method: 'GET' })
  );
  assertEquals(badId.status, 404);
  assertEquals(calls, [], 'an invalid booking id must not reach the database');
});

Deno.test('guest-date-change-request rejects a GET and a missing booking id', async () => {
  reset();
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
