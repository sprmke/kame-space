import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

/*
 * HTTP contract for the public date change quote.
 *
 * Order is the contract: preflight, then the method, then the booking id before any
 * booking read or rate-limit table access.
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

const quote = getMountedEdgeHandler('guest-date-change-quote');
assert(quote, 'guest-date-change-quote must mount through a serve wrapper');

Deno.test('guest-date-change-quote answers a CORS preflight without a session', async () => {
  calls = [];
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

Deno.test('guest-date-change-quote rejects a write and an invalid booking id', async () => {
  calls = [];
  const wrongVerb = await quote!(
    new Request(`${FUNCTIONS_URL}/guest-date-change-quote?bookingId=not-a-uuid`, {
      method: 'POST',
    })
  );
  assertEquals(wrongVerb.status, 405);
  assertEquals(calls, [], 'the method guard runs before any I/O');

  const badId = await quote!(
    new Request(`${FUNCTIONS_URL}/guest-date-change-quote?bookingId=nope`, { method: 'GET' })
  );
  assertEquals(badId.status, 404);
  assertEquals(calls, [], 'an invalid booking id must not reach the database');
});
