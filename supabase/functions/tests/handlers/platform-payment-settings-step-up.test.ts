import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

/*
 * The payee QR upload (POST) and the settings save (PUT/PATCH) change where payers send money,
 * so both need the super-admin step-up code. Supabase is stubbed at `fetch`.
 */

const FUNCTIONS_URL = 'http://127.0.0.1:54321';

Deno.env.set('EDGE_HANDLER_TEST', '1');
Deno.env.set('SUPABASE_URL', FUNCTIONS_URL);
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
Deno.env.set('SUPER_ADMIN_EMAILS', 'boss@example.test');
Deno.env.set('SUPER_ADMIN_VERIFICATION_SECRET', 'test-sudo-secret');

const writes: string[] = [];

globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const method = init?.method ?? 'GET';
  const json = (body: unknown, status = 200) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      })
    );

  if (url.includes('/auth/v1/user')) {
    const auth = new Headers(init?.headers).get('authorization') ?? '';
    if (auth !== 'Bearer boss-token') return json({ message: 'invalid token' }, 401);
    return json({ user: { id: 'user-1', email: 'boss@example.test' } });
  }
  if (method !== 'GET' && method !== 'HEAD') writes.push(`${method} ${url}`);
  return json([]);
}) as typeof fetch;

await import('../../platform-payment-settings/index.ts');
const { getMountedEdgeHandler } = await import('../../_shared/serveEdge.ts');
const { SUPER_ADMIN_OTP_REQUIRED_CODE } = await import('../../_shared/superAdminVerification.ts');

const handler = getMountedEdgeHandler('platform-payment-settings');
assert(handler, 'the wrapper must mount a handler in test mode');

async function expectStepUp(init: RequestInit): Promise<void> {
  writes.length = 0;
  const response = await handler!(
    new Request(`${FUNCTIONS_URL}/platform-payment-settings`, {
      ...init,
      headers: { Authorization: 'Bearer boss-token', ...(init.headers ?? {}) },
    })
  );
  const body = (await response.json()) as { code?: string };
  assertEquals(response.status, 401);
  assertEquals(body.code, SUPER_ADMIN_OTP_REQUIRED_CODE);
  assertEquals(writes, []);
}

Deno.test('uploading a payee QR without the step-up code is refused before any write', async () => {
  const form = new FormData();
  form.set('action', 'upload_qr');
  form.set('accountId', 'acct-1');
  form.set('file', new File([new Uint8Array([137, 80, 78, 71])], 'qr.png', { type: 'image/png' }));
  await expectStepUp({ method: 'POST', body: form });
});

Deno.test(
  'saving payee accounts without the step-up code is refused before any write',
  async () => {
    await expectStepUp({
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ manualPaymentAccounts: [] }),
    });
  }
);
