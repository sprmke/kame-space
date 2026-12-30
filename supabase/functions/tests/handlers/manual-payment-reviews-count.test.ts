import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

const FUNCTIONS_URL = 'http://127.0.0.1:54321';

Deno.env.set('EDGE_HANDLER_TEST', '1');
Deno.env.set('SUPABASE_URL', FUNCTIONS_URL);
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
Deno.env.set('SUPER_ADMIN_EMAILS', 'boss@example.test');

const countQueries: URL[] = [];

globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const method = init?.method ?? 'GET';
  const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    Promise.resolve(
      new Response(method === 'HEAD' ? null : JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json', ...headers },
      })
    );

  if (url.includes('/auth/v1/user')) {
    return json({ user: { id: 'user-1', email: 'boss@example.test' } });
  }
  if (method === 'HEAD' && url.includes('/manual_payment_receipts')) {
    countQueries.push(new URL(url));
    return json(null, 200, { 'content-range': '*/2' });
  }
  return json([]);
}) as typeof fetch;

await import('../../manual-payment-reviews/index.ts');
const { getMountedEdgeHandler } = await import('../../_shared/serveEdge.ts');

const handler = getMountedEdgeHandler('manual-payment-reviews');
assert(handler, 'the wrapper must mount a handler in test mode');

async function list(query: string): Promise<{ pendingCount?: number }> {
  countQueries.length = 0;
  const response = await handler!(
    new Request(`${FUNCTIONS_URL}/manual-payment-reviews?${query}`, {
      headers: { Authorization: 'Bearer boss-token' },
    })
  );
  assertEquals(response.status, 200);
  const body = (await response.json()) as { data?: { pendingCount?: number } };
  return body.data ?? (body as { pendingCount?: number });
}

Deno.test('the Waiting count follows the kind filter', async () => {
  const body = await list('status=submitted&kind=org_subscription');
  assertEquals(body.pendingCount, 2);
  assertEquals(countQueries.length, 1);
  assertEquals(countQueries[0].searchParams.get('status'), 'eq.submitted');
  assertEquals(countQueries[0].searchParams.get('kind'), 'eq.org_subscription');
});

Deno.test('the Waiting count covers every kind when no kind is picked', async () => {
  await list('status=submitted');
  assertEquals(countQueries.length, 1);
  assertEquals(countQueries[0].searchParams.get('kind'), null);
});
